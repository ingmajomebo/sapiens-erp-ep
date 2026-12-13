package com.sapiens.erp.modules.finance.api.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;

/**
 * Deuda a un proveedor que no viene de una orden de compra.
 *
 * No lleva productos ni cantidades a propósito: es un valor que se debe. El
 * concepto es obligatorio porque una deuda sin explicación es imposible de
 * conciliar tres meses después.
 */
public record ManualPayableRequest(
        @NotNull UUID supplierId,
        @NotNull @DecimalMin(value = "0.01", message = "El valor de la deuda debe ser mayor a 0")
        BigDecimal amount,
        LocalDate dueDate,
        @NotBlank @Size(max = 500) String concept
) {}
