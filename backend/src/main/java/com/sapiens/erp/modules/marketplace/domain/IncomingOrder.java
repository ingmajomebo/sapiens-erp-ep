package com.sapiens.erp.modules.marketplace.domain;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

/**
 * Pedido de una plataforma ya traducido a un lenguaje común.
 *
 * <p>Rappi y DiDi mandan formas distintas; este es el punto donde dejan de
 * importar. Todo lo que está río abajo —crear el pedido, descargar inventario,
 * la pantalla— habla solo de esto, así que una tercera plataforma se agrega
 * escribiendo su traductor y nada más.
 */
public record IncomingOrder(
        MarketplacePlatform platform,
        String externalId,
        String externalCode,
        String storeId,
        Instant placedAt,
        /** true si la recoge un domiciliario de la plataforma. */
        boolean delivery,
        String customerName,
        String customerPhone,
        String deliveryAddress,
        String notes,
        BigDecimal total,
        List<IncomingLine> lines
) {
    /**
     * @param externalSku  identificador del producto EN LA PLATAFORMA, que es
     *                     lo que hay que traducir contra el catálogo del ERP
     * @param unitPrice    precio al que la plataforma se lo cobró al cliente,
     *                     que no tiene por qué ser el precio de lista del ERP
     */
    public record IncomingLine(
            String externalSku,
            String name,
            BigDecimal quantity,
            BigDecimal unitPrice,
            String notes
    ) {}
}
