package com.sapiens.erp.modules.procurement.application;

import com.sapiens.erp.modules.catalog.domain.Product;
import com.sapiens.erp.modules.catalog.domain.ProductRepository;
import com.sapiens.erp.modules.catalog.domain.Warehouse;
import com.sapiens.erp.modules.catalog.domain.WarehouseRepository;
import com.sapiens.erp.modules.finance.api.dto.PaymentRequest;
import com.sapiens.erp.modules.finance.application.AccountsPayableService;
import com.sapiens.erp.modules.finance.domain.AccountsPayable;
import com.sapiens.erp.modules.finance.domain.AccountsPayableRepository;
import com.sapiens.erp.modules.inventory.api.dto.ExitRequest;
import com.sapiens.erp.modules.inventory.application.InventoryService;
import com.sapiens.erp.modules.inventory.domain.MovementSourceType;
import com.sapiens.erp.modules.procurement.api.dto.PurchaseReturnDtos.*;
import com.sapiens.erp.modules.procurement.domain.*;
import com.sapiens.erp.shared.security.CurrentUser;
import jakarta.persistence.EntityNotFoundException;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

/**
 * Devolución de mercancía a un proveedor.
 *
 * <p>Al confirmar saca el stock con una salida marcada como devolución —no
 * como merma, que echaría la culpa a la casa— y, si se acordó nota crédito,
 * baja la deuda de esa orden por el mismo valor sin mover plata de la caja.
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class PurchaseReturnService {

    private final PurchaseReturnRepository returnRepository;
    private final SupplierRepository supplierRepository;
    private final PurchaseOrderRepository purchaseOrderRepository;
    private final ProductRepository productRepository;
    private final WarehouseRepository warehouseRepository;
    private final AccountsPayableRepository payableRepository;
    private final AccountsPayableService payableService;
    private final InventoryService inventoryService;
    private final CurrentUser currentUser;

    @Transactional(readOnly = true)
    public List<PurchaseReturnResponse> listAll() {
        return returnRepository.findAllByDeletedAtIsNullOrderByReturnDateDescCreatedAtDesc()
                .stream().map(this::toResponse).toList();
    }

    @Transactional(readOnly = true)
    public PurchaseReturnResponse get(UUID id) {
        return toResponse(require(id));
    }

    @Transactional
    public PurchaseReturnResponse create(CreateReturnRequest req) {
        Supplier supplier = supplierRepository.findById(req.supplierId())
                .filter(Supplier::isActive)
                .orElseThrow(() -> new EntityNotFoundException("Proveedor no encontrado: " + req.supplierId()));

        PurchaseOrder order = req.purchaseOrderId() != null
                ? purchaseOrderRepository.findById(req.purchaseOrderId())
                    .orElseThrow(() -> new EntityNotFoundException("Orden no encontrada: " + req.purchaseOrderId()))
                : null;

        Warehouse warehouse = req.warehouseId() != null
                ? warehouseRepository.findById(req.warehouseId())
                    .orElseThrow(() -> new EntityNotFoundException("Almacén no encontrado: " + req.warehouseId()))
                : null;

        PurchaseReturnSettlement settlement = req.settlement() != null
                ? PurchaseReturnSettlement.valueOf(req.settlement())
                : PurchaseReturnSettlement.CREDIT_NOTE;

        if (settlement == PurchaseReturnSettlement.CREDIT_NOTE && order == null) {
            throw new IllegalArgumentException(
                    "Para bajar la deuda hay que decir de qué orden de compra viene la devolución");
        }

        PurchaseReturn r = PurchaseReturn.draft(
                String.format("DEV-%06d", returnRepository.nextNumber()),
                supplier, order, warehouse, req.returnDate(), req.reason(),
                settlement, req.notes(), currentUser.emailOrNull());
        return toResponse(returnRepository.save(r));
    }

    @Transactional
    public PurchaseReturnResponse addLine(UUID id, AddReturnLineRequest req) {
        PurchaseReturn r = require(id);
        r.requireDraft();
        Product p = productRepository.findById(req.productId())
                .orElseThrow(() -> new EntityNotFoundException("Producto no encontrado: " + req.productId()));
        r.getLines().add(PurchaseReturnLine.of(r, p, req.quantity(), req.unitCost()));
        r.recalculateTotal();
        return toResponse(returnRepository.save(r));
    }

    @Transactional
    public PurchaseReturnResponse removeLine(UUID id, UUID lineId) {
        PurchaseReturn r = require(id);
        r.requireDraft();
        r.getLines().removeIf(l -> l.getId().equals(lineId));
        r.recalculateTotal();
        return toResponse(returnRepository.save(r));
    }

    /**
     * Saca el stock y liquida. Si el inventario no alcanza, InventoryService
     * lanza 422 y la transacción entera se deshace: no queda una devolución
     * confirmada sin su salida.
     */
    @Transactional
    public PurchaseReturnResponse confirm(UUID id) {
        PurchaseReturn r = require(id);
        String quien = currentUser.emailOrNull();
        r.confirm(quien);

        UUID almacen = r.getWarehouse() != null ? r.getWarehouse().getId() : null;
        for (PurchaseReturnLine l : r.getLines()) {
            if (!l.getProduct().isInventoryTrackingEnabled()) continue;
            inventoryService.registerExit(new ExitRequest(
                    l.getProduct().getId(), l.getQuantity(), almacen,
                    "Devolución " + r.getNumber() + " a " + r.getSupplier().getName()
                        + ": " + r.getReason(),
                    r.getNotes(), quien
            ), MovementSourceType.PURCHASE_RETURN, r.getId());
        }

        if (r.getSettlement() == PurchaseReturnSettlement.CREDIT_NOTE && r.getPurchaseOrder() != null) {
            aplicarNotaCredito(r);
        }

        returnRepository.save(r);
        log.info("Devolución {} confirmada por {}: {} por {}",
                r.getNumber(), quien, r.getSettlement(), r.getTotal());
        return toResponse(r);
    }

    /**
     * Baja la deuda por el valor devuelto. Se registra como un abono sin
     * cuenta bancaria: reduce el saldo pero no mueve efectivo, que es
     * justamente lo que hace una nota crédito del proveedor.
     */
    private void aplicarNotaCredito(PurchaseReturn r) {
        AccountsPayable ap = payableRepository
                .findByPurchaseOrderId(r.getPurchaseOrder().getId())
                .filter(AccountsPayable::isActive)
                .orElse(null);
        if (ap == null) {
            log.warn("Devolución {}: la orden {} no tiene cuenta por pagar; no se bajó deuda",
                    r.getNumber(), r.getPurchaseOrder().getId());
            return;
        }
        BigDecimal aAplicar = r.getTotal().min(ap.pendingAmount());
        if (aAplicar.signum() <= 0) {
            log.warn("Devolución {}: la deuda de la orden ya está saldada; no se aplicó nota crédito",
                    r.getNumber());
            return;
        }
        payableService.registerPayment(ap.getId(), new PaymentRequest(
                aAplicar, r.getReturnDate(), "NOTA_CREDITO", "Devolución a proveedor",
                null, r.getNumber(),
                "Nota crédito por devolución " + r.getNumber() + ": " + r.getReason(),
                null));
    }

    @Transactional
    public PurchaseReturnResponse cancel(UUID id) {
        PurchaseReturn r = require(id);
        r.cancel();
        return toResponse(returnRepository.save(r));
    }

    private PurchaseReturn require(UUID id) {
        return returnRepository.findByIdAndDeletedAtIsNull(id)
                .orElseThrow(() -> new EntityNotFoundException("Devolución no encontrada: " + id));
    }

    private PurchaseReturnResponse toResponse(PurchaseReturn r) {
        List<ReturnLineResponse> lines = r.getLines().stream()
                .map(l -> new ReturnLineResponse(
                        l.getId(), l.getProduct().getId(), l.getProduct().getName(),
                        l.getProduct().getSku(), l.getProduct().getUnitOfMeasure().name(),
                        l.getQuantity(), l.getUnitCost(), l.getLineTotal()))
                .toList();
        return new PurchaseReturnResponse(
                r.getId(), r.getNumber(), r.getStatus().name(),
                r.getSupplier().getId(), r.getSupplier().getName(),
                r.getPurchaseOrder() != null ? r.getPurchaseOrder().getId() : null,
                r.getPurchaseOrder() != null ? r.getPurchaseOrder().getOrderNumber() : null,
                r.getWarehouse() != null ? r.getWarehouse().getId() : null,
                r.getWarehouse() != null ? r.getWarehouse().getName() : null,
                r.getReturnDate(), r.getReason(), r.getSettlement().name(),
                r.getTotal(), r.getNotes(), r.getCreatedBy(),
                r.getConfirmedBy(), r.getConfirmedAt(), r.getCreatedAt(), lines);
    }
}
