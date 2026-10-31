package com.sapiens.erp.modules.finance.application;

import com.sapiens.erp.modules.finance.api.dto.*;
import com.sapiens.erp.modules.finance.domain.*;
import com.sapiens.erp.modules.finance.domain.exception.InsufficientCashException;
import com.sapiens.erp.modules.identity.domain.User;
import com.sapiens.erp.modules.identity.domain.UserRepository;
import lombok.RequiredArgsConstructor;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.time.Year;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class CashSessionService {

    private static final Logger log = LoggerFactory.getLogger(CashSessionService.class);

    private final CashSessionRepository cashSessionRepository;
    private final CashSessionMovementRepository movementRepository;
    private final FinancialAccountRepository financialAccountRepository;
    private final FinancialMovementRepository financialMovementRepository;
    private final UserRepository userRepository;

    // ── Current session KPIs ──────────────────────────────────────────────────

    @Transactional(readOnly = true)
    public Optional<CashKpisResponse> getKpis() {
        return cashSessionRepository
                .findFirstByStatusAndDeletedAtIsNull(CashSessionStatus.OPEN)
                .map(this::buildKpis);
    }

    private CashKpisResponse buildKpis(CashSession session) {
        UUID sid = session.getId();
        BigDecimal cashIn  = movementRepository.sumCashIn(sid);
        BigDecimal cashOut = movementRepository.sumCashOut(sid);
        BigDecimal expected = session.getOpeningBalance().add(cashIn).subtract(cashOut);

        return new CashKpisResponse(
                sid,
                session.getSessionNumber(),
                session.getStatus().name(),
                session.getOpenedAt(),
                session.getOpenedBy() != null ? session.getOpenedBy().getName() : null,
                session.getOpeningBalance(),
                expected,
                movementRepository.sumTotalSales(sid),
                movementRepository.sumApPayments(sid),
                movementRepository.sumExpenses(sid),
                movementRepository.sumManualIn(sid),
                movementRepository.sumManualOut(sid),
                movementRepository.countBySessionId(sid),
                cashIn,
                movementRepository.sumCardIn(sid),
                movementRepository.sumTransferIn(sid)
        );
    }

    // ── Conteo de billetes y base de apertura ────────────────────────────────

    private static String plain(BigDecimal value) {
        return value.stripTrailingZeros().toPlainString();
    }

    /** Suma de (denominación × cantidad); null cuando no se envió conteo. */
    private BigDecimal countedTotal(Map<String, Integer> denominations) {
        if (denominations == null || denominations.isEmpty()) return null;
        BigDecimal total = BigDecimal.ZERO;
        for (Map.Entry<String, Integer> entry : denominations.entrySet()) {
            BigDecimal denomination;
            try {
                denomination = new BigDecimal(entry.getKey().trim());
            } catch (NumberFormatException ex) {
                throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY,
                        "Denominación inválida en el conteo: " + entry.getKey());
            }
            int quantity = entry.getValue() != null ? entry.getValue() : 0;
            if (denomination.signum() <= 0 || quantity < 0) {
                throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY,
                        "Denominación o cantidad inválida en el conteo: " + entry.getKey());
            }
            total = total.add(denomination.multiply(BigDecimal.valueOf(quantity)));
        }
        return total;
    }

    /** El detalle contado y el monto declarado tienen que ser el mismo dinero. */
    private void requireMatchingCount(Map<String, Integer> denominations, BigDecimal declared, String what) {
        BigDecimal counted = countedTotal(denominations);
        if (counted != null && counted.compareTo(declared) != 0) {
            throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY,
                    "El conteo de billetes suma " + plain(counted) + " y no coincide con " + what +
                    " (" + plain(declared) + ")");
        }
    }

    /** Base de la próxima apertura: el efectivo contado en el último cierre. */
    @Transactional(readOnly = true)
    public CashBaseResponse getSuggestedBase() {
        return cashSessionRepository
                .findFirstByStatusAndDeletedAtIsNullOrderByClosedAtDesc(CashSessionStatus.CLOSED)
                .map(previous -> new CashBaseResponse(
                        previous.getCountedBalance() != null ? previous.getCountedBalance() : BigDecimal.ZERO,
                        previous.getSessionNumber(),
                        previous.getClosedAt()))
                .orElseGet(() -> new CashBaseResponse(BigDecimal.ZERO, null, null));
    }

    // ── Open ──────────────────────────────────────────────────────────────────

    @Transactional
    @SuppressWarnings("null")
    public CashSessionResponse open(OpenRegisterRequest req) {
        if (cashSessionRepository.existsByStatusAndDeletedAtIsNull(CashSessionStatus.OPEN)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Ya existe una sesión de caja abierta");
        }

        User user = resolveCurrentUser();
        BigDecimal opening = req.openingBalance() != null ? req.openingBalance() : BigDecimal.ZERO;
        requireMatchingCount(req.denominations(), opening, "el efectivo de apertura");

        // El cajero cuenta la base (lo que quedó en el último cierre) y firma
        // cualquier diferencia: así se sabe con cuánto dinero arrancó de verdad.
        CashBaseResponse base = getSuggestedBase();
        BigDecimal openingVariance = opening.subtract(base.base());
        if (openingVariance.compareTo(BigDecimal.ZERO) != 0 && (req.notes() == null || req.notes().isBlank())) {
            throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY,
                    "Las notas son obligatorias cuando el conteo de apertura no coincide con la base de " +
                    plain(base.base()) + " (diferencia: " + plain(openingVariance) + ")");
        }

        CashSession session = CashSession.open(user, opening, base.base(), openingVariance,
                req.denominations(), req.notes(), generateSessionNumber());
        cashSessionRepository.save(session);

        // OPENING movement — so the initial amount appears in the audit log
        CashSessionMovement openingMovement = CashSessionMovement.create(
                session, CashMovementType.OPENING, CashMovementDirection.IN,
                CashPaymentMethod.CASH, opening,
                session.getSessionNumber(), "Apertura de caja", user.getId());
        movementRepository.save(openingMovement);

        log.info("Sesión de caja {} abierta con saldo inicial {}", session.getSessionNumber(), opening);
        return CashSessionResponse.from(session);
    }

    // ── Close ─────────────────────────────────────────────────────────────────

    @Transactional
    @SuppressWarnings("null")
    public CashSessionResponse close(UUID sessionId, CloseRegisterRequest req) {
        CashSession session = cashSessionRepository.findById(sessionId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Sesión no encontrada"));

        if (session.getStatus() != CashSessionStatus.OPEN) {
            throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY, "La sesión ya fue cerrada");
        }

        UUID sid = session.getId();
        BigDecimal cashIn  = movementRepository.sumCashIn(sid);
        BigDecimal cashOut = movementRepository.sumCashOut(sid);
        BigDecimal expected = session.getOpeningBalance().add(cashIn).subtract(cashOut);
        BigDecimal variance = req.countedBalance().subtract(expected);

        if (variance.compareTo(BigDecimal.ZERO) != 0 && (req.notes() == null || req.notes().isBlank())) {
            throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY,
                    "Las notas son obligatorias cuando hay diferencia de arqueo (diferencia: " +
                    variance.stripTrailingZeros().toPlainString() + ")");
        }

        requireMatchingCount(req.denominations(), req.countedBalance(), "el efectivo contado");

        User user = resolveCurrentUser();
        session.close(user, expected, req.countedBalance(), req.denominations(), req.notes());
        cashSessionRepository.save(session);

        // Register variance in Finance if non-zero and a CASH account exists
        if (variance.compareTo(BigDecimal.ZERO) != 0) {
            financialAccountRepository.findFirstActiveCashAccount().ifPresent(account -> {
                String concept = "Diferencia de arqueo sesión " + session.getSessionNumber();
                FinancialMovement adj = variance.signum() > 0
                        ? FinancialMovement.createIncome(account, variance.abs(), concept,
                                session.getSessionNumber(), session.getId())
                        : FinancialMovement.createExpense(account, variance.abs(), concept,
                                session.getSessionNumber(), session.getId());
                financialMovementRepository.save(adj);
                financialAccountRepository.save(account);
                log.info("Diferencia de arqueo {} registrada en Finance para sesión {}",
                        variance, session.getSessionNumber());
            });
        }

        log.info("Sesión {} cerrada. Esperado={}, Contado={}, Diferencia={}",
                session.getSessionNumber(), expected, req.countedBalance(), variance);
        return CashSessionResponse.from(session);
    }

    // ── Manual movement ───────────────────────────────────────────────────────

    @Transactional
    @SuppressWarnings("null")
    public CashMovementResponse createManualMovement(UUID sessionId, CashMovementRequest req) {
        CashSession session = cashSessionRepository.findById(sessionId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Sesión no encontrada"));

        if (session.getStatus() != CashSessionStatus.OPEN) {
            throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY,
                    "Solo se pueden registrar movimientos en una sesión abierta");
        }

        if (req.direction() == CashMovementDirection.OUT && req.paymentMethod() == CashPaymentMethod.CASH) {
            UUID sid = session.getId();
            BigDecimal cashIn  = movementRepository.sumCashIn(sid);
            BigDecimal cashOut = movementRepository.sumCashOut(sid);
            BigDecimal available = session.getOpeningBalance().add(cashIn).subtract(cashOut);
            if (req.amount().compareTo(available) > 0) {
                throw new InsufficientCashException(
                        "El egreso de " + req.amount().stripTrailingZeros().toPlainString() +
                        " supera el efectivo disponible (" + available.stripTrailingZeros().toPlainString() + ")");
            }
        }

        CashMovementType type = req.direction() == CashMovementDirection.IN
                ? CashMovementType.MANUAL_INCOME
                : CashMovementType.MANUAL_EXPENSE;

        CashSessionMovement movement = CashSessionMovement.create(
                session, type, req.direction(), req.paymentMethod(),
                req.amount(), null, req.description(), currentUserId());
        movementRepository.save(movement);
        return CashMovementResponse.from(movement);
    }

    // ── Movements list ────────────────────────────────────────────────────────

    @Transactional(readOnly = true)
    @SuppressWarnings("null")
    public Page<CashMovementResponse> getMovements(UUID sessionId, Pageable pageable) {
        if (!cashSessionRepository.existsById(sessionId)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Sesión no encontrada");
        }
        return movementRepository
                .findBySessionIdOrderByCreatedAtDesc(sessionId, pageable)
                .map(CashMovementResponse::from);
    }

    // ── History ───────────────────────────────────────────────────────────────

    @Transactional(readOnly = true)
    public Page<CashSessionResponse> getHistory(Pageable pageable) {
        return cashSessionRepository
                .findAllByDeletedAtIsNullOrderByOpenedAtDesc(pageable)
                .map(CashSessionResponse::from);
    }

    // ── Automatic movements (called from within other services' transactions) ──

    /**
     * Records a movement only if the given financial account is a CASH-type account
     * and there is an open session. Silently skips if either condition is not met.
     */
    public void autoMovementIfCashAccount(UUID financialAccountId, CashMovementType type,
                                           CashMovementDirection direction, BigDecimal amount,
                                           String reference, String description) {
        if (financialAccountId == null || amount == null || amount.signum() <= 0) return;
        financialAccountRepository.findByIdAndDeletedAtIsNull(financialAccountId)
                .filter(a -> a.getAccountType() == FinancialAccountType.CASH)
                .ifPresent(a -> autoMovement(type, direction, CashPaymentMethod.CASH,
                        amount, reference, description));
    }

    /**
     * Records a movement in the current open session with the given payment method.
     * Silently skips if no session is open.
     */
    @SuppressWarnings("null")
    public void autoMovement(CashMovementType type, CashMovementDirection direction,
                               CashPaymentMethod paymentMethod, BigDecimal amount,
                               String reference, String description) {
        if (amount == null || amount.signum() <= 0) return;
        cashSessionRepository.findFirstByStatusAndDeletedAtIsNull(CashSessionStatus.OPEN)
                .ifPresentOrElse(
                        session -> {
                            CashSessionMovement m = CashSessionMovement.create(
                                    session, type, direction, paymentMethod,
                                    amount, reference, description, currentUserIdOrNull());
                            movementRepository.save(m);
                        },
                        () -> log.debug("Sin sesión de caja abierta; omitiendo movimiento automático [{}]", type)
                );
    }

    // ── Helpers ───────────────────────────────────────────────────────────────

    @SuppressWarnings("null")
    private User resolveCurrentUser() {
        var auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !auth.isAuthenticated()) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED);
        }
        try {
            return userRepository.findById(UUID.fromString(auth.getName()))
                    .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED));
        } catch (IllegalArgumentException e) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED);
        }
    }

    private UUID currentUserIdOrNull() {
        try {
            var auth = SecurityContextHolder.getContext().getAuthentication();
            if (auth == null || !auth.isAuthenticated()) return null;
            return UUID.fromString(auth.getName());
        } catch (Exception e) {
            return null;
        }
    }

    private UUID currentUserId() {
        UUID id = currentUserIdOrNull();
        if (id == null) throw new ResponseStatusException(HttpStatus.UNAUTHORIZED);
        return id;
    }

    private String generateSessionNumber() {
        int year = Year.now().getValue();
        int seq = cashSessionRepository.findMaxSessionSequence() + 1;
        return String.format("CS-%d-%03d", year, seq);
    }
}
