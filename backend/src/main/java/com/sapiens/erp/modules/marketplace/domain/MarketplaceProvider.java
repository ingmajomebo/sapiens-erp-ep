package com.sapiens.erp.modules.marketplace.domain;

import java.util.List;

/**
 * Lo que el ERP necesita de una plataforma de domicilios, y nada más.
 *
 * <p>Mismo criterio que el proveedor de facturación electrónica: el resto del
 * sistema no sabe si detrás hay Rappi, DiDi o nada. Añadir una plataforma es
 * escribir una clase y un {@code case} en la configuración.
 *
 * <p>Las plataformas se dividen en dos formas de entregar pedidos y la interfaz
 * admite las dos: Rappi se consulta cada cierto tiempo ({@link #fetchNewOrders})
 * y DiDi empuja a un webhook ({@link #parseWebhook}). Cada implementación deja
 * sin usar la que no le toca.
 */
public interface MarketplaceProvider {

    MarketplacePlatform platform();

    /**
     * ¿Está configurada y utilizable? Falso si faltan credenciales. Arrancar
     * igual y avisar es mejor que no arrancar: el resto del ERP funciona sin
     * esta integración, y caerse al inicio dejaría el negocio entero parado por
     * una variable mal escrita.
     */
    boolean isEnabled();

    /**
     * Pedidos nuevos esperando respuesta. Vacío en plataformas que empujan.
     *
     * <p>Devuelve el pedido traducido junto al trozo de cuerpo del que salió.
     * Guardar la traducción en vez del original dejaría sin nada que contrastar
     * el día que la plataforma reclame, que es justo para lo que se guarda.
     */
    default List<Fetched> fetchNewOrders() {
        return List.of();
    }

    /** Un pedido recién traído, con el cuerpo tal como vino. */
    record Fetched(IncomingOrder order, String rawPayload) {}

    /**
     * Traduce lo que llegó al webhook. Devuelve vacío si el cuerpo no es un
     * pedido que nos incumba (confirmaciones, latidos).
     *
     * @throws SecurityException si la firma o el token no cuadran
     */
    default java.util.Optional<IncomingOrder> parseWebhook(String body, java.util.Map<String, String> headers) {
        return java.util.Optional.empty();
    }

    /**
     * Relee un cuerpo ya guardado, sin comprobar firmas.
     *
     * <p>Es lo que permite reintentar un pedido que falló: se vuelve a traducir
     * el mismo cuerpo original en vez de pedírselo otra vez a la plataforma,
     * que puede que ya no lo tenga.
     */
    java.util.Optional<IncomingOrder> parseStored(String rawPayload);

    /** @param prepMinutes minutos que tardaremos en tenerlo listo */
    void acceptOrder(String externalId, int prepMinutes);

    void rejectOrder(String externalId, String reason);

    /** Empacado y esperando al domiciliario. */
    void markReady(String externalId);
}
