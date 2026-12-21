package com.sapiens.erp.modules.marketplace.domain.exception;

import com.sapiens.erp.modules.marketplace.domain.MarketplacePlatform;

/**
 * Llegó un pedido con un producto que no tiene equivalencia en el catálogo.
 *
 * <p>No se adivina: convertirlo al producto «más parecido» sacaría de la nevera
 * un pescado que nadie pidió. El pedido queda marcado y se reintenta cuando
 * alguien cree la equivalencia.
 */
public class UnmappedProductException extends RuntimeException {
    public UnmappedProductException(MarketplacePlatform platform, String externalSku, String name) {
        super("El producto '" + name + "' (código " + externalSku + " en " + platform.nombre()
                + ") no tiene equivalencia en el catálogo");
    }
}
