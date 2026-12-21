package com.sapiens.erp.modules.marketplace.application;

import com.sapiens.erp.modules.catalog.domain.Product;
import com.sapiens.erp.modules.inventory.api.dto.AdjustmentRequest;
import com.sapiens.erp.modules.inventory.api.dto.ExitRequest;
import com.sapiens.erp.modules.inventory.application.InventoryService;
import com.sapiens.erp.modules.inventory.domain.MovementSourceType;
import com.sapiens.erp.modules.inventory.domain.MovementType;
import com.sapiens.erp.modules.marketplace.api.dto.MarketplaceDtos;
import com.sapiens.erp.modules.marketplace.domain.*;
import com.sapiens.erp.modules.marketplace.domain.exception.MarketplaceOrderNotFoundException;
import com.sapiens.erp.modules.marketplace.domain.exception.MarketplaceUnreachableException;
import com.sapiens.erp.modules.marketplace.domain.exception.UnmappedProductException;
import com.sapiens.erp.modules.marketplace.infrastructure.MarketplaceProperties;
import com.sapiens.erp.modules.sales.api.dto.SalesOrderDtos.ChannelCreateRequest;
import com.sapiens.erp.modules.sales.api.dto.SalesOrderDtos.ChannelLineRequest;
import com.sapiens.erp.modules.sales.api.dto.SalesOrderDtos.OrderResponse;
import com.sapiens.erp.modules.sales.application.SalesOrderService;
import com.sapiens.erp.modules.sales.domain.*;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.client.RestClientException;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

/**
 * Pedidos que llegan de Rappi y DiDi.
 *
 * <p>Dos reglas gobiernan todo lo de aquí:
 *
 * <p><b>Nada se pierde.</b> Un pedido que llega se guarda aunque no se pueda
 * convertir —un producto sin equivalencia, el stock en cero—, con su cuerpo
 * original y el motivo. El cliente ya pagó; dejarlo caer en un log sería
 * perder una venta y un reclamo.
 *
 * <p><b>Nada se repite.</b> Las plataformas reintentan cuando no reciben
 * respuesta a tiempo, así que el mismo pedido puede llegar varias veces. La
 * clave única (plataforma, identificador) lo convierte en una sola venta.
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class MarketplaceOrderService {

    private final MarketplaceOrderRepository orderRepository;
    private final ProductChannelMappingRepository mappingRepository;
    private final SalesOrderRepository salesOrderRepository;
    private final SalesOrderService salesOrderService;
    private final InventoryService inventoryService;
    private final MarketplaceProperties properties;
    private final Map<MarketplacePlatform, MarketplaceProvider> providers;

    /* ── Entrada ──────────────────────────────────────────────────────────── */

    /**
     * Recibe un pedido de una plataforma. Idempotente: si ya existe se devuelve
     * el que había, sin crear una segunda venta.
     */
    @Transactional
    public MarketplaceOrder ingest(IncomingOrder in, String rawPayload) {
        Optional<MarketplaceOrder> existing =
                orderRepository.findByPlatformAndExternalId(in.platform(), in.externalId());
        if (existing.isPresent()) {
            log.info("{} {} ya estaba registrado; no se vuelve a crear.", in.platform(), in.externalId());
            return existing.get();
        }

        MarketplaceOrder order = MarketplaceOrder.received(in, rawPayload);
        try {
            OrderResponse venta = salesOrderService.createForChannel(toChannelRequest(in));
            order.setSalesOrderId(venta.id());
            log.info("{} {} entró como pedido {}", in.platform(), in.externalId(), venta.orderNumber());
        } catch (UnmappedProductException | IllegalArgumentException e) {
            // No se tira: queda guardado con el motivo para arreglarlo y
            // reintentarlo. La plataforma sigue esperando respuesta.
            order.markFailed(e.getMessage());
            log.warn("{} {} no se pudo convertir en pedido: {}",
                    in.platform(), in.externalId(), e.getMessage());
        }
        return orderRepository.save(order);
    }

    /** Vuelve a intentar un pedido fallido, después de crear la equivalencia que faltaba. */
    @Transactional
    public MarketplaceOrder retry(UUID id, IncomingOrder in) {
        MarketplaceOrder order = find(id);
        if (order.getStatus() != MarketplaceOrderStatus.FAILED) {
            throw new IllegalArgumentException("Solo se reintenta un pedido fallido");
        }
        OrderResponse venta = salesOrderService.createForChannel(toChannelRequest(in));
        order.setSalesOrderId(venta.id());
        order.setStatus(MarketplaceOrderStatus.RECEIVED);
        order.setFailureReason(null);
        return orderRepository.save(order);
    }

    /* ── Respuesta a la plataforma ────────────────────────────────────────── */

    /**
     * Acepta el pedido: descarga inventario y se lo dice a la plataforma.
     *
     * <p>El orden importa. Primero el inventario, porque si no alcanza el
     * pescado hay que enterarse ANTES de prometerle al cliente que va en
     * camino. {@code InsufficientStockException} aborta la transacción entera y
     * el pedido queda intacto para rechazarlo.
     */
    @Transactional
    public MarketplaceOrder accept(UUID id, Integer prepMinutes) {
        MarketplaceOrder order = find(id);
        if (!order.awaitingAnswer()) {
            throw new IllegalArgumentException("Este pedido ya fue respondido: " + order.getStatus());
        }
        SalesOrder venta = requireSalesOrder(order);

        dischargeStock(venta, order);

        int minutos = prepMinutes != null && prepMinutes > 0
                ? prepMinutes : properties.getDefaultPrepMinutes();
        responder(order, "aceptar", p -> p.acceptOrder(order.getExternalId(), minutos));

        order.markAccepted();
        if (venta.getStatus() == SalesOrderStatus.PENDING) {
            venta.transitionTo(SalesOrderStatus.PREPARING);
            salesOrderRepository.save(venta);
        }
        return orderRepository.save(order);
    }

    @Transactional
    public MarketplaceOrder reject(UUID id, String reason) {
        if (reason == null || reason.isBlank()) {
            throw new IllegalArgumentException("Rechazar un pedido exige decir por qué");
        }
        MarketplaceOrder order = find(id);
        if (!order.awaitingAnswer()) {
            throw new IllegalArgumentException("Este pedido ya fue respondido: " + order.getStatus());
        }
        responder(order, "rechazar", p -> p.rejectOrder(order.getExternalId(), reason.trim()));

        order.markRejected(reason.trim());
        SalesOrder venta = salesOrderOrNull(order);
        if (venta != null && venta.getStatus() != SalesOrderStatus.CANCELLED) {
            venta.cancel("Rechazado en " + order.getPlatform().nombre() + ": " + reason.trim());
            salesOrderRepository.save(venta);
        }
        return orderRepository.save(order);
    }

    /** Empacado y esperando al domiciliario. */
    @Transactional
    public MarketplaceOrder markReady(UUID id) {
        MarketplaceOrder order = find(id);
        if (order.getStatus() != MarketplaceOrderStatus.ACCEPTED) {
            throw new IllegalArgumentException("Solo se marca listo un pedido aceptado");
        }
        responder(order, "marcar listo", p -> p.markReady(order.getExternalId()));

        SalesOrder venta = requireSalesOrder(order);
        if (venta.getStatus() == SalesOrderStatus.PREPARING) {
            venta.transitionTo(SalesOrderStatus.DISPATCHED);
            salesOrderRepository.save(venta);
        }
        return order;
    }

    /**
     * La plataforma canceló un pedido que ya habíamos aceptado.
     *
     * <p>Devuelve el inventario con un ajuste positivo y su motivo, nunca
     * borrando el egreso: los movimientos no se tocan.
     */
    @Transactional
    public Optional<MarketplaceOrder> cancelFromPlatform(MarketplacePlatform platform,
                                                         String externalId, String reason) {
        Optional<MarketplaceOrder> found = orderRepository.findByPlatformAndExternalId(platform, externalId);
        if (found.isEmpty()) {
            log.warn("{} canceló {} pero aquí no existe ese pedido.", platform, externalId);
            return Optional.empty();
        }
        MarketplaceOrder order = found.get();
        if (order.getStatus() == MarketplaceOrderStatus.CANCELLED) return found;

        String motivo = reason == null || reason.isBlank() ? "Cancelado en la plataforma" : reason.trim();
        SalesOrder venta = salesOrderOrNull(order);
        if (venta != null) {
            restoreStock(venta, order, motivo);
            if (venta.getStatus() != SalesOrderStatus.CANCELLED) {
                venta.cancel(platform + ": " + motivo);
            }
            salesOrderRepository.save(venta);
        }
        order.markCancelled(motivo);
        return Optional.of(orderRepository.save(order));
    }

    /* ── Inventario ───────────────────────────────────────────────────────── */

    private void dischargeStock(SalesOrder venta, MarketplaceOrder order) {
        if (!venta.markStockDischarged()) {
            log.info("El pedido {} ya había descargado inventario; no se descuenta otra vez.",
                    venta.getOrderNumber());
            return;
        }
        String referencia = order.getPlatform().nombre() + " " + displayCode(order);
        for (SalesOrderLine line : venta.getLines()) {
            if (line.getDeletedAt() != null) continue;
            Product product = line.getProduct();
            if (product == null || !product.isInventoryTrackingEnabled()) continue;
            inventoryService.registerExit(new ExitRequest(
                            product.getId(), line.getQuantity(), null,
                            "Pedido " + referencia, null, null),
                    MovementSourceType.MARKETPLACE_ORDER, venta.getId());
        }
        salesOrderRepository.save(venta);
    }

    private void restoreStock(SalesOrder venta, MarketplaceOrder order, String motivo) {
        if (venta.getStockDischargedAt() == null) return;
        String referencia = order.getPlatform().nombre() + " " + displayCode(order);
        for (SalesOrderLine line : venta.getLines()) {
            if (line.getDeletedAt() != null) continue;
            Product product = line.getProduct();
            if (product == null || !product.isInventoryTrackingEnabled()) continue;
            inventoryService.registerAdjustment(new AdjustmentRequest(
                            product.getId(), MovementType.POSITIVE_ADJUSTMENT, line.getQuantity(),
                            null, null, null,
                            "Cancelación " + referencia + ": " + motivo, null, null),
                    MovementSourceType.MARKETPLACE_ORDER_CANCELLATION, venta.getId());
        }
        venta.clearStockDischarge();
    }

    /**
     * Le responde a la plataforma, traduciendo un fallo suyo a algo legible.
     *
     * <p>Cualquier excepción del cliente HTTP (DNS, timeout, 500 de ellos) sale
     * como {@link MarketplaceUnreachableException}. El {@code @Transactional} del
     * método que llama revierte la descarga de inventario, así que el pedido
     * queda exactamente como estaba.
     */
    private void responder(MarketplaceOrder order, String accion,
                           java.util.function.Consumer<MarketplaceProvider> llamada) {
        MarketplaceProvider provider = provider(order.getPlatform());
        try {
            llamada.accept(provider);
        } catch (RestClientException noRespondio) {
            log.warn("{} no respondió al {} el pedido {}: {}", order.getPlatform(), accion,
                    order.getExternalId(), noRespondio.getMessage());
            throw new MarketplaceUnreachableException(order.getPlatform(), accion, noRespondio);
        }
    }

    /* ── Consulta ─────────────────────────────────────────────────────────── */

    @Transactional(readOnly = true)
    public List<MarketplaceOrder> list(MarketplacePlatform platform, MarketplaceOrderStatus status) {
        return orderRepository.findFiltered(platform, status);
    }

    @Transactional(readOnly = true)
    public long countAwaitingAnswer() {
        return orderRepository.countAwaitingAnswer();
    }

    @Transactional(readOnly = true)
    public MarketplaceOrder find(UUID id) {
        return orderRepository.findByIdAndDeletedAtIsNull(id)
                .orElseThrow(() -> new MarketplaceOrderNotFoundException(id));
    }

    @Transactional(readOnly = true)
    public Optional<SalesOrder> salesOrderOf(MarketplaceOrder order) {
        return Optional.ofNullable(salesOrderOrNull(order));
    }

    /**
     * Lo que ve la pantalla, armado dentro de la transacción.
     *
     * <p>El DTO lee las líneas y el cliente de la venta, que son colecciones
     * perezosas. Armarlo en el controlador reventaba con
     * {@code LazyInitializationException}: ahí ya no hay sesión abierta.
     */
    @Transactional(readOnly = true)
    public List<MarketplaceDtos.OrderResponse> listView(MarketplacePlatform platform,
                                                        MarketplaceOrderStatus status) {
        return orderRepository.findFiltered(platform, status).stream()
                .map(o -> MarketplaceDtos.OrderResponse.from(o, salesOrderOrNull(o)))
                .toList();
    }

    @Transactional(readOnly = true)
    public MarketplaceDtos.OrderResponse view(UUID id) {
        MarketplaceOrder order = find(id);
        return MarketplaceDtos.OrderResponse.from(order, salesOrderOrNull(order));
    }

    /* ── Traducción al catálogo ───────────────────────────────────────────── */

    /**
     * Convierte las líneas de la plataforma a productos del ERP.
     *
     * <p>Si un código no tiene equivalencia se corta aquí. Elegir «el producto
     * más parecido» sacaría de la nevera un pescado que nadie pidió, y nadie se
     * enteraría hasta el reclamo.
     */
    ChannelCreateRequest toChannelRequest(IncomingOrder in) {
        if (in.lines() == null || in.lines().isEmpty()) {
            throw new IllegalArgumentException("El pedido llegó sin líneas de producto");
        }
        List<ChannelLineRequest> lines = new ArrayList<>();
        for (IncomingOrder.IncomingLine line : in.lines()) {
            Product product = mappingRepository
                    .findByPlatformAndExternalSkuAndDeletedAtIsNull(in.platform(), line.externalSku())
                    .map(ProductChannelMapping::getProduct)
                    .orElseThrow(() -> new UnmappedProductException(
                            in.platform(), line.externalSku(), line.name()));
            lines.add(new ChannelLineRequest(product.getId(), line.quantity(), line.unitPrice()));
        }
        return new ChannelCreateRequest(
                channelOf(in.platform()),
                in.customerName(),
                in.customerPhone(),
                notesOf(in),
                in.delivery() ? DeliveryMethod.DELIVERY : DeliveryMethod.PICKUP,
                // La plataforma siempre manda dirección en domicilio; si no
                // llegó, se deja constancia en vez de inventarla.
                in.delivery() && (in.deliveryAddress() == null || in.deliveryAddress().isBlank())
                        ? "Dirección no informada por " + in.platform().nombre()
                        : in.deliveryAddress(),
                lines);
    }

    static SalesChannel channelOf(MarketplacePlatform platform) {
        return platform == MarketplacePlatform.RAPPI ? SalesChannel.RAPPI : SalesChannel.DIDI;
    }

    /** Las notas por línea se suben al pedido: el ERP no las guarda por línea. */
    private static String notesOf(IncomingOrder in) {
        StringBuilder sb = new StringBuilder();
        if (in.notes() != null && !in.notes().isBlank()) sb.append(in.notes().trim());
        for (IncomingOrder.IncomingLine line : in.lines()) {
            if (line.notes() != null && !line.notes().isBlank()) {
                if (!sb.isEmpty()) sb.append(" · ");
                sb.append(line.name()).append(": ").append(line.notes().trim());
            }
        }
        return sb.isEmpty() ? null : sb.toString();
    }

    /* ── Apoyo ────────────────────────────────────────────────────────────── */

    private MarketplaceProvider provider(MarketplacePlatform platform) {
        MarketplaceProvider p = providers.get(platform);
        if (p == null) {
            // El nombre del enum sí va literal en la variable de entorno: es su nombre.
            throw new IllegalStateException(platform.nombre() + " no está configurada; "
                    + "no se le puede responder. Revisa las variables MARKETPLACE_" + platform + "_*.");
        }
        return p;
    }

    private SalesOrder requireSalesOrder(MarketplaceOrder order) {
        SalesOrder venta = salesOrderOrNull(order);
        if (venta == null) {
            throw new IllegalArgumentException(
                    "Este pedido todavía no se pudo convertir en venta: " + order.getFailureReason());
        }
        return venta;
    }

    private SalesOrder salesOrderOrNull(MarketplaceOrder order) {
        if (order.getSalesOrderId() == null) return null;
        return salesOrderRepository.findByIdAndDeletedAtIsNull(order.getSalesOrderId()).orElse(null);
    }

    private static String displayCode(MarketplaceOrder order) {
        return order.getExternalCode() != null ? order.getExternalCode() : order.getExternalId();
    }

    /** Diferencia entre lo que cobró la plataforma y lo que suma el pedido del ERP. */
    public static BigDecimal totalGap(MarketplaceOrder order, SalesOrder venta) {
        if (order.getReportedTotal() == null || venta == null) return null;
        return order.getReportedTotal().subtract(venta.total());
    }
}
