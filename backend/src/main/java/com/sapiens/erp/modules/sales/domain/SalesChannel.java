package com.sapiens.erp.modules.sales.domain;

/**
 * Por dónde entró la venta.
 *
 * <p>No es lo mismo que la plataforma de la integración: aquí interesa cómo
 * leer la cifra —qué margen deja, qué comisión se llevó, quién la atendió—, no
 * con qué API hay que hablar.
 */
public enum SalesChannel {
    /** Enlace público de pedidos de la casa. */
    PUBLIC,
    /** Mostrador: lo registró un usuario del ERP. */
    ADMIN,
    RAPPI,
    DIDI;

    /** ¿Entró por una plataforma de domicilios ajena? */
    public boolean isMarketplace() {
        return this == RAPPI || this == DIDI;
    }
}
