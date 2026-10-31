package com.sapiens.erp.modules.finance.domain;

import com.sapiens.erp.modules.identity.domain.User;
import com.sapiens.erp.shared.domain.AuditableEntity;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;

@Entity
@Table(name = "cash_sessions")
@Getter
@Setter
@NoArgsConstructor
public class CashSession extends AuditableEntity {

    @Id
    private UUID id;

    @Column(name = "session_number", nullable = false, length = 30)
    private String sessionNumber;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "opened_by", nullable = false)
    private User openedBy;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "closed_by")
    private User closedBy;

    @Column(name = "opened_at", nullable = false)
    private Instant openedAt;

    @Column(name = "closed_at")
    private Instant closedAt;

    @Column(name = "opening_balance", nullable = false, precision = 14, scale = 4)
    private BigDecimal openingBalance;

    @Column(name = "expected_balance", precision = 14, scale = 4)
    private BigDecimal expectedBalance;

    @Column(name = "counted_balance", precision = 14, scale = 4)
    private BigDecimal countedBalance;

    @Column(precision = 14, scale = 4)
    private BigDecimal variance;

    /** Efectivo contado en el cierre anterior: lo que el cajero debía encontrar al abrir. */
    @Column(name = "opening_base", precision = 14, scale = 4)
    private BigDecimal openingBase;

    /** Diferencia del conteo de apertura contra la base (0 cuando cuadró). */
    @Column(name = "opening_variance", precision = 14, scale = 4)
    private BigDecimal openingVariance;

    /** Detalle del conteo de apertura: {denominación: cantidad}. */
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "opening_breakdown", columnDefinition = "jsonb")
    private Map<String, Integer> openingBreakdown;

    /** Detalle del conteo de cierre; null cuando se cerró con el total a mano. */
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "closing_breakdown", columnDefinition = "jsonb")
    private Map<String, Integer> closingBreakdown;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private CashSessionStatus status;

    @Column(columnDefinition = "TEXT")
    private String notes;

    public static CashSession open(User openedBy, BigDecimal openingBalance, BigDecimal base,
                                  BigDecimal variance, Map<String, Integer> breakdown,
                                  String notes, String sessionNumber) {
        CashSession s = new CashSession();
        s.id = UUID.randomUUID();
        s.sessionNumber = sessionNumber;
        s.openedBy = openedBy;
        s.openedAt = Instant.now();
        s.openingBalance = openingBalance != null ? openingBalance : BigDecimal.ZERO;
        s.openingBase = base;
        s.openingVariance = variance;
        s.openingBreakdown = breakdown != null && !breakdown.isEmpty() ? breakdown : null;
        s.status = CashSessionStatus.OPEN;
        s.notes = notes;
        return s;
    }

    public void close(User closedBy, BigDecimal expectedBalance, BigDecimal countedBalance,
                      Map<String, Integer> breakdown, String notes) {
        this.closedBy = closedBy;
        this.closedAt = Instant.now();
        this.expectedBalance = expectedBalance;
        this.countedBalance = countedBalance;
        this.variance = countedBalance.subtract(expectedBalance);
        this.closingBreakdown = breakdown != null && !breakdown.isEmpty() ? breakdown : null;
        this.status = CashSessionStatus.CLOSED;
        if (notes != null && !notes.isBlank()) this.notes = notes;
    }
}
