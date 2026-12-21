package com.sapiens.erp.modules.marketplace.api;

import com.sapiens.erp.modules.marketplace.api.dto.MarketplaceDtos.*;
import com.sapiens.erp.modules.marketplace.application.MarketplaceMappingService;
import com.sapiens.erp.modules.marketplace.application.MarketplaceOrderService;
import com.sapiens.erp.modules.marketplace.domain.*;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Pantalla de pedidos de Rappi y DiDi.
 *
 * <p>Sin lógica: todo delega en los servicios de aplicación.
 */
@RestController
@RequestMapping("/api/v1/marketplace")
@RequiredArgsConstructor
public class MarketplaceController {

    private final MarketplaceOrderService orderService;
    private final MarketplaceMappingService mappingService;
    private final Map<MarketplacePlatform, MarketplaceProvider> providers;

    @GetMapping("/status")
    @PreAuthorize("hasAuthority('MARKETPLACE_VIEW')")
    public StatusResponse status() {
        return new StatusResponse(
                providers.containsKey(MarketplacePlatform.RAPPI),
                providers.containsKey(MarketplacePlatform.DIDI),
                orderService.countAwaitingAnswer());
    }

    @GetMapping("/orders")
    @PreAuthorize("hasAuthority('MARKETPLACE_VIEW')")
    public List<OrderResponse> list(@RequestParam(required = false) MarketplacePlatform platform,
                                    @RequestParam(required = false) MarketplaceOrderStatus status) {
        return orderService.listView(platform, status);
    }

    @GetMapping("/orders/{id}")
    @PreAuthorize("hasAuthority('MARKETPLACE_VIEW')")
    public OrderResponse detail(@PathVariable UUID id) {
        return orderService.view(id);
    }

    /** El cuerpo tal como lo mandó la plataforma, para contrastar un reclamo. */
    @GetMapping("/orders/{id}/payload")
    @PreAuthorize("hasAuthority('MARKETPLACE_VIEW')")
    public ResponseEntity<String> payload(@PathVariable UUID id) {
        return ResponseEntity.ok()
                .header("Content-Type", "application/json")
                .body(orderService.find(id).getRawPayload());
    }

    @PostMapping("/orders/{id}/accept")
    @PreAuthorize("hasAuthority('MARKETPLACE_ORDER_RESPOND')")
    public OrderResponse accept(@PathVariable UUID id, @RequestBody(required = false) AcceptRequest req) {
        orderService.accept(id, req != null ? req.prepMinutes() : null);
        return orderService.view(id);
    }

    @PostMapping("/orders/{id}/reject")
    @PreAuthorize("hasAuthority('MARKETPLACE_ORDER_RESPOND')")
    public OrderResponse reject(@PathVariable UUID id, @Valid @RequestBody RejectRequest req) {
        orderService.reject(id, req.reason());
        return orderService.view(id);
    }

    @PostMapping("/orders/{id}/ready")
    @PreAuthorize("hasAuthority('MARKETPLACE_ORDER_RESPOND')")
    public OrderResponse ready(@PathVariable UUID id) {
        orderService.markReady(id);
        return orderService.view(id);
    }

    /**
     * Reintenta un pedido fallido releyendo el cuerpo que se guardó.
     *
     * <p>Se relee el original y no se le vuelve a pedir a la plataforma: puede
     * que ya no lo tenga, y el cuerpo guardado es la verdad de lo que llegó.
     */
    @PostMapping("/orders/{id}/retry")
    @PreAuthorize("hasAuthority('MARKETPLACE_ORDER_RESPOND')")
    public OrderResponse retry(@PathVariable UUID id) {
        MarketplaceOrder order = orderService.find(id);
        MarketplaceProvider provider = providers.get(order.getPlatform());
        if (provider == null) {
            throw new IllegalStateException(order.getPlatform().nombre() + " no está configurada");
        }
        IncomingOrder in = provider.parseStored(order.getRawPayload())
                .orElseThrow(() -> new IllegalArgumentException(
                        "El cuerpo guardado ya no se puede releer; revísalo en «ver original»"));
        orderService.retry(id, in);
        return orderService.view(id);
    }

    // ── Equivalencias de producto ─────────────────────────────────────────────

    @GetMapping("/mappings")
    @PreAuthorize("hasAuthority('MARKETPLACE_VIEW')")
    public List<MappingResponse> mappings() {
        return mappingService.listView();
    }

    @PostMapping("/mappings")
    @PreAuthorize("hasAuthority('MARKETPLACE_MAPPING_MANAGE')")
    public MappingResponse saveMapping(@Valid @RequestBody MappingRequest req) {
        return mappingService.save(req.platform(), req.externalSku(), req.productId());
    }

    @DeleteMapping("/mappings/{id}")
    @PreAuthorize("hasAuthority('MARKETPLACE_MAPPING_MANAGE')")
    public ResponseEntity<Void> deleteMapping(@PathVariable UUID id) {
        mappingService.delete(id);
        return ResponseEntity.noContent().build();
    }
}
