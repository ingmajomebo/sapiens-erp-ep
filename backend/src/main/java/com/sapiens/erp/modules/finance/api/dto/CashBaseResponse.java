package com.sapiens.erp.modules.finance.api.dto;

import java.math.BigDecimal;
import java.time.Instant;

/**
 * Base que el cajero debe encontrar al abrir: el efectivo contado en el último
 * cierre. Sin cierre previo la base es 0 y los datos de la sesión van nulos.
 */
public record CashBaseResponse(
        BigDecimal base,
        String previousSessionNumber,
        Instant previousClosedAt
) {}
