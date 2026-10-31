package com.sapiens.erp.modules.storefront.domain;

/**
 * En qué parte de la tienda se muestra un atributo.
 *
 * <p>El mismo mecanismo clave-valor sirve para dos cosas distintas, y sin esta
 * distinción la ficha de especie acabaría como filtros del catálogo: nadie
 * quiere filtrar pescados por su nombre científico.
 */
public enum AttributeGroup {
    /** Panel lateral de la categoría: presentación, talla, procedencia. */
    FILTRO,
    /** Tabla de datos de la ficha: nombre científico, temporada, alérgenos. */
    FICHA
}
