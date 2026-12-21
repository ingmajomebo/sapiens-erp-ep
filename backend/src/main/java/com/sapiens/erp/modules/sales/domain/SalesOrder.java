package com.sapiens.erp.modules.sales.domain;

import com.sapiens.erp.shared.domain.AuditableEntity;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.math.BigDecimal;
import java.security.SecureRandom;
import java.util.ArrayList;
import java.util.Base64;
import java.util.List;
import java.util.UUID;

@Entity
@Table(name = "sales_orders")
@Getter
@Setter
@NoArgsConstructor
public class SalesOrder extends AuditableEntity {

    @Id
    private UUID id;

    @Column(name = "order_number", length = 20, nullable = false, unique = true)
    private String orderNumber;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "customer_id")
    private Customer customer;

    @Enumerated(EnumType.STRING)
    @Column(length = 10, nullable = false)
    private SalesChannel channel;

    @Enumerated(EnumType.STRING)
    @Column(length = 20, nullable = false)
    private SalesOrderStatus status;

    /** Email del usuario del ERP que registró el pedido (null en canal público). */
    @Column(name = "created_by", length = 150)
    private String createdBy;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "link_id")
    private SalesOrderLink link;

    @Column(columnDefinition = "TEXT")
    private String notes;

    @Enumerated(EnumType.STRING)
    @Column(name = "delivery_method", length = 10, nullable = false)
    private DeliveryMethod deliveryMethod = DeliveryMethod.PICKUP;

    @Column(name = "delivery_address", columnDefinition = "TEXT")
    private String deliveryAddress;

    /** Novedad registrada al cancelar el pedido. */
    @Column(name = "cancel_reason", columnDefinition = "TEXT")
    private String cancelReason;

    /* ── Canal público (tienda web) ─────────────────────────────────────── */

    /** Token opaco para consultar el pedido sin cuenta. Solo canal PUBLIC. */
    @Column(name = "tracking_token", length = 64)
    private String trackingToken;

    @Column(name = "delivery_city", length = 80)
    private String deliveryCity;

    @Column(name = "contact_phone", length = 40)
    private String contactPhone;

    @Column(name = "contact_email", length = 160)
    private String contactEmail;

    /** Calculado por el servidor al crear el pedido. */
    @Column(name = "shipping_cost", nullable = false, precision = 12, scale = 2)
    private BigDecimal shippingCost = BigDecimal.ZERO;

    @Column(name = "payment_method", length = 30)
    private String paymentMethod;

    /**
     * Cuándo esta venta descargó inventario. Null mientras no lo haya hecho.
     *
     * <p>Hasta ahora solo la factura descargaba stock, así que bastaba con
     * mirar si había factura. Los pedidos de Rappi y DiDi no se facturan uno a
     * uno —la plataforma le factura al cliente— pero sí sacan pescado de la
     * nevera, y sin esta marca un pedido aceptado y luego facturado se
     * descontaría dos veces.
     */
    @Column(name = "stock_discharged_at")
    private java.time.Instant stockDischargedAt;

    @OneToMany(mappedBy = "salesOrder", cascade = CascadeType.ALL, orphanRemoval = true)
    private List<SalesOrderLine> lines = new ArrayList<>();

    public static SalesOrder create(String orderNumber, Customer customer, SalesChannel channel,
                                    String createdBy, SalesOrderLink link, String notes,
                                    DeliveryMethod deliveryMethod, String deliveryAddress) {
        SalesOrder so = new SalesOrder();
        so.id = UUID.randomUUID();
        so.orderNumber = orderNumber;
        so.customer = customer;
        so.channel = channel;
        so.status = SalesOrderStatus.PENDING;
        so.createdBy = createdBy;
        so.link = link;
        so.notes = notes;
        so.deliveryMethod = deliveryMethod != null ? deliveryMethod : DeliveryMethod.PICKUP;
        so.deliveryAddress = deliveryAddress;
        return so;
    }

    /**
     * Token opaco con el que el cliente consulta su pedido sin tener cuenta.
     * Se genera aquí y no en el módulo de la tienda para que el canal del
     * enlace público no dependa del bounded context del storefront.
     */
    public void assignTrackingToken() {
        byte[] bytes = new byte[24];
        new SecureRandom().nextBytes(bytes);
        this.trackingToken = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    public void cancel(String reason) {
        if (!status.canTransitionTo(SalesOrderStatus.CANCELLED)) {
            throw new IllegalArgumentException("El pedido no puede cancelarse en estado " + status);
        }
        this.status = SalesOrderStatus.CANCELLED;
        this.cancelReason = reason;
    }

    /**
     * Deja dicho que esta venta ya sacó la mercancía del inventario.
     *
     * @return false si ya estaba descargada, para que quien llame no la
     *         descargue otra vez. Devolver un booleano en vez de lanzar es
     *         deliberado: facturar un pedido de plataforma ya aceptado es un
     *         caso normal, no un error.
     */
    public boolean markStockDischarged() {
        if (stockDischargedAt != null) return false;
        this.stockDischargedAt = java.time.Instant.now();
        return true;
    }

    /** Se devolvió la mercancía al inventario: la venta vuelve a poder descargarla. */
    public void clearStockDischarge() {
        this.stockDischargedAt = null;
    }

    public void addLine(SalesOrderLine line) {
        line.setSalesOrder(this);
        lines.add(line);
    }

    /** Suma de las líneas vivas ya con su descuento aplicado, sin domicilio. */
    public BigDecimal subtotal() {
        return lines.stream()
                .filter(l -> l.getDeletedAt() == null)
                .map(SalesOrderLine::lineTotal)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
    }

    /** Descuento total concedido en las líneas vivas. */
    public BigDecimal totalDiscounts() {
        return lines.stream()
                .filter(l -> l.getDeletedAt() == null)
                .map(SalesOrderLine::discountAmount)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
    }

    /** Lo que paga el cliente: líneas con descuento más el domicilio. */
    public BigDecimal total() {
        return subtotal().add(shippingCost != null ? shippingCost : BigDecimal.ZERO);
    }

    public void transitionTo(SalesOrderStatus target) {
        if (!status.canTransitionTo(target)) {
            throw new IllegalArgumentException("Transición no permitida: " + status + " → " + target);
        }
        this.status = target;
    }
}
