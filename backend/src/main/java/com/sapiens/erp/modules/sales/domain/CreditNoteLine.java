package com.sapiens.erp.modules.sales.domain;

import com.sapiens.erp.modules.catalog.domain.Product;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

/** Lo que el cliente devolvió de una factura: producto, cantidad y valor. */
@Entity
@Table(name = "credit_note_lines")
@Getter
@Setter
@NoArgsConstructor
public class CreditNoteLine {

    @Id
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "credit_note_id", nullable = false)
    private CreditNote creditNote;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "product_id")
    private Product product;

    @Column(nullable = false, length = 255)
    private String description;

    @Column(nullable = false, precision = 14, scale = 4)
    private BigDecimal quantity;

    @Column(name = "unit_price", nullable = false, precision = 14, scale = 4)
    private BigDecimal unitPrice;

    @Column(name = "line_total", nullable = false, precision = 14, scale = 4)
    private BigDecimal lineTotal;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt = Instant.now();

    public static CreditNoteLine of(CreditNote note, Product product, String description,
                                    BigDecimal quantity, BigDecimal unitPrice) {
        CreditNoteLine l = new CreditNoteLine();
        l.id = UUID.randomUUID();
        l.creditNote = note;
        l.product = product;
        l.description = description;
        l.quantity = quantity;
        l.unitPrice = unitPrice;
        l.lineTotal = quantity.multiply(unitPrice);
        return l;
    }
}
