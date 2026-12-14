package com.sapiens.erp.modules.inventory.domain;

import com.sapiens.erp.modules.catalog.domain.Warehouse;
import com.sapiens.erp.shared.domain.AuditableEntity;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

/**
 * Conteo físico del inventario.
 *
 * <p>Existe como documento y no como ajustes sueltos porque el cierre de mes
 * tiene que poder mostrarse completo: qué se contó, quién lo contó, qué
 * esperaba el sistema y qué diferencia hubo en cada producto. Ajustando uno
 * por uno esa información se pierde apenas se guarda.
 */
@Entity
@Table(name = "stocktakes")
@Getter
@Setter
@NoArgsConstructor
public class Stocktake extends AuditableEntity {

    @Id
    private UUID id;

    @Column(name = "stocktake_number", nullable = false, length = 20)
    private String number;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "warehouse_id")
    private Warehouse warehouse;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private StocktakeStatus status = StocktakeStatus.DRAFT;

    @Column(name = "count_date", nullable = false)
    private LocalDate countDate;

    @Column(columnDefinition = "TEXT")
    private String notes;

    @Column(name = "created_by", length = 100)
    private String createdBy;

    @Column(name = "confirmed_by", length = 100)
    private String confirmedBy;

    @Column(name = "confirmed_at")
    private Instant confirmedAt;

    @OneToMany(mappedBy = "stocktake", cascade = CascadeType.ALL, orphanRemoval = true)
    private List<StocktakeLine> lines = new ArrayList<>();

    public static Stocktake open(String number, Warehouse warehouse, LocalDate countDate,
                                 String notes, String createdBy) {
        Stocktake s = new Stocktake();
        s.id = UUID.randomUUID();
        s.number = number;
        s.warehouse = warehouse;
        s.countDate = countDate != null ? countDate : LocalDate.now();
        s.notes = notes;
        s.createdBy = createdBy;
        s.status = StocktakeStatus.DRAFT;
        return s;
    }

    public boolean isDraft() { return status == StocktakeStatus.DRAFT; }

    public void requireDraft() {
        if (!isDraft()) {
            throw new IllegalStateException(
                    "El conteo " + number + " ya está " +
                    (status == StocktakeStatus.CONFIRMED ? "confirmado" : "anulado") +
                    ": no admite cambios");
        }
    }

    public void confirm(String by) {
        requireDraft();
        if (lines.stream().noneMatch(StocktakeLine::isCounted)) {
            throw new IllegalStateException("El conteo " + number + " no tiene ninguna línea contada");
        }
        this.status = StocktakeStatus.CONFIRMED;
        this.confirmedBy = by;
        this.confirmedAt = Instant.now();
    }

    public void cancel() {
        requireDraft();
        this.status = StocktakeStatus.CANCELLED;
    }
}
