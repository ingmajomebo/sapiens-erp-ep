package com.sapiens.erp.modules.finance.api.dto;

import com.sapiens.erp.modules.finance.domain.CashSession;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;

public record CashSessionResponse(
        UUID id,
        String sessionNumber,
        String openedByName,
        String closedByName,
        Instant openedAt,
        Instant closedAt,
        BigDecimal openingBalance,
        BigDecimal expectedBalance,
        BigDecimal countedBalance,
        BigDecimal variance,
        BigDecimal openingBase,
        BigDecimal openingVariance,
        Map<String, Integer> openingBreakdown,
        Map<String, Integer> closingBreakdown,
        String status,
        String notes
) {
    public static CashSessionResponse from(CashSession s) {
        return new CashSessionResponse(
                s.getId(),
                s.getSessionNumber(),
                s.getOpenedBy() != null ? s.getOpenedBy().getName() : null,
                s.getClosedBy() != null ? s.getClosedBy().getName() : null,
                s.getOpenedAt(),
                s.getClosedAt(),
                s.getOpeningBalance(),
                s.getExpectedBalance(),
                s.getCountedBalance(),
                s.getVariance(),
                s.getOpeningBase(),
                s.getOpeningVariance(),
                s.getOpeningBreakdown(),
                s.getClosingBreakdown(),
                s.getStatus().name(),
                s.getNotes()
        );
    }
}
