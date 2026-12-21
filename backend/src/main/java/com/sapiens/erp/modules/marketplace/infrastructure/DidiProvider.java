package com.sapiens.erp.modules.marketplace.infrastructure;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.sapiens.erp.modules.marketplace.domain.IncomingOrder;
import com.sapiens.erp.modules.marketplace.domain.MarketplacePlatform;
import com.sapiens.erp.modules.marketplace.domain.MarketplaceProvider;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.MediaType;
import org.springframework.web.client.RestClient;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.Optional;

/**
 * DiDi Food, vertical de tiendas y mercados.
 *
 * <p>Al revés que Rappi, DiDi empuja: manda el pedido a un webhook nuestro en
 * cuanto el cliente paga. Por eso aquí no hay consulta periódica y sí hay
 * verificación de firma: ese endpoint está abierto a internet y sin comprobar
 * quién llama, cualquiera que adivine la URL podría meter pedidos falsos que
 * descargarían inventario real.
 *
 * <p><b>Las rutas y los nombres de campo están aislados aquí a propósito.</b>
 * Antes de apuntar a producción hay que contrastarlos con la documentación de
 * la cuenta de aliado, que es la que manda.
 */
@Slf4j
public class DidiProvider implements MarketplaceProvider {

    private static final String PATH_CONFIRM = "/open/v1/order/confirm";
    private static final String PATH_REJECT = "/open/v1/order/cancel";
    private static final String PATH_READY = "/open/v1/order/ready";

    /** Encabezados con los que DiDi firma el webhook, según su portal. */
    private static final String[] SIGNATURE_HEADERS =
            {"x-didi-signature", "x-signature", "didi-signature"};

    private final RestClient client;
    private final MarketplaceProperties.Didi config;
    private final ObjectMapper json;

    public DidiProvider(RestClient.Builder builder, MarketplaceProperties.Didi config, ObjectMapper json) {
        this.config = config;
        this.json = json;
        this.client = builder.clone()
                .baseUrl(config.getBaseUrl())
                .defaultHeader("Accept", MediaType.APPLICATION_JSON_VALUE)
                .build();
    }

    @Override
    public MarketplacePlatform platform() {
        return MarketplacePlatform.DIDI;
    }

    @Override
    public boolean isEnabled() {
        return config.isUsable();
    }

    @Override
    public Optional<IncomingOrder> parseWebhook(String body, Map<String, String> headers) {
        if (!isEnabled()) {
            throw new SecurityException("La integración con DiDi está apagada");
        }
        verifySignature(body, headers);
        try {
            JsonNode root = json.readTree(body);
            JsonNode order = PayloadReader.first(root, "data", "order", "payload");
            if (order == null) order = root;

            // DiDi usa el mismo webhook para avisos que no son pedidos nuevos
            // (confirmaciones, latidos). Ignorarlos en silencio es correcto;
            // tratarlos como pedidos crearía ventas fantasma.
            String externalId = PayloadReader.text(order, "order_id", "orderId", "id");
            if (externalId == null) {
                log.debug("DiDi: aviso sin identificador de pedido, se ignora.");
                return Optional.empty();
            }
            return Optional.of(toIncoming(order, externalId));
        } catch (SecurityException e) {
            throw e;
        } catch (Exception e) {
            log.error("DiDi mandó un cuerpo que no se pudo leer: {}", e.getMessage());
            return Optional.empty();
        }
    }

    /**
     * HMAC-SHA256 del cuerpo con el secreto compartido.
     *
     * <p>La comparación es de tiempo constante: comparar con {@code equals}
     * deja escapar por cuánto tardó en fallar, y con eso se puede adivinar la
     * firma byte a byte.
     */
    void verifySignature(String body, Map<String, String> headers) {
        String recibida = null;
        for (String name : SIGNATURE_HEADERS) {
            for (Map.Entry<String, String> h : headers.entrySet()) {
                if (h.getKey() != null && h.getKey().equalsIgnoreCase(name) && h.getValue() != null) {
                    recibida = h.getValue().trim();
                    break;
                }
            }
            if (recibida != null) break;
        }
        if (recibida == null) {
            throw new SecurityException("El webhook de DiDi llegó sin firma");
        }
        String esperada = hmacSha256(body == null ? "" : body, config.getWebhookSecret());
        if (!constantTimeEquals(esperada, recibida.replaceFirst("(?i)^sha256=", ""))) {
            throw new SecurityException("La firma del webhook de DiDi no corresponde");
        }
    }

    static String hmacSha256(String body, String secret) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            return HexFormat.of().formatHex(mac.doFinal(body.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception e) {
            throw new IllegalStateException("No se pudo calcular la firma del webhook", e);
        }
    }

    static boolean constantTimeEquals(String a, String b) {
        if (a == null || b == null) return false;
        byte[] x = a.getBytes(StandardCharsets.UTF_8);
        byte[] y = b.getBytes(StandardCharsets.UTF_8);
        int diff = x.length ^ y.length;
        for (int i = 0; i < x.length && i < y.length; i++) diff |= x[i] ^ y[i];
        return diff == 0;
    }

    @Override
    public Optional<IncomingOrder> parseStored(String rawPayload) {
        try {
            JsonNode root = json.readTree(rawPayload);
            JsonNode order = PayloadReader.first(root, "data", "order", "payload");
            if (order == null) order = root;
            String externalId = PayloadReader.text(order, "order_id", "orderId", "id");
            return externalId == null ? Optional.empty() : Optional.of(toIncoming(order, externalId));
        } catch (Exception e) {
            return Optional.empty();
        }
    }

    @Override
    public void acceptOrder(String externalId, int prepMinutes) {
        post(PATH_CONFIRM, Map.of(
                "order_id", externalId,
                "store_id", config.getStoreId(),
                "prepare_minutes", Math.max(1, prepMinutes)), "aceptar");
    }

    @Override
    public void rejectOrder(String externalId, String reason) {
        post(PATH_REJECT, Map.of(
                "order_id", externalId,
                "store_id", config.getStoreId(),
                "reason", reason == null || reason.isBlank() ? "No disponible" : reason), "rechazar");
    }

    @Override
    public void markReady(String externalId) {
        post(PATH_READY, Map.of(
                "order_id", externalId,
                "store_id", config.getStoreId()), "marcar listo");
    }

    private void post(String path, Object body, String accion) {
        client.post()
                .uri(path)
                .header("Authorization", "Bearer " + config.getAppSecret())
                .header("X-App-Id", config.getAppId())
                .contentType(MediaType.APPLICATION_JSON)
                .body(body)
                .retrieve()
                .toBodilessEntity();
        log.info("DiDi: {} completado en {}", accion, path);
    }

    IncomingOrder toIncoming(JsonNode order, String externalId) {
        JsonNode itemsNode = PayloadReader.first(order, "items", "order_items", "products", "goods");
        List<IncomingOrder.IncomingLine> lines = new ArrayList<>();
        if (itemsNode != null && itemsNode.isArray()) {
            for (JsonNode item : itemsNode) {
                String sku = PayloadReader.text(item, "sku", "item_id", "product_id", "外部编码", "external_id");
                BigDecimal qty = PayloadReader.number(item, "quantity", "count", "num");
                if (sku == null || qty == null) continue;
                lines.add(new IncomingOrder.IncomingLine(
                        sku,
                        PayloadReader.text(item, "name", "item_name", "product_name"),
                        qty,
                        PayloadReader.number(item, "price", "unit_price", "item_price"),
                        PayloadReader.text(item, "remark", "note", "comments")));
            }
        }


        return new IncomingOrder(
                MarketplacePlatform.DIDI,
                externalId,
                PayloadReader.text(order, "daily_serial", "serial_number", "order_code", "short_id"),
                PayloadReader.text(order, "store_id", "shop_id", "storeId"),
                PayloadReader.instant(order, "create_time", "created_at", "order_time"),
                !PayloadReader.bool(order, false, "is_pickup", "self_pickup", "takeaway"),
                PayloadReader.nestedOrFlat(order,
                        new String[]{"customer", "user", "receiver"},
                        new String[]{"name", "receiver_name", "user_name"},
                        new String[]{"customer_name", "receiver_name", "user_name", "buyer_name"}),
                PayloadReader.nestedOrFlat(order,
                        new String[]{"customer", "user", "receiver"},
                        new String[]{"phone", "mobile", "receiver_phone"},
                        new String[]{"customer_phone", "receiver_phone", "phone", "mobile"}),
                PayloadReader.nestedOrFlat(order,
                        new String[]{"address", "delivery_address", "receiver_address"},
                        new String[]{"detail", "address", "full_address", "street"},
                        new String[]{"address_detail", "delivery_address", "receiver_address"}),
                PayloadReader.text(order, "remark", "note", "comments"),
                PayloadReader.number(order, "total_amount", "total", "pay_amount", "order_amount"),
                lines);
    }
}
