package com.sapiens.erp.modules.catalog.domain;

/**
 * Cómo se conserva y se vende el producto.
 *
 * Es un atributo de la ficha, no del lote: un producto es siempre fresco o
 * siempre congelado. Si la pescadería vende el mismo pescado de las dos
 * formas, son dos productos distintos —como ya ocurre con el precio y el
 * stock—, porque el cliente los paga a precios distintos.
 *
 * El campo admite null a propósito: lo que no es pescado tal cual (extractos,
 * aceites, chorizos, coco rallado) no es ni fresco ni congelado, y forzarle
 * una de las dos etiquetas sería mentirle al cliente.
 */
public enum Conservation {
    FRESH,
    FROZEN
}
