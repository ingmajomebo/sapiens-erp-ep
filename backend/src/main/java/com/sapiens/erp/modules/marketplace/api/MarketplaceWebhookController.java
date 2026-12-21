package com.sapiens.erp.modules.marketplace.api;

import com.sapiens.erp.modules.marketplace.application.MarketplaceOrderService;
import com.sapiens.erp.modules.marketplace.domain.IncomingOrder;
import com.sapiens.erp.modules.marketplace.domain.MarketplacePlatform;
import com.sapiens.erp.modules.marketplace.domain.MarketplaceProvider;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;
import java.util.Optional;

/**
 * Entrada de los pedidos que la plataforma empuja (DiDi).
 *
 * <p>Vive bajo {@code /api/v1/public/} porque quien llama es la plataforma y no
 * tiene sesión del ERP. Por eso <b>la verificación de firma no es opcional</b>:
 * sin ella, cualquiera que adivine la URL podría meter pedidos falsos que
 * descargarían pescado real de la nevera. La hace cada proveedor con su
 * secreto compartido, y un cuerpo sin firma válida se rechaza con 401.
 *
 * <p>Siempre se contesta 200 a lo que sí está firmado, incluso cuando el pedido
 * no se pudo convertir: la plataforma reintenta ante cualquier otra respuesta,
 * y reintentar no va a crear la equivalencia que falta. El pedido queda
 * guardado y visible en la pantalla.
 */
@RestController
@RequestMapping("/api/v1/public/marketplace")
@RequiredArgsConstructor
@Slf4j
public class MarketplaceWebhookController {

    private final Map<MarketplacePlatform, MarketplaceProvider> providers;
    private final MarketplaceOrderService orderService;

    @PostMapping("/{platform}/orders")
    public ResponseEntity<Map<String, String>> receive(@PathVariable String platform,
                                                       @RequestBody String body,
                                                       @RequestHeader Map<String, String> headers) {
        MarketplacePlatform plataforma;
        try {
            plataforma = MarketplacePlatform.valueOf(platform.trim().toUpperCase());
        } catch (IllegalArgumentException noExiste) {
            return ResponseEntity.notFound().build();
        }

        MarketplaceProvider provider = providers.get(plataforma);
        if (provider == null) {
            log.warn("Llegó un webhook de {} pero la plataforma no está configurada.", plataforma);
            return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE)
                    .body(Map.of("error", "plataforma no configurada"));
        }

        Optional<IncomingOrder> parsed;
        try {
            parsed = provider.parseWebhook(body, headers);
        } catch (SecurityException firmaMala) {
            log.warn("Webhook de {} rechazado: {}", plataforma, firmaMala.getMessage());
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(Map.of("error", "firma inválida"));
        }

        if (parsed.isEmpty()) {
            // Aviso que no es un pedido nuevo. Se acepta y se ignora.
            return ResponseEntity.ok(Map.of("status", "ignored"));
        }

        try {
            orderService.ingest(parsed.get(), body);
        } catch (Exception e) {
            // Ya está guardado o ya falló de forma visible. Contestar error
            // haría que la plataforma reintentara en vano.
            log.error("Pedido {} de {} entró con problemas: {}",
                    parsed.get().externalId(), plataforma, e.getMessage());
        }
        return ResponseEntity.ok(Map.of("status", "received"));
    }

    /** La plataforma avisa que el cliente canceló. */
    @PostMapping("/{platform}/orders/{externalId}/cancel")
    public ResponseEntity<Map<String, String>> cancel(@PathVariable String platform,
                                                      @PathVariable String externalId,
                                                      @RequestBody(required = false) String body,
                                                      @RequestHeader Map<String, String> headers) {
        MarketplacePlatform plataforma;
        try {
            plataforma = MarketplacePlatform.valueOf(platform.trim().toUpperCase());
        } catch (IllegalArgumentException noExiste) {
            return ResponseEntity.notFound().build();
        }
        MarketplaceProvider provider = providers.get(plataforma);
        if (provider == null) {
            return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE)
                    .body(Map.of("error", "plataforma no configurada"));
        }
        try {
            provider.parseWebhook(body == null ? "" : body, headers);
        } catch (SecurityException firmaMala) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(Map.of("error", "firma inválida"));
        }
        orderService.cancelFromPlatform(plataforma, externalId, "Cancelado por el cliente");
        return ResponseEntity.ok(Map.of("status", "cancelled"));
    }
}
