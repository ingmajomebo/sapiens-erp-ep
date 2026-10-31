package com.sapiens.erp.modules.finance;

import com.sapiens.erp.modules.finance.api.dto.CashBaseResponse;
import com.sapiens.erp.modules.finance.api.dto.CloseRegisterRequest;
import com.sapiens.erp.modules.finance.api.dto.OpenRegisterRequest;
import com.sapiens.erp.modules.finance.application.CashSessionService;
import com.sapiens.erp.modules.finance.domain.*;
import com.sapiens.erp.modules.identity.domain.User;
import com.sapiens.erp.modules.identity.domain.UserRepository;
import org.junit.jupiter.api.*;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
@DisplayName("CashSessionService — base de apertura y conteo de billetes")
class CashSessionServiceTest {

    @Mock CashSessionRepository cashSessionRepository;
    @Mock CashSessionMovementRepository movementRepository;
    @Mock FinancialAccountRepository financialAccountRepository;
    @Mock FinancialMovementRepository financialMovementRepository;
    @Mock UserRepository userRepository;
    @Mock User user;
    @InjectMocks CashSessionService service;

    private final UUID userId = UUID.randomUUID();

    @BeforeEach
    void setUp() {
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(userId.toString(), "n/a", java.util.List.of()));
        lenient().when(userRepository.findById(userId)).thenReturn(Optional.of(user));
        lenient().when(user.getId()).thenReturn(userId);
        lenient().when(cashSessionRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));
        lenient().when(movementRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));
        lenient().when(cashSessionRepository.findMaxSessionSequence()).thenReturn(0);
    }

    @AfterEach
    void tearDown() {
        SecurityContextHolder.clearContext();
    }

    /** Sesión cerrada previa: su efectivo contado es la base de la próxima apertura. */
    private void previousCloseWith(String countedBalance) {
        CashSession previous = CashSession.open(user, new BigDecimal("100000"), null, null, null, null, "CS-2026-001");
        previous.close(user, new BigDecimal(countedBalance), new BigDecimal(countedBalance), null, null);
        lenient().when(cashSessionRepository
                        .findFirstByStatusAndDeletedAtIsNullOrderByClosedAtDesc(CashSessionStatus.CLOSED))
                .thenReturn(Optional.of(previous));
    }

    // ── Base sugerida ─────────────────────────────────────────────────────────

    @Nested
    @DisplayName("getSuggestedBase()")
    class SuggestedBase {

        @Test
        @DisplayName("es el efectivo contado en el último cierre")
        void usesPreviousClose() {
            previousCloseWith("300000");
            CashBaseResponse base = service.getSuggestedBase();
            assertThat(base.base()).isEqualByComparingTo("300000");
            assertThat(base.previousSessionNumber()).isEqualTo("CS-2026-001");
        }

        @Test
        @DisplayName("es 0 cuando no hay cierre previo")
        void zeroWithoutHistory() {
            when(cashSessionRepository
                    .findFirstByStatusAndDeletedAtIsNullOrderByClosedAtDesc(CashSessionStatus.CLOSED))
                    .thenReturn(Optional.empty());
            CashBaseResponse base = service.getSuggestedBase();
            assertThat(base.base()).isEqualByComparingTo("0");
            assertThat(base.previousSessionNumber()).isNull();
        }
    }

    // ── Apertura ──────────────────────────────────────────────────────────────

    @Nested
    @DisplayName("open()")
    class Open {

        @Test
        @DisplayName("guarda base, diferencia y detalle del conteo")
        void storesCount() {
            previousCloseWith("300000");
            Map<String, Integer> count = Map.of("100000", 2, "50000", 2);

            service.open(new OpenRegisterRequest(new BigDecimal("300000"), count, null));

            ArgumentCaptor<CashSession> captor = ArgumentCaptor.forClass(CashSession.class);
            verify(cashSessionRepository).save(captor.capture());
            CashSession saved = captor.getValue();
            assertThat(saved.getOpeningBalance()).isEqualByComparingTo("300000");
            assertThat(saved.getOpeningBase()).isEqualByComparingTo("300000");
            assertThat(saved.getOpeningVariance()).isEqualByComparingTo("0");
            assertThat(saved.getOpeningBreakdown()).containsEntry("100000", 2);
        }

        @Test
        @DisplayName("exige notas cuando el conteo no coincide con la base")
        void requiresNotesOnVariance() {
            previousCloseWith("300000");

            assertThatThrownBy(() -> service.open(
                    new OpenRegisterRequest(new BigDecimal("250000"), null, null)))
                    .isInstanceOf(ResponseStatusException.class)
                    .hasMessageContaining("notas son obligatorias");

            verify(cashSessionRepository, never()).save(any());
        }

        @Test
        @DisplayName("abre con diferencia cuando el cajero la explica")
        void opensWithExplainedVariance() {
            previousCloseWith("300000");

            service.open(new OpenRegisterRequest(new BigDecimal("250000"), null, "Faltaba un billete de 50.000"));

            ArgumentCaptor<CashSession> captor = ArgumentCaptor.forClass(CashSession.class);
            verify(cashSessionRepository).save(captor.capture());
            assertThat(captor.getValue().getOpeningVariance()).isEqualByComparingTo("-50000");
        }

        @Test
        @DisplayName("rechaza un conteo que no suma el efectivo declarado")
        void rejectsMismatchedCount() {
            assertThatThrownBy(() -> service.open(
                    new OpenRegisterRequest(new BigDecimal("300000"), Map.of("50000", 2), null)))
                    .isInstanceOf(ResponseStatusException.class)
                    .hasMessageContaining("no coincide");

            verify(cashSessionRepository, never()).save(any());
        }
    }

    // ── Cierre ────────────────────────────────────────────────────────────────

    @Nested
    @DisplayName("close()")
    class Close {

        private CashSession openSession() {
            CashSession session = CashSession.open(user, new BigDecimal("300000"),
                    new BigDecimal("300000"), BigDecimal.ZERO, null, null, "CS-2026-002");
            lenient().when(cashSessionRepository.findById(session.getId())).thenReturn(Optional.of(session));
            lenient().when(movementRepository.sumCashIn(session.getId())).thenReturn(BigDecimal.ZERO);
            lenient().when(movementRepository.sumCashOut(session.getId())).thenReturn(BigDecimal.ZERO);
            return session;
        }

        @Test
        @DisplayName("guarda el detalle del conteo cuando cuadra")
        void storesBreakdown() {
            CashSession session = openSession();

            service.close(session.getId(),
                    new CloseRegisterRequest(new BigDecimal("300000"), Map.of("100000", 3), null));

            assertThat(session.getClosingBreakdown()).containsEntry("100000", 3);
            assertThat(session.getStatus()).isEqualTo(CashSessionStatus.CLOSED);
        }

        @Test
        @DisplayName("rechaza un conteo que no suma el efectivo contado")
        void rejectsMismatchedCount() {
            CashSession session = openSession();

            assertThatThrownBy(() -> service.close(session.getId(),
                    new CloseRegisterRequest(new BigDecimal("300000"), Map.of("100000", 2), null)))
                    .isInstanceOf(ResponseStatusException.class)
                    .hasMessageContaining("no coincide");

            assertThat(session.getStatus()).isEqualTo(CashSessionStatus.OPEN);
        }
    }
}
