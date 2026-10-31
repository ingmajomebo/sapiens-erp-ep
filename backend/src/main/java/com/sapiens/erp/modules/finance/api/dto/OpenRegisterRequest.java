package com.sapiens.erp.modules.finance.api.dto;

import java.math.BigDecimal;
import java.util.Map;

/**
 * @param openingBalance efectivo con el que realmente se abre la caja
 * @param denominations  conteo opcional {denominación: cantidad}; si viene, debe
 *                       sumar exactamente openingBalance
 * @param notes          obligatorias cuando el conteo no coincide con la base
 */
public record OpenRegisterRequest(
        BigDecimal openingBalance,
        Map<String, Integer> denominations,
        String notes
) {}
