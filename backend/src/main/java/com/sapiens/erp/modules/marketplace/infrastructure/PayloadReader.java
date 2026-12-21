package com.sapiens.erp.modules.marketplace.infrastructure;

import com.fasterxml.jackson.databind.JsonNode;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.format.DateTimeParseException;

/**
 * Lectura tolerante del JSON de una plataforma.
 *
 * <p>Rappi y DiDi cambian nombres de campo entre versiones de su portal y
 * entre países sin avisar. Reventar porque un pedido real traía
 * {@code total_value} donde se esperaba {@code total} significaría perder un
 * pedido que el cliente ya pagó, así que aquí se buscan varios nombres y lo
 * que falte queda nulo: el pedido entra marcado como fallido, con su cuerpo
 * original guardado, y se arregla mirándolo.
 *
 * <p>Esto NO es adivinar datos: si el campo no está, no se inventa un valor.
 * Solo se acepta que el mismo dato pueda llamarse de varias formas.
 */
final class PayloadReader {

    private PayloadReader() {}

    static String text(JsonNode node, String... names) {
        JsonNode found = first(node, names);
        if (found == null || found.isNull()) return null;
        String v = found.asText(null);
        return v == null || v.isBlank() ? null : v.trim();
    }

    static BigDecimal number(JsonNode node, String... names) {
        JsonNode found = first(node, names);
        if (found == null || found.isNull()) return null;
        if (found.isNumber()) return found.decimalValue();
        try {
            String raw = found.asText("").trim().replace(",", ".");
            return raw.isEmpty() ? null : new BigDecimal(raw);
        } catch (NumberFormatException noEsUnNumero) {
            return null;
        }
    }

    static boolean bool(JsonNode node, boolean fallback, String... names) {
        JsonNode found = first(node, names);
        if (found == null || found.isNull()) return fallback;
        if (found.isBoolean()) return found.asBoolean();
        String v = found.asText("").trim().toLowerCase();
        if (v.isEmpty()) return fallback;
        return "true".equals(v) || "1".equals(v) || "yes".equals(v) || "si".equals(v);
    }

    /**
     * Fecha ISO-8601. Si viene en otro formato se devuelve null en vez de
     * fallar: la hora en que la plataforma dice que se hizo el pedido es
     * informativa, y perderla no justifica perder el pedido.
     */
    static Instant instant(JsonNode node, String... names) {
        String raw = text(node, names);
        if (raw == null) return null;
        try {
            return Instant.parse(raw);
        } catch (DateTimeParseException noEsIso) {
            try {
                return java.time.OffsetDateTime.parse(raw).toInstant();
            } catch (DateTimeParseException tampoco) {
                return null;
            }
        }
    }

    /**
     * Un dato que puede llegar anidado, plano, o como una sola cadena.
     *
     * <p>El destinatario viene unas veces como objeto ({@code "customer": {"name": …}})
     * y otras plano ({@code "customer_name": …}); la dirección, unas veces como objeto
     * con su detalle y otras como una cadena suelta. Mirar las tres formas no cuesta
     * nada; leer mal la dirección manda el pescado a otra parte.
     *
     * @param containers nombres del objeto que puede envolver el dato
     * @param inner      nombres del dato dentro de ese objeto
     * @param flat       nombres del dato colgando directo del pedido
     */
    static String nestedOrFlat(JsonNode parent, String[] containers, String[] inner, String[] flat) {
        JsonNode container = first(parent, containers);
        if (container != null) {
            if (container.isTextual()) {
                String v = container.asText(null);
                if (v != null && !v.isBlank()) return v.trim();
            } else if (container.isObject()) {
                String v = text(container, inner);
                if (v != null) return v;
            }
        }
        return text(parent, flat);
    }

    /** Primer nodo presente de la lista, buscando también dentro de objetos anidados. */
    static JsonNode first(JsonNode node, String... names) {
        if (node == null) return null;
        for (String name : names) {
            JsonNode found = name.contains(".") ? path(node, name) : node.get(name);
            if (found != null && !found.isNull()) return found;
        }
        return null;
    }

    private static JsonNode path(JsonNode node, String dotted) {
        JsonNode current = node;
        for (String part : dotted.split("\\.")) {
            if (current == null) return null;
            current = current.get(part);
        }
        return current;
    }
}
