package com.sapiens.erp.modules.finance.api.dto;

import jakarta.validation.constraints.NotNull;

import java.math.BigDecimal;
import java.util.Map;

/**
 * @param countedBalance efectivo contado en el arqueo
 * @param denominations  conteo opcional {denominación: cantidad}; si viene, debe
 *                       sumar exactamente countedBalance
 */
public record CloseRegisterRequest(
        @NotNull BigDecimal countedBalance,
        Map<String, Integer> denominations,
        String notes
) {}
