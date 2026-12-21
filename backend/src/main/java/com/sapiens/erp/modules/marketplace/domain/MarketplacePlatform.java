package com.sapiens.erp.modules.marketplace.domain;

/**
 * Plataforma de domicilios por la que entra un pedido.
 *
 * <p>No es lo mismo que {@code SalesChannel}: el canal dice por dónde se vendió
 * y vive en el pedido del ERP; esto dice con qué integración hay que hablar
 * para aceptar, rechazar o avisar que está listo.
 */
public enum MarketplacePlatform {
    RAPPI("Rappi"),
    DIDI("DiDi Food");

    /** Como la nombra la gente y como la nombra la pantalla. «DIDI» no se lee igual. */
    private final String nombre;

    MarketplacePlatform(String nombre) {
        this.nombre = nombre;
    }

    public String nombre() {
        return nombre;
    }
}
