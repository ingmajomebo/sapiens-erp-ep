package com.sapiens.erp.modules.marketplace.infrastructure;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.sapiens.erp.modules.marketplace.domain.IncomingOrder;
import com.sapiens.erp.modules.marketplace.domain.MarketplacePlatform;
import com.sapiens.erp.modules.marketplace.domain.MarketplaceProvider;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.MediaType;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/**
 * Rappi, vertical de tiendas y mercados.
 *
 * <p>Rappi NO empuja los pedidos: hay que preguntarlos. El ciclo que describe
 * su portal de desarrolladores es preguntar por los pedidos nuevos, tomarlos
 * diciendo cuántos minutos tardaremos, y avisar cuando estén empacados. Si
 * nadie responde dentro de su plazo, Rappi lo cancela solo; por eso la consulta
 * corre sola y no depende de que alguien tenga la pantalla abierta.
 *
 * <p><b>Las rutas y los nombres de campo están aislados aquí a propósito.</b>
 * Rappi publica un dominio distinto por país y cambia nombres entre versiones
 * del portal, así que todo lo que depende del cable vive en esta clase y en
 * {@link PayloadReader}. Antes de apuntar a producción hay que contrastar estas
 * rutas con la documentación de la cuenta de aliado, que es la que manda.
 */
@Slf4j
public class RappiProvider implements MarketplaceProvider {

    /* Rutas del portal de integraciones. Ver la nota de la clase. */
    private static final String PATH_NEW_ORDERS = "/api/orders-integrations-public-api/orders/new";
    private static final String PATH_TAKE = "/api/orders-integrations-public-api/orders/%s/take";
    private static final String PATH_REJECT = "/api/orders-integrations-public-api/orders/%s/reject";
    private static final String PATH_READY = "/api/orders-integrations-public-api/orders/%s/ready-for-pickup";
    private static final String DEFAULT_AUTH_URL = "https://auth.rappi.com/oauth/token";

    private final RestClient client;
    private final RestClient authClient;
    private final MarketplaceProperties.Rappi config;
    private final ObjectMapper json;

    /** Token y su vencimiento. Se renueva solo; no se guarda en disco. */
    private String token;
    private Instant tokenExpiresAt = Instant.EPOCH;

    public RappiProvider(RestClient.Builder builder, MarketplaceProperties.Rappi config, ObjectMapper json) {
        this.config = config;
        this.json = json;
        this.client = builder.clone()
                .baseUrl(config.getBaseUrl())
                .defaultHeader("Accept", MediaType.APPLICATION_JSON_VALUE)
                .build();
        this.authClient = builder.clone()
                .baseUrl(config.getAuthUrl() == null || config.getAuthUrl().isBlank()
                        ? DEFAULT_AUTH_URL : config.getAuthUrl())
                .build();
    }

    @Override
    public MarketplacePlatform platform() {
        return MarketplacePlatform.RAPPI;
    }

    @Override
    public boolean isEnabled() {
        return config.isUsable();
    }

    @Override
    public List<Fetched> fetchNewOrders() {
        if (!isEnabled()) return List.of();
        try {
            String body = client.get()
                    .uri(PATH_NEW_ORDERS)
                    .header("Authorization", "Bearer " + accessToken())
                    .retrieve()
                    .body(String.class);
            return parseOrderList(body);
        } catch (RestClientException e) {
            // Un fallo de red no es un pedido perdido: Rappi los sigue
            // teniendo y la próxima consulta los traerá. Se avisa y se sigue.
            log.warn("No se pudieron consultar los pedidos nuevos de Rappi: {}", e.getMessage());
            return List.of();
        }
    }

    @Override
    public java.util.Optional<IncomingOrder> parseStored(String rawPayload) {
        try {
            return java.util.Optional.ofNullable(toIncoming(json.readTree(rawPayload)));
        } catch (Exception e) {
            return java.util.Optional.empty();
        }
    }

    @Override
    public void acceptOrder(String externalId, int prepMinutes) {
        post(String.format(PATH_TAKE, externalId),
                Map.of("cooking_time", Math.max(1, prepMinutes)),
                "aceptar");
    }

    @Override
    public void rejectOrder(String externalId, String reason) {
        post(String.format(PATH_REJECT, externalId),
                Map.of("reason", reason == null || reason.isBlank() ? "No disponible" : reason),
                "rechazar");
    }

    @Override
    public void markReady(String externalId) {
        post(String.format(PATH_READY, externalId), Map.of(), "marcar listo");
    }

    private void post(String path, Object body, String accion) {
        client.post()
                .uri(path)
                .header("Authorization", "Bearer " + accessToken())
                .contentType(MediaType.APPLICATION_JSON)
                .body(body)
                .retrieve()
                .toBodilessEntity();
        log.info("Rappi: {} completado en {}", accion, path);
    }

    /** OAuth2 client_credentials, con el token cacheado hasta un minuto antes de vencer. */
    private synchronized String accessToken() {
        if (token != null && Instant.now().isBefore(tokenExpiresAt)) return token;
        String body = authClient.post()
                .contentType(MediaType.APPLICATION_JSON)
                .body(Map.of(
                        "client_id", config.getClientId(),
                        "client_secret", config.getClientSecret(),
                        "grant_type", "client_credentials",
                        "audience", "https://int-public-api-v2.rappi.com"))
                .retrieve()
                .body(String.class);
        try {
            JsonNode node = json.readTree(body == null ? "{}" : body);
            token = PayloadReader.text(node, "access_token", "accessToken", "token");
            BigDecimal expires = PayloadReader.number(node, "expires_in", "expiresIn");
            long seconds = expires != null ? expires.longValue() : 3600L;
            tokenExpiresAt = Instant.now().plusSeconds(Math.max(60, seconds) - 60);
        } catch (Exception e) {
            throw new IllegalStateException("Rappi devolvió un token que no se pudo leer", e);
        }
        if (token == null) throw new IllegalStateException("Rappi no devolvió token de acceso");
        return token;
    }

    /* ── Traducción del cuerpo de Rappi al lenguaje común ────────────────── */

    List<Fetched> parseOrderList(String body) {
        if (body == null || body.isBlank()) return List.of();
        try {
            JsonNode root = json.readTree(body);
            JsonNode array = root.isArray() ? root : PayloadReader.first(root, "orders", "data", "content");
            if (array == null || !array.isArray()) return List.of();
            List<Fetched> out = new ArrayList<>();
            for (JsonNode node : array) {
                IncomingOrder order = toIncoming(node);
                if (order != null) out.add(new Fetched(order, node.toString()));
            }
            return out;
        } catch (Exception e) {
            log.error("Rappi mandó un cuerpo que no se pudo leer: {}", e.getMessage());
            return List.of();
        }
    }

    IncomingOrder toIncoming(JsonNode node) {
        String externalId = PayloadReader.text(node, "id", "order_id", "orderId");
        if (externalId == null) return null;

        JsonNode itemsNode = PayloadReader.first(node, "items", "order_items", "products", "detail");
        List<IncomingOrder.IncomingLine> lines = new ArrayList<>();
        if (itemsNode != null && itemsNode.isArray()) {
            for (JsonNode item : itemsNode) {
                String sku = PayloadReader.text(item, "sku", "ean", "external_id", "id", "product_id");
                BigDecimal qty = PayloadReader.number(item, "quantity", "units", "qty");
                if (sku == null || qty == null) continue;
                lines.add(new IncomingOrder.IncomingLine(
                        sku,
                        PayloadReader.text(item, "name", "description", "product_name"),
                        qty,
                        PayloadReader.number(item, "unit_price", "price", "unitPrice"),
                        PayloadReader.text(item, "comments", "notes")));
            }
        }

        return new IncomingOrder(
                MarketplacePlatform.RAPPI,
                externalId,
                PayloadReader.text(node, "order_code", "code", "short_id", "friendly_id"),
                PayloadReader.text(node, "store_id", "storeId", "store.id"),
                PayloadReader.instant(node, "created_at", "createdAt", "order_date"),
                // En Rappi el domicilio lo hace su propio repartidor salvo que
                // el pedido venga marcado como recoger en tienda.
                !PayloadReader.bool(node, false, "is_pickup", "pickup", "takeaway"),
                PayloadReader.nestedOrFlat(node,
                        new String[]{"client", "customer", "user"},
                        new String[]{"name", "first_name", "full_name"},
                        new String[]{"client_name", "customer_name", "user_name"}),
                PayloadReader.nestedOrFlat(node,
                        new String[]{"client", "customer", "user"},
                        new String[]{"phone", "phone_number", "cellphone"},
                        new String[]{"client_phone", "customer_phone", "phone"}),
                PayloadReader.nestedOrFlat(node,
                        new String[]{"address", "delivery_address", "shipping_address"},
                        new String[]{"address", "street", "description", "full_address"},
                        new String[]{"address_detail", "delivery_address"}),
                PayloadReader.text(node, "comments", "notes", "observations"),
                PayloadReader.number(node, "total_value", "total", "amount", "order_value"),
                lines);
    }
}
