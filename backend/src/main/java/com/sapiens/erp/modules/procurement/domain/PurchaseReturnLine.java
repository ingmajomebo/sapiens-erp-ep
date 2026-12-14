package com.sapiens.erp.modules.procurement.domain;

import com.sapiens.erp.modules.catalog.domain.Product;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "purchase_return_lines")
@Getter
@Setter
@NoArgsConstructor
public class PurchaseReturnLine {

    @Id
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "purchase_return_id", nullable = false)
    private PurchaseReturn purchaseReturn;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "product_id", nullable = false)
    private Product product;

    @Column(nullable = false, precision = 10, scale = 3)
    private BigDecimal quantity;

    @Column(name = "unit_cost", nullable = false, precision = 12, scale = 2)
    private BigDecimal unitCost;

    @Column(name = "line_total", nullable = false, precision = 14, scale = 4)
    private BigDecimal lineTotal;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt = Instant.now();

    public static PurchaseReturnLine of(PurchaseReturn ret, Product product,
                                        BigDecimal quantity, BigDecimal unitCost) {
        PurchaseReturnLine l = new PurchaseReturnLine();
        l.id = UUID.randomUUID();
        l.purchaseReturn = ret;
        l.product = product;
        l.quantity = quantity;
        l.unitCost = unitCost;
        l.lineTotal = quantity.multiply(unitCost);
        return l;
    }
}
