package com.sapiens.erp.modules.sales.domain;

import com.sapiens.erp.shared.domain.AuditableEntity;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

/**
 * Nota crédito NC-NNNNNN: corrección contable al cancelar una factura emitida o pagada.
 * TODO(contabilidad): cuando exista el módulo de asientos, generar aquí el asiento inverso.
 */
@Entity
@Table(name = "credit_notes")
@Getter
@Setter
@NoArgsConstructor
public class CreditNote extends AuditableEntity {

    @Id
    private UUID id;

    @Column(name = "note_number", length = 20, nullable = false, unique = true)
    private String noteNumber;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "invoice_id", nullable = false)
    private SalesInvoice invoice;

    @Column(nullable = false, columnDefinition = "TEXT")
    private String reason;

    @Column(nullable = false, precision = 14, scale = 4)
    private BigDecimal total;

    @Column(name = "issued_at", nullable = false)
    private Instant issuedAt;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private CreditNoteKind kind = CreditNoteKind.TOTAL;

    /** Si la mercancía volvió al inventario. Falsa cuando llegó en mal estado. */
    @Column(nullable = false)
    private boolean restocked = true;

    @Column(name = "created_by", length = 100)
    private String createdBy;

    @OneToMany(mappedBy = "creditNote", cascade = CascadeType.ALL, orphanRemoval = true)
    private List<CreditNoteLine> lines = new ArrayList<>();

    /** Anulación de la factura completa. */
    public static CreditNote issue(String noteNumber, SalesInvoice invoice, String reason) {
        CreditNote nc = base(noteNumber, invoice, reason);
        nc.total = invoice.getTotal();
        nc.kind = CreditNoteKind.TOTAL;
        return nc;
    }

    /** Devolución de parte de la factura; el total lo fijan las líneas. */
    public static CreditNote partial(String noteNumber, SalesInvoice invoice, String reason,
                                     boolean restocked, String createdBy) {
        CreditNote nc = base(noteNumber, invoice, reason);
        nc.total = BigDecimal.ZERO;
        nc.kind = CreditNoteKind.PARTIAL;
        nc.restocked = restocked;
        nc.createdBy = createdBy;
        return nc;
    }

    private static CreditNote base(String noteNumber, SalesInvoice invoice, String reason) {
        CreditNote nc = new CreditNote();
        nc.id = UUID.randomUUID();
        nc.noteNumber = noteNumber;
        nc.invoice = invoice;
        nc.reason = reason;
        nc.issuedAt = Instant.now();
        return nc;
    }

    public void addLine(CreditNoteLine line) {
        lines.add(line);
        this.total = this.total.add(line.getLineTotal());
    }
}
