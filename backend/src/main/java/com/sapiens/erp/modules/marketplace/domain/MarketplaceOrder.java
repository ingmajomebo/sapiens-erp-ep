package com.sapiens.erp.modules.marketplace.domain;

import com.sapiens.erp.shared.domain.AuditableEntity;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

/**
 * El pedido tal como lo mandó la plataforma.
 *
 * <p>Se guarda separado del pedido del ERP porque son dos documentos: el suyo
 * es lo que el cliente compró y pagó en su app, el nuestro es lo que sale de la
 * bodega. Cuando dentro de un mes llegue un reclamo, el {@code rawPayload} es
 * lo único que permite contrastar en vez de adivinar.
 */
@Entity
@Table(name = "marketplace_orders")
@Getter
@Setter
@NoArgsConstructor
public class MarketplaceOrder extends AuditableEntity {

    @Id
    private UUID id;

    @Enumerated(EnumType.STRING)
    @Column(length = 20, nullable = false)
    private MarketplacePlatform platform;

    @Column(name = "external_id", length = 120, nullable = false)
    private String externalId;

    /** Código corto que el cliente y el domiciliario ven en la app. */
    @Column(name = "external_code", length = 60)
    private String externalCode;

    @Column(name = "external_store_id", length = 120)
    private String externalStoreId;

    @Enumerated(EnumType.STRING)
    @Column(length = 20, nullable = false)
    private MarketplaceOrderStatus status;

    /** Pedido del ERP que se creó a partir de este. Null si falló la conversión. */
    @Column(name = "sales_order_id")
    private UUID salesOrderId;

    /**
     * Lo que la plataforma dice que el cliente pagó. Puede no coincidir con el
     * total del pedido del ERP: ellos cobran precio cerrado en el checkout y
     * aquí se vende por peso. La diferencia se muestra, no se corrige sola.
     */
    @Column(name = "reported_total", precision = 14, scale = 2)
    private BigDecimal reportedTotal;

    @Column(name = "placed_at")
    private Instant placedAt;

    @Column(name = "responded_at")
    private Instant respondedAt;

    @Column(name = "failure_reason", columnDefinition = "TEXT")
    private String failureReason;

    @Column(name = "raw_payload", columnDefinition = "TEXT", nullable = false)
    private String rawPayload;

    public static MarketplaceOrder received(IncomingOrder in, String rawPayload) {
        MarketplaceOrder o = new MarketplaceOrder();
        o.id = UUID.randomUUID();
        o.platform = in.platform();
        o.externalId = in.externalId();
        o.externalCode = in.externalCode();
        o.externalStoreId = in.storeId();
        o.status = MarketplaceOrderStatus.RECEIVED;
        o.reportedTotal = in.total();
        o.placedAt = in.placedAt();
        o.rawPayload = rawPayload;
        return o;
    }

    public void markFailed(String reason) {
        this.status = MarketplaceOrderStatus.FAILED;
        this.failureReason = reason;
    }

    public void markAccepted() {
        this.status = MarketplaceOrderStatus.ACCEPTED;
        this.respondedAt = Instant.now();
        this.failureReason = null;
    }

    public void markRejected(String reason) {
        this.status = MarketplaceOrderStatus.REJECTED;
        this.respondedAt = Instant.now();
        this.failureReason = reason;
    }

    public void markCancelled(String reason) {
        this.status = MarketplaceOrderStatus.CANCELLED;
        this.failureReason = reason;
    }

    /** Solo se puede responder a la plataforma mientras no se le haya respondido. */
    public boolean awaitingAnswer() {
        return status == MarketplaceOrderStatus.RECEIVED || status == MarketplaceOrderStatus.FAILED;
    }
}
