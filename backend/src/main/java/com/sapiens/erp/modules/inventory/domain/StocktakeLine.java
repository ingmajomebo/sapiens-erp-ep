package com.sapiens.erp.modules.inventory.domain;

import com.sapiens.erp.modules.catalog.domain.Product;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

/**
 * Una línea del conteo: un producto, lo que el sistema esperaba y lo contado.
 *
 * <p>{@code expectedQuantity} se congela al abrir la línea. Si se recalculara
 * al confirmar, la diferencia cambiaría sola mientras la gente todavía cuenta.
 */
@Entity
@Table(name = "stocktake_lines")
@Getter
@Setter
@NoArgsConstructor
public class StocktakeLine {

    @Id
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "stocktake_id", nullable = false)
    private Stocktake stocktake;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "product_id", nullable = false)
    private Product product;

    @Column(name = "expected_quantity", nullable = false, precision = 10, scale = 3)
    private BigDecimal expectedQuantity;

    @Column(name = "counted_quantity", precision = 10, scale = 3)
    private BigDecimal countedQuantity;

    @Column(name = "unit_cost", precision = 12, scale = 2)
    private BigDecimal unitCost;

    @Column(columnDefinition = "TEXT")
    private String notes;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt = Instant.now();

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt = Instant.now();

    public static StocktakeLine of(Stocktake stocktake, Product product,
                                   BigDecimal expected, BigDecimal unitCost) {
        StocktakeLine l = new StocktakeLine();
        l.id = UUID.randomUUID();
        l.stocktake = stocktake;
        l.product = product;
        l.expectedQuantity = expected != null ? expected : BigDecimal.ZERO;
        l.unitCost = unitCost;
        return l;
    }

    public boolean isCounted() { return countedQuantity != null; }

    /** Contado menos esperado: positiva sobra, negativa falta. */
    public BigDecimal difference() {
        if (countedQuantity == null) return BigDecimal.ZERO;
        return countedQuantity.subtract(expectedQuantity);
    }

    public void count(BigDecimal counted, String notes) {
        this.countedQuantity = counted;
        this.notes = notes;
        this.updatedAt = Instant.now();
    }
}
