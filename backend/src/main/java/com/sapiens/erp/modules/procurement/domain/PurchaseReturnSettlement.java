package com.sapiens.erp.modules.procurement.domain;

/** Qué se hace con el valor devuelto. */
public enum PurchaseReturnSettlement {
    /** Baja la deuda con el proveedor por ese monto. */
    CREDIT_NOTE,
    /** El proveedor repone la mercancía: la deuda no cambia. */
    REPLACEMENT
}
