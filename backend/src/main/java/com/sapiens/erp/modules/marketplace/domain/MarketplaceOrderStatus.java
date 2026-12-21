package com.sapiens.erp.modules.marketplace.domain;

/**
 * Vida del pedido dentro de la integración, que no es la del pedido del ERP.
 *
 * <p>RECEIVED → el pedido llegó y ya se convirtió en pedido del ERP, pero
 * todavía no se le ha dicho nada a la plataforma. Es el estado en el que el
 * reloj de ellos corre: si nadie responde, lo cancelan solos.
 *
 * <p>FAILED → llegó y no se pudo convertir (un producto sin equivalencia, por
 * ejemplo). No se pierde: queda con el motivo y el cuerpo original para
 * arreglarlo y reintentarlo.
 */
public enum MarketplaceOrderStatus {
    RECEIVED,
    ACCEPTED,
    REJECTED,
    /** Cancelado por la plataforma o por el cliente después de aceptado. */
    CANCELLED,
    FAILED
}
