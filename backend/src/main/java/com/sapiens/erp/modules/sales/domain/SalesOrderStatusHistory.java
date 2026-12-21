package com.sapiens.erp.modules.sales.domain;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;

import java.time.Instant;
import java.util.UUID;

/**
 * Un hito del pedido: el instante en que entró en cada estado.
 *
 * Solo se inserta. No extiende {@code AuditableEntity} a propósito: no tiene
 * borrado lógico ni fecha de modificación, porque un historial que se puede
 * editar no sirve como historial. Mismo criterio que los movimientos de
 * inventario.
 */
@Entity
@Table(name = "sales_order_status_history")
@Getter
@NoArgsConstructor
public class SalesOrderStatusHistory {

    @Id
    private UUID id;

    @Column(name = "sales_order_id", nullable = false)
    private UUID salesOrderId;

    @Enumerated(EnumType.STRING)
    @Column(length = 20, nullable = false)
    private SalesOrderStatus status;

    /** Novedad del cambio. Hoy solo la cancelación trae una. */
    @Column(columnDefinition = "TEXT")
    private String note;

    /** Email del usuario del ERP que lo movió; null cuando lo creó el cliente. */
    @Column(name = "changed_by", length = 150)
    private String changedBy;

    @Column(name = "changed_at", nullable = false)
    private Instant changedAt;

    public static SalesOrderStatusHistory of(UUID salesOrderId, SalesOrderStatus status,
                                             String note, String changedBy) {
        SalesOrderStatusHistory h = new SalesOrderStatusHistory();
        h.id = UUID.randomUUID();
        h.salesOrderId = salesOrderId;
        h.status = status;
        h.note = note;
        h.changedBy = changedBy;
        h.changedAt = Instant.now();
        return h;
    }
}
