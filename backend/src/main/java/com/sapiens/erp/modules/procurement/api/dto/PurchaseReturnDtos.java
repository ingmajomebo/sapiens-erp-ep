package com.sapiens.erp.modules.procurement.api.dto;

import jakarta.validation.constraints.*;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/** Contrato de la devolución a proveedor. */
public final class PurchaseReturnDtos {

    private PurchaseReturnDtos() {}

    public record CreateReturnRequest(
            @NotNull UUID supplierId,
            UUID purchaseOrderId,
            UUID warehouseId,
            LocalDate returnDate,
            @NotBlank @Size(max = 2000) String reason,
            /** CREDIT_NOTE baja la deuda; REPLACEMENT espera reposición. */
            String settlement,
            @Size(max = 2000) String notes
    ) {}

    public record AddReturnLineRequest(
            @NotNull UUID productId,
            @NotNull @DecimalMin("0.001") BigDecimal quantity,
            @NotNull @DecimalMin("0.00") BigDecimal unitCost
    ) {}

    public record ReturnLineResponse(
            UUID id,
            UUID productId,
            String productName,
            String sku,
            String unitOfMeasure,
            BigDecimal quantity,
            BigDecimal unitCost,
            BigDecimal lineTotal
    ) {}

    public record PurchaseReturnResponse(
            UUID id,
            String number,
            String status,
            UUID supplierId,
            String supplierName,
            UUID purchaseOrderId,
            String purchaseOrderNumber,
            UUID warehouseId,
            String warehouseName,
            LocalDate returnDate,
            String reason,
            String settlement,
            BigDecimal total,
            String notes,
            String createdBy,
            String confirmedBy,
            Instant confirmedAt,
            Instant createdAt,
            List<ReturnLineResponse> lines
    ) {}
}
