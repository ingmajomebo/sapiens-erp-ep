package com.sapiens.erp.modules.finance.application;

import com.sapiens.erp.modules.finance.api.dto.AccountsPayableResponse;
import com.sapiens.erp.modules.finance.api.dto.ManualPayableRequest;
import com.sapiens.erp.modules.finance.api.dto.PaymentRequest;
import com.sapiens.erp.modules.finance.api.dto.SupplierPaymentResponse;
import com.sapiens.erp.modules.finance.domain.*;
import com.sapiens.erp.modules.procurement.domain.PurchaseReceipt;
import com.sapiens.erp.modules.procurement.domain.Supplier;
import com.sapiens.erp.modules.procurement.domain.SupplierRepository;
import jakarta.persistence.EntityNotFoundException;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class AccountsPayableService {

    private final AccountsPayableRepository repository;
    private final SupplierPaymentRepository paymentRepository;
    private final SupplierRepository supplierRepository;
    private final FinancialAccountService financialAccountService;
    private final CashSessionService cashSessionService;

    @Transactional(readOnly = true)
    public List<AccountsPayableResponse> listAll() {
        return repository.findAllActive().stream()
                .map(AccountsPayableResponse::from)
                .toList();
    }

    @Transactional(readOnly = true)
    public List<AccountsPayableResponse> listPending() {
        return repository.findAllPending().stream()
                .map(AccountsPayableResponse::from)
                .toList();
    }

    @Transactional(readOnly = true)
    public AccountsPayableResponse getByPurchaseOrderId(UUID poId) {
        return repository.findByPurchaseOrderId(poId)
                .map(AccountsPayableResponse::from)
                .orElseThrow(() -> new IllegalArgumentException("No existe factura para la orden: " + poId));
    }

    @Transactional(readOnly = true)
    public List<SupplierPaymentResponse> getPaymentHistory(UUID apId) {
        return paymentRepository.findByAccountsPayableId(apId).stream()
                .map(SupplierPaymentResponse::from)
                .toList();
    }

    /**
     * Abre una deuda a mano, sin orden de compra detrás.
     *
     * El consecutivo lleva prefijo DEU para que en el listado se distinga de
     * una FAC, que sí tiene mercancía respaldándola. Sale de la misma secuencia
     * que las facturas, así que nunca choca con una.
     */
    @Transactional
    public AccountsPayableResponse createManual(ManualPayableRequest req) {
        // EntityNotFoundException, no IllegalArgumentException: el manejador global
        // traduce la primera a 404 y la segunda a 409, y un proveedor que no
        // existe no es un conflicto.
        Supplier supplier = supplierRepository.findById(req.supplierId())
                .filter(Supplier::isActive)
                .orElseThrow(() -> new EntityNotFoundException("Proveedor no encontrado: " + req.supplierId()));

        String invoiceNumber = String.format("DEU-%06d", repository.nextInvoiceNumber());
        AccountsPayable ap = AccountsPayable.createManual(
                supplier, req.amount(), invoiceNumber, req.dueDate(), req.concept());

        return AccountsPayableResponse.from(repository.save(ap));
    }

    @Transactional
    public AccountsPayableResponse createFromReceipt(PurchaseReceipt receipt) {
        return repository.findByPurchaseOrderId(receipt.getPurchaseOrder().getId())
                .map(AccountsPayableResponse::from)
                .orElseGet(() -> {
                    long seq = repository.nextInvoiceNumber();
                    String invoiceNumber = String.format("FAC-%06d", seq);
                    LocalDate dueDate = receipt.getPurchaseOrder().getExpectedDelivery() != null
                            ? receipt.getPurchaseOrder().getExpectedDelivery().plusDays(30)
                            : LocalDate.now().plusDays(30);
                    AccountsPayable ap = AccountsPayable.createFromReceipt(receipt, invoiceNumber, dueDate);
                    return AccountsPayableResponse.from(repository.save(ap));
                });
    }

    @Transactional
    public AccountsPayableResponse registerPayment(UUID id, PaymentRequest req) {
        AccountsPayable ap = repository.findById(id)
                .filter(AccountsPayable::isActive)
                .orElseThrow(() -> new IllegalArgumentException("Cuenta por pagar no encontrada: " + id));

        if (ap.getStatus() == AccountsPayableStatus.PAID) {
            throw new IllegalStateException("Esta factura ya está pagada completamente");
        }
        if (ap.getStatus() == AccountsPayableStatus.CANCELLED) {
            throw new IllegalStateException("No se puede registrar un pago en una factura anulada");
        }
        if (req.amount().signum() <= 0) {
            throw new IllegalArgumentException("El monto del pago debe ser mayor a 0");
        }
        if (req.amount().compareTo(ap.pendingAmount()) > 0) {
            throw new IllegalArgumentException(
                    "El pago de " + req.amount() + " supera el saldo pendiente de " + ap.pendingAmount());
        }

        SupplierPayment payment = SupplierPayment.create(ap, req);
        paymentRepository.save(payment);

        if (req.financialAccountId() != null) {
            String concept = "Pago factura proveedor " + ap.getSupplier().getName()
                    + " · " + ap.getInvoiceNumber();
            financialAccountService.registerExpense(
                    req.financialAccountId(), req.amount(), concept,
                    ap.getInvoiceNumber(), payment.getId());
            cashSessionService.autoMovementIfCashAccount(
                    req.financialAccountId(),
                    com.sapiens.erp.modules.finance.domain.CashMovementType.AP_PAYMENT,
                    com.sapiens.erp.modules.finance.domain.CashMovementDirection.OUT,
                    req.amount(), ap.getInvoiceNumber(),
                    "Pago proveedor " + ap.getSupplier().getName());
        }

        ap.registerPayment(req.amount());
        return AccountsPayableResponse.from(repository.save(ap));
    }
}
