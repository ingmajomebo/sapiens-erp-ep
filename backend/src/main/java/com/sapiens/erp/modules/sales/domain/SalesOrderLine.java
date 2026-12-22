package com.sapiens.erp.modules.sales.domain;

import com.sapiens.erp.modules.catalog.domain.Product;
import com.sapiens.erp.shared.domain.AuditableEntity;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.UUID;

@Entity
@Table(name = "sales_order_lines")
@Getter
@Setter
@NoArgsConstructor
public class SalesOrderLine extends AuditableEntity {

    @Id
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "sales_order_id", nullable = false)
    private SalesOrder salesOrder;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "product_id", nullable = false)
    private Product product;

    /** Snapshot del nombre al momento del pedido (el catálogo puede cambiar después). */
    @Column(name = "product_name", length = 100, nullable = false)
    private String productName;

    @Column(nullable = false, precision = 14, scale = 4)
    private BigDecimal quantity;

    /** Snapshot del precio de venta al momento del pedido. */
    @Column(name = "unit_price", nullable = false, precision = 14, scale = 4)
    private BigDecimal unitPrice;

    /**
     * Descuento pactado en la línea, de 0 a 100. Se guarda aparte del precio
     * unitario para no perder de vista a qué precio de lista se vendió.
     */
    @Column(name = "discount_pct", nullable = false, precision = 5, scale = 2)
    private BigDecimal discountPct = BigDecimal.ZERO;

    /**
     * Cómo quiere el cliente ESTE producto: «En postas · 500 g · Al vacío».
     * La nota del pedido vale para el conjunto; esta, para una sola línea.
     */
    @Column(columnDefinition = "TEXT")
    private String notes;

    public static SalesOrderLine create(Product product, BigDecimal quantity) {
        return create(product, quantity, BigDecimal.ZERO);
    }

    public static SalesOrderLine create(Product product, BigDecimal quantity, BigDecimal discountPct) {
        SalesOrderLine l = new SalesOrderLine();
        l.id = UUID.randomUUID();
        l.product = product;
        l.productName = product.getName();
        l.quantity = quantity;
        l.unitPrice = product.getSalePrice() != null ? product.getSalePrice() : BigDecimal.ZERO;
        l.discountPct = discountPct != null ? discountPct : BigDecimal.ZERO;
        return l;
    }

    /**
     * Línea a un precio que no es el de lista del catálogo.
     *
     * <p>La usa el canal de plataformas: lo que el cliente pagó en Rappi o DiDi
     * lo fija la plataforma, normalmente por encima del precio de mostrador
     * para absorber su comisión. Guardar aquí el precio de lista haría que los
     * ingresos del ERP no cuadraran con lo que la plataforma liquida.
     */
    public static SalesOrderLine createAtPrice(Product product, BigDecimal quantity, BigDecimal unitPrice) {
        SalesOrderLine l = create(product, quantity, BigDecimal.ZERO);
        l.unitPrice = unitPrice != null && unitPrice.compareTo(BigDecimal.ZERO) >= 0
                ? unitPrice
                : l.unitPrice;
        return l;
    }

    /** Valor de la línea al precio de lista, antes del descuento. */
    public BigDecimal gross() {
        return unitPrice.multiply(quantity);
    }

    public BigDecimal discountAmount() {
        return gross().multiply(discountPct).divide(BigDecimal.valueOf(100), 4, RoundingMode.HALF_UP);
    }

    /** Lo que realmente se cobra por la línea: lista menos descuento. */
    public BigDecimal lineTotal() {
        return gross().subtract(discountAmount());
    }
}
