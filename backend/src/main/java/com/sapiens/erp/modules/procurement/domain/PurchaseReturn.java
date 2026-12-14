package com.sapiens.erp.modules.procurement.domain;

import com.sapiens.erp.modules.catalog.domain.Warehouse;
import com.sapiens.erp.shared.domain.AuditableEntity;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

/**
 * Devolución de mercancía a un proveedor.
 *
 * <p>Antes esto se registraba como merma, y entonces la pérdida parecía culpa
 * de la pescadería. Con el documento queda dicho que el pescado llegó malo,
 * de qué proveedor y qué se hizo: bajar la deuda o pedir reposición.
 */
@Entity
@Table(name = "purchase_returns")
@Getter
@Setter
@NoArgsConstructor
public class PurchaseReturn extends AuditableEntity {

    @Id
    private UUID id;

    @Column(name = "return_number", nullable = false, length = 20)
    private String number;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "supplier_id", nullable = false)
    private Supplier supplier;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "purchase_order_id")
    private PurchaseOrder purchaseOrder;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "warehouse_id")
    private Warehouse warehouse;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private PurchaseReturnStatus status = PurchaseReturnStatus.DRAFT;

    @Column(name = "return_date", nullable = false)
    private LocalDate returnDate;

    @Column(nullable = false, columnDefinition = "TEXT")
    private String reason;

    @Column(nullable = false, precision = 14, scale = 4)
    private BigDecimal total = BigDecimal.ZERO;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private PurchaseReturnSettlement settlement = PurchaseReturnSettlement.CREDIT_NOTE;

    @Column(columnDefinition = "TEXT")
    private String notes;

    @Column(name = "created_by", length = 100)
    private String createdBy;

    @Column(name = "confirmed_by", length = 100)
    private String confirmedBy;

    @Column(name = "confirmed_at")
    private Instant confirmedAt;

    @OneToMany(mappedBy = "purchaseReturn", cascade = CascadeType.ALL, orphanRemoval = true)
    private List<PurchaseReturnLine> lines = new ArrayList<>();

    public static PurchaseReturn draft(String number, Supplier supplier, PurchaseOrder order,
                                       Warehouse warehouse, LocalDate date, String reason,
                                       PurchaseReturnSettlement settlement, String notes, String createdBy) {
        PurchaseReturn r = new PurchaseReturn();
        r.id = UUID.randomUUID();
        r.number = number;
        r.supplier = supplier;
        r.purchaseOrder = order;
        r.warehouse = warehouse;
        r.returnDate = date != null ? date : LocalDate.now();
        r.reason = reason;
        r.settlement = settlement != null ? settlement : PurchaseReturnSettlement.CREDIT_NOTE;
        r.notes = notes;
        r.createdBy = createdBy;
        return r;
    }

    public void requireDraft() {
        if (status != PurchaseReturnStatus.DRAFT) {
            throw new IllegalStateException("La devolución " + number + " ya está "
                    + (status == PurchaseReturnStatus.CONFIRMED ? "confirmada" : "anulada")
                    + ": no admite cambios");
        }
    }

    public void recalculateTotal() {
        this.total = lines.stream()
                .map(PurchaseReturnLine::getLineTotal)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
    }

    public void confirm(String by) {
        requireDraft();
        if (lines.isEmpty()) {
            throw new IllegalStateException("La devolución " + number + " no tiene líneas");
        }
        recalculateTotal();
        this.status = PurchaseReturnStatus.CONFIRMED;
        this.confirmedBy = by;
        this.confirmedAt = Instant.now();
    }

    public void cancel() {
        requireDraft();
        this.status = PurchaseReturnStatus.CANCELLED;
    }
}
