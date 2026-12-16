package com.sapiens.erp.modules.inventory.api.dto;

import com.sapiens.erp.modules.inventory.domain.Lot;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotNull;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;

/** Lo que viaja entre la API y la pantalla para los lotes sin costo. */
public final class PendingCostDtos {

    private PendingCostDtos() {}

    /**
     * Un lote esperando su costo.
     *
     * @param quantity       lo que entró
     * @param soldQuantity   lo que ya salió de este lote antes de tener costo:
     *                       si es mayor que cero hay ventas reportando margen
     *                       inflado, y se corrigen solas al poner el costo
     */
    public record PendingCostLotResponse(
            UUID lotId,
            UUID productId,
            String productName,
            String unitOfMeasure,
            BigDecimal quantity,
            BigDecimal soldQuantity,
            LocalDate receivedAt,
            UUID warehouseId,
            String warehouseName,
            String notes
    ) {
        public static PendingCostLotResponse of(Lot lot, BigDecimal soldQuantity) {
            return new PendingCostLotResponse(
                    lot.getId(),
                    lot.getProduct().getId(),
                    lot.getProduct().getName(),
                    lot.getProduct().getUnitOfMeasure() != null
                            ? lot.getProduct().getUnitOfMeasure().name() : null,
                    lot.getQuantity(),
                    soldQuantity,
                    lot.getReceivedAt(),
                    lot.getWarehouse() != null ? lot.getWarehouse().getId()   : null,
                    lot.getWarehouse() != null ? lot.getWarehouse().getName() : null,
                    lot.getNotes()
            );
        }
    }

    /** El costo unitario que faltaba. */
    public record AssignLotCostRequest(
            @NotNull @DecimalMin("0.00") BigDecimal purchasePrice
    ) {}
}
