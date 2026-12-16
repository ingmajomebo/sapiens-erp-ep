package com.sapiens.erp.modules.inventory.domain;

import com.sapiens.erp.modules.catalog.domain.Product;
import com.sapiens.erp.modules.catalog.domain.Warehouse;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

@Entity
@Table(name = "lots")
@Getter
@NoArgsConstructor
public class Lot {

    @Id
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "product_id", nullable = false)
    private Product product;

    @Column(precision = 10, scale = 3, nullable = false)
    private BigDecimal quantity;

    @Column(name = "purchase_price", precision = 12, scale = 2, nullable = false)
    private BigDecimal purchasePrice;

    /**
     * El lote entró sin costo conocido: se contó la mercancía antes de tener la
     * factura. Mientras sea true, {@link #purchasePrice} es cero de relleno y
     * no debe tomarse como costo real.
     */
    @Column(name = "cost_pending", nullable = false)
    private boolean costPending;

    @Column(name = "received_at", nullable = false)
    private LocalDate receivedAt;

    @Column(name = "expires_at")
    private LocalDate expiresAt;

    @Column(name = "invoice_number", length = 50)
    private String invoiceNumber;

    @Column(columnDefinition = "TEXT")
    private String notes;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "warehouse_id")
    private Warehouse warehouse;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    public static Lot create(Product product, BigDecimal quantity, BigDecimal purchasePrice,
                             LocalDate receivedAt, LocalDate expiresAt, String invoiceNumber,
                             String notes, Warehouse warehouse) {
        Lot lot = new Lot();
        lot.id = UUID.randomUUID();
        lot.product = product;
        lot.quantity = quantity;
        // Sin costo el lote entra marcado como pendiente. El cero es relleno
        // para la columna, no un costo: `costPending` es lo que manda.
        lot.costPending = purchasePrice == null;
        lot.purchasePrice = purchasePrice != null ? purchasePrice : BigDecimal.ZERO;
        lot.receivedAt = receivedAt != null ? receivedAt : LocalDate.now();
        lot.expiresAt = expiresAt;
        lot.invoiceNumber = invoiceNumber;
        lot.notes = notes;
        lot.warehouse = warehouse;
        lot.createdAt = Instant.now();
        return lot;
    }

    /**
     * Le pone al lote el costo que faltaba.
     *
     * <p>No hay que corregir ningún movimiento: la valoración y el costo de las
     * ventas se calculan en vivo sobre este campo, así que al escribirlo quedan
     * bien incluso las ventas que ya salieron de este lote.
     *
     * @throws IllegalStateException si el lote ya tenía costo. Reescribir el
     *         costo de un lote cerrado cambiaría en silencio el margen de
     *         ventas ya reportadas; para eso está el ajuste de inventario.
     */
    public void assignPendingCost(BigDecimal purchasePrice) {
        if (!costPending) {
            throw new IllegalStateException("El lote " + id + " ya tiene costo asignado");
        }
        this.purchasePrice = purchasePrice;
        this.costPending = false;
    }
}
