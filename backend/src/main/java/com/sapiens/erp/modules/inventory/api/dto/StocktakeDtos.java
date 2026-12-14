package com.sapiens.erp.modules.inventory.api.dto;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/** Contrato del conteo físico. */
public final class StocktakeDtos {

    private StocktakeDtos() {}

    public record OpenStocktakeRequest(
            UUID warehouseId,
            LocalDate countDate,
            @Size(max = 2000) String notes,
            /** Si va en true, arranca con todos los productos que hoy tienen stock. */
            Boolean includeProductsWithStock
    ) {}

    public record AddStocktakeLineRequest(@NotNull UUID productId) {}

    public record CountLineRequest(
            @NotNull BigDecimal countedQuantity,
            @Size(max = 2000) String notes
    ) {}

    public record StocktakeLineResponse(
            UUID id,
            UUID productId,
            String productName,
            String sku,
            String unitOfMeasure,
            BigDecimal expectedQuantity,
            BigDecimal countedQuantity,
            BigDecimal difference,
            BigDecimal unitCost,
            BigDecimal differenceValue,
            boolean counted,
            String notes
    ) {}

    public record StocktakeResponse(
            UUID id,
            String number,
            String status,
            UUID warehouseId,
            String warehouseName,
            LocalDate countDate,
            String notes,
            String createdBy,
            String confirmedBy,
            Instant confirmedAt,
            Instant createdAt,
            int lineCount,
            int countedCount,
            BigDecimal totalDifferenceValue,
            List<StocktakeLineResponse> lines
    ) {}
}
