package com.sapiens.erp.modules.marketplace.domain.exception;

import com.sapiens.erp.modules.marketplace.domain.MarketplacePlatform;

/**
 * No se pudo hablar con la plataforma para responderle el pedido.
 *
 * <p>Se distingue de un error nuestro a propósito. Como el inventario se
 * descarga antes de responder, todo revierte junto: no sale pescado de la
 * nevera y el pedido queda sin contestar, tal como estaba. Quien está en el
 * mostrador necesita leer que el problema es de la plataforma y que puede
 * volver a intentarlo, no un «Internal server error».
 */
public class MarketplaceUnreachableException extends RuntimeException {
    public MarketplaceUnreachableException(MarketplacePlatform platform, String accion, Throwable cause) {
        super("No se pudo " + accion + " el pedido en " + platform.nombre()
                + ": la plataforma no respondió. No se descontó inventario y el pedido"
                + " sigue sin responder; vuelve a intentarlo.", cause);
    }
}
