package com.sapiens.erp.modules.sales.application;

import com.sapiens.erp.modules.catalog.domain.Product;
import com.sapiens.erp.modules.catalog.domain.ProductRepository;
import com.sapiens.erp.modules.identity.domain.UserRepository;
import com.sapiens.erp.modules.sales.api.dto.SalesOrderDtos.*;
import com.sapiens.erp.modules.sales.domain.*;
import com.sapiens.erp.modules.sales.domain.exception.SalesOrderNotFoundException;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class SalesOrderService {

    private final SalesOrderRepository orderRepository;
    private final CustomerRepository customerRepository;
    private final ProductRepository productRepository;
    private final UserRepository userRepository;
    private final SalesInvoiceRepository invoiceRepository;
    private final SalesOrderStatusHistoryRepository statusHistoryRepository;

    @Transactional(readOnly = true)
    public List<OrderResponse> listFiltered(String statusStr) {
        SalesOrderStatus status = statusStr != null ? SalesOrderStatus.valueOf(statusStr) : null;
        List<SalesOrder> orders = orderRepository.findFiltered(status);

        // Factura activa por pedido en una sola consulta (sin N+1)
        Map<UUID, SalesInvoice> invoiceByOrder = new HashMap<>();
        if (!orders.isEmpty()) {
            List<UUID> ids = orders.stream().map(SalesOrder::getId).toList();
            for (SalesInvoice inv : invoiceRepository.findActiveByOrderIds(ids)) {
                invoiceByOrder.put(inv.getSalesOrder().getId(), inv);
            }
        }
        return orders.stream()
                .map(so -> OrderResponse.from(so, invoiceByOrder.get(so.getId())))
                .toList();
    }

    @Transactional(readOnly = true)
    public OrderResponse findById(UUID id) {
        SalesOrder order = orderRepository.findByIdAndDeletedAtIsNull(id)
                .orElseThrow(() -> new SalesOrderNotFoundException(id));
        SalesInvoice invoice = invoiceRepository.findActiveByOrderIds(List.of(id)).stream()
                .findFirst().orElse(null);
        return OrderResponse.from(order, invoice);
    }

    /** Canal administrativo: el usuario autenticado queda registrado como creador. */
    @Transactional
    public OrderResponse createAdmin(CreateRequest req) {
        validateDelivery(req.deliveryMethod(), req.deliveryAddress());
        Customer customer = resolveCustomer(req.customerId(), req.contactName(),
                req.contactEmail(), req.contactPhone());
        SalesOrder order = SalesOrder.create(nextOrderNumber(), customer,
                SalesChannel.ADMIN, currentPrincipal(), null, req.notes(),
                req.deliveryMethod(), req.deliveryAddress());
        order.setShippingCost(normalizeShipping(req.shippingCost()));
        addValidatedLines(order, req.lines(), true, false);
        SalesOrder saved = orderRepository.save(order);
        recordMilestone(saved, null);
        return OrderResponse.from(saved);
    }

    /** Canal público: mismo tipo de entidad y mismo estado inicial que el canal administrativo. */
    @Transactional
    public OrderResponse createPublic(SalesOrderLink link, PublicCreateRequest req) {
        validateDelivery(req.deliveryMethod(), req.deliveryAddress());
        Customer customer = customerRepository.save(
                Customer.anonymous(req.contactName(), req.contactEmail(), req.contactPhone()));
        SalesOrder order = SalesOrder.create(nextOrderNumber(), customer,
                SalesChannel.PUBLIC, null, link, req.notes(),
                req.deliveryMethod(), req.deliveryAddress());
        // El descuento NO se acepta por este canal: lo pacta quien vende, no quien compra.
        // Lo que sí aplica es el precio de oferta, que es el que la página le mostró.
        addValidatedLines(order, req.lines(), false, true);
        // Con este token el cliente vuelve a su pedido desde el teléfono sin
        // tener cuenta. Solo lo recibe quien acaba de hacerlo.
        order.assignTrackingToken();
        SalesOrder saved = orderRepository.save(order);
        recordMilestone(saved, null);
        return OrderResponse.from(saved);
    }

    /**
     * Canal de plataforma (Rappi, DiDi): el pedido ya lo pagó el cliente en su
     * app, así que aquí solo se registra.
     *
     * <p>Las líneas entran al precio que mandó la plataforma y no al de lista.
     * No se valida contra el precio del catálogo a propósito: lo que el cliente
     * pagó es un hecho, y «corregirlo» dejaría los ingresos del ERP sin cuadrar
     * con lo que la plataforma liquida a fin de mes.
     *
     * <p>Tampoco se descuenta inventario aquí. El pescado sale cuando alguien
     * acepta el pedido, no cuando entra: un pedido que se va a rechazar por
     * falta de producto no debe haber movido nada.
     */
    @Transactional
    public OrderResponse createForChannel(ChannelCreateRequest req) {
        if (!req.channel().isMarketplace()) {
            throw new IllegalArgumentException(
                    "createForChannel es solo para plataformas de domicilios, no para " + req.channel());
        }
        validateDelivery(req.deliveryMethod(), req.deliveryAddress());
        Customer customer = customerRepository.save(
                Customer.anonymous(req.contactName(), null, req.contactPhone()));
        SalesOrder order = SalesOrder.create(nextOrderNumber(), customer,
                req.channel(), null, null, req.notes(),
                req.deliveryMethod(), req.deliveryAddress());

        if (req.lines() == null || req.lines().isEmpty()) {
            throw new IllegalArgumentException("El pedido debe contener al menos una línea de producto");
        }
        for (ChannelLineRequest line : req.lines()) {
            if (line.quantity() == null || line.quantity().compareTo(BigDecimal.ZERO) <= 0) {
                throw new IllegalArgumentException("La cantidad de cada línea debe ser mayor a cero");
            }
            Product product = productRepository.findByIdAndDeletedAtIsNull(line.productId())
                    .orElseThrow(() -> new IllegalArgumentException(
                            "El producto no existe en el catálogo: " + line.productId()));
            order.addLine(SalesOrderLine.createAtPrice(product, line.quantity(), line.unitPrice()));
        }
        SalesOrder saved = orderRepository.save(order);
        recordMilestone(saved, null);
        return OrderResponse.from(saved);
    }

    @Transactional
    public OrderResponse updateStatus(UUID id, SalesOrderStatus status) {
        if (status == SalesOrderStatus.CANCELLED) {
            throw new IllegalArgumentException("Para cancelar usa el endpoint de cancelación con novedad");
        }
        SalesOrder order = orderRepository.findByIdAndDeletedAtIsNull(id)
                .orElseThrow(() -> new SalesOrderNotFoundException(id));
        order.transitionTo(status);
        SalesOrder saved = orderRepository.save(order);
        recordMilestone(saved, null);
        return OrderResponse.from(saved);
    }

    /** Cancela el pedido registrando la novedad (obligatoria). */
    @Transactional
    public OrderResponse cancel(UUID id, String reason) {
        SalesOrder order = orderRepository.findByIdAndDeletedAtIsNull(id)
                .orElseThrow(() -> new SalesOrderNotFoundException(id));
        order.cancel(reason.trim());
        SalesOrder saved = orderRepository.save(order);
        recordMilestone(saved, reason.trim());
        return OrderResponse.from(saved);
    }

    /**
     * Deja el hito del estado en que acaba de quedar el pedido. El historial es
     * de solo inserción: aquí nunca se actualiza ni se borra una fila anterior.
     */
    private void recordMilestone(SalesOrder order, String note) {
        statusHistoryRepository.save(SalesOrderStatusHistory.of(
                order.getId(), order.getStatus(), note, order.getCreatedBy()));
    }

    private void validateDelivery(DeliveryMethod method, String address) {
        if (method == DeliveryMethod.DELIVERY && (address == null || address.isBlank())) {
            throw new IllegalArgumentException("El envío a domicilio requiere una dirección de entrega");
        }
    }

    // ── Reglas de creación (REQ-VEN-001) ──────────────────────────────────────

    /**
     * @param allowDiscount solo el canal administrativo puede pactar descuento;
     *                      por el enlace público se ignora lo que venga.
     * @param applyOffer    el enlace público cobra el precio de oferta, porque es
     *                      el que mostró su página; los demás canales, el de lista.
     */
    private void addValidatedLines(SalesOrder order, List<LineRequest> lines,
                                   boolean allowDiscount, boolean applyOffer) {
        if (lines == null || lines.isEmpty()) {
            throw new IllegalArgumentException("El pedido debe contener al menos una línea de producto");
        }
        for (LineRequest line : lines) {
            if (line.quantity() == null || line.quantity().compareTo(BigDecimal.ZERO) <= 0) {
                throw new IllegalArgumentException("La cantidad de cada línea debe ser mayor a cero");
            }
            Product product = productRepository.findByIdAndDeletedAtIsNull(line.productId())
                    .filter(Product::isActive)
                    .orElseThrow(() -> new IllegalArgumentException(
                            "El producto no existe en el catálogo activo: " + line.productId()));
            BigDecimal discount = allowDiscount ? normalizeDiscount(line.discountPct()) : BigDecimal.ZERO;
            BigDecimal oferta = applyOffer ? product.activeOfferPrice() : null;
            SalesOrderLine nueva = oferta != null
                    ? SalesOrderLine.createAtPrice(product, line.quantity(), oferta)
                    : SalesOrderLine.create(product, line.quantity(), discount);
            nueva.setNotes(normalizeLineNotes(line.notes()));
            order.addLine(nueva);
        }
        // Nota MVP: no se descuenta stock en la creación del pedido (pendiente de Gherkin)
    }

    /** Una indicación en blanco es no haber indicado nada, no una cadena vacía. */
    private String normalizeLineNotes(String notes) {
        if (notes == null) return null;
        String limpia = notes.trim();
        return limpia.isEmpty() ? null : limpia;
    }

    private BigDecimal normalizeDiscount(BigDecimal pct) {
        if (pct == null) return BigDecimal.ZERO;
        if (pct.compareTo(BigDecimal.ZERO) < 0 || pct.compareTo(BigDecimal.valueOf(100)) > 0) {
            throw new IllegalArgumentException("El descuento de la línea debe estar entre 0 y 100");
        }
        return pct;
    }

    private BigDecimal normalizeShipping(BigDecimal cost) {
        if (cost == null) return BigDecimal.ZERO;
        if (cost.compareTo(BigDecimal.ZERO) < 0) {
            throw new IllegalArgumentException("El valor del domicilio no puede ser negativo");
        }
        return cost;
    }

    private Customer resolveCustomer(UUID customerId, String contactName, String email, String phone) {
        if (customerId != null) {
            return customerRepository.findByIdAndDeletedAtIsNull(customerId)
                    .orElseThrow(() -> new IllegalArgumentException("Cliente no encontrado: " + customerId));
        }
        return customerRepository.save(Customer.anonymous(contactName, email, phone));
    }

    private String nextOrderNumber() {
        return String.format("SO-%06d", orderRepository.nextOrderNumberValue());
    }

    /** Email del usuario autenticado (el principal JWT es el UUID; se resuelve vía identity). */
    private String currentPrincipal() {
        var auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !auth.isAuthenticated() || "anonymousUser".equals(auth.getName())) {
            return null;
        }
        try {
            return userRepository.findById(UUID.fromString(auth.getName()))
                    .map(u -> u.getEmail())
                    .orElse(auth.getName());
        } catch (IllegalArgumentException notAUuid) {
            return auth.getName();
        }
    }
}
