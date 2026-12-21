package com.sapiens.erp.modules.marketplace.domain.exception;

import java.util.UUID;

public class MarketplaceOrderNotFoundException extends RuntimeException {
    public MarketplaceOrderNotFoundException(UUID id) {
        super("Pedido de plataforma no encontrado: " + id);
    }
}
