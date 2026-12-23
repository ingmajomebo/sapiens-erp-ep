package com.sapiens.erp.modules.sales.api.dto;

import com.sapiens.erp.modules.sales.domain.*;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/** DTOs del módulo de Ventas (REQ-VEN-001). Agrupados por cohesión, patrón record del proyecto. */
public final class SalesOrderDtos {

    private SalesOrderDtos() {}

    // ── Requests ──────────────────────────────────────────────────────────────

    public record LineRequest(
            @NotNull UUID productId,
            @NotNull @DecimalMin(value = "0", inclusive = false,
                    message = "La cantidad debe ser mayor a cero") BigDecimal quantity,
            /** Descuento de la línea, de 0 a 100. Nulo equivale a sin descuento. */
            @DecimalMin(value = "0", message = "El descuento no puede ser negativo")
            @DecimalMax(value = "100", message = "El descuento no puede superar el 100%")
            BigDecimal discountPct,
            /**
             * Cómo quiere el cliente este producto. La ficha de la página
             * pública la compone de lo que eligió: «En postas · 500 g».
             */
            @Size(max = 200, message = "La indicación de la línea no puede pasar de 200 caracteres")
            String notes
    ) {
        /** Línea sin indicación: la que se arma desde el panel del ERP. */
        public LineRequest(UUID productId, BigDecimal quantity, BigDecimal discountPct) {
            this(productId, quantity, discountPct, null);
        }
    }

    /**
     * Línea que llega de una plataforma de domicilios.
     *
     * <p>Trae el precio porque lo fija la plataforma, normalmente por encima
     * del de mostrador para absorber su comisión. Usar el precio de lista haría
     * que los ingresos del ERP no cuadraran con lo que la plataforma liquida.
     */
    public record ChannelLineRequest(
            @NotNull UUID productId,
            @NotNull @DecimalMin(value = "0", inclusive = false) BigDecimal quantity,
            BigDecimal unitPrice
    ) {}

    /** Pedido que llega de Rappi o DiDi, ya traducido al catálogo del ERP. */
    public record ChannelCreateRequest(
            @NotNull SalesChannel channel,
            String contactName,
            String contactPhone,
            String notes,
            DeliveryMethod deliveryMethod,
            String deliveryAddress,
            @NotEmpty List<@Valid ChannelLineRequest> lines
    ) {}

    /** Canal administrativo: cliente existente (customerId) o anónimo (datos de contacto opcionales). */
    public record CreateRequest(
            UUID customerId,
            String contactName,
            String contactEmail,
            String contactPhone,
            String notes,
            DeliveryMethod deliveryMethod,
            String deliveryAddress,
            /** Domicilio cobrado. Nulo o cero si el cliente recoge en el local. */
            @DecimalMin(value = "0", message = "El domicilio no puede ser negativo")
            BigDecimal shippingCost,
            @NotEmpty(message = "El pedido debe contener al menos una línea")
            List<@Valid LineRequest> lines
    ) {}

    /** Canal público: siempre anónimo o identificado por datos de contacto. */
    public record PublicCreateRequest(
            String contactName,
            String contactEmail,
            String contactPhone,
            String notes,
            DeliveryMethod deliveryMethod,
            String deliveryAddress,
            @NotEmpty(message = "El pedido debe contener al menos una línea")
            List<@Valid LineRequest> lines
    ) {}

    /** Novedad obligatoria al cancelar un pedido o una factura. */
    public record CancelRequest(
            @NotBlank(message = "La novedad de cancelación es obligatoria") String reason
    ) {}

    public record CustomerRequest(
            @NotBlank String name,
            String email,
            String phone
    ) {}

    public record LinkRequest(String label) {}

    // ── Responses ─────────────────────────────────────────────────────────────

    public record LineResponse(
            UUID productId,
            String productName,
            BigDecimal quantity,
            BigDecimal unitPrice,
            BigDecimal discountPct,
            BigDecimal discountAmount,
            BigDecimal lineTotal,
            String notes
    ) {
        public static LineResponse from(SalesOrderLine l) {
            return new LineResponse(l.getProduct().getId(), l.getProductName(),
                    l.getQuantity(), l.getUnitPrice(),
                    l.getDiscountPct(), l.discountAmount(), l.lineTotal(), l.getNotes());
        }
    }

    public record OrderResponse(
            UUID id,
            String orderNumber,
            UUID customerId,
            String customerName,
            boolean customerAnonymous,
            SalesChannel channel,
            SalesOrderStatus status,
            DeliveryMethod deliveryMethod,
            String deliveryAddress,
            String cancelReason,
            String createdBy,
            String notes,
            BigDecimal subtotal,
            BigDecimal totalDiscounts,
            BigDecimal shippingCost,
            BigDecimal total,
            List<LineResponse> lines,
            UUID invoiceId,
            String invoiceNumber,
            SalesInvoiceStatus invoiceStatus,
            Instant createdAt,
            /** Token de seguimiento del canal público; null en el canal administrativo. */
            String trackingToken
    ) {
        public static OrderResponse from(SalesOrder so) {
            return from(so, null);
        }

        public static OrderResponse from(SalesOrder so, SalesInvoice invoice) {
            return new OrderResponse(
                    so.getId(), so.getOrderNumber(),
                    so.getCustomer() != null ? so.getCustomer().getId() : null,
                    so.getCustomer() != null ? so.getCustomer().getName() : "Cliente anónimo",
                    so.getCustomer() == null || so.getCustomer().isAnonymous(),
                    so.getChannel(), so.getStatus(),
                    so.getDeliveryMethod(), so.getDeliveryAddress(), so.getCancelReason(),
                    so.getCreatedBy(), so.getNotes(),
                    so.subtotal(), so.totalDiscounts(),
                    so.getShippingCost() != null ? so.getShippingCost() : BigDecimal.ZERO,
                    so.total(),
                    so.getLines().stream().filter(l -> l.getDeletedAt() == null)
                            .map(LineResponse::from).toList(),
                    invoice != null ? invoice.getId() : null,
                    invoice != null ? invoice.getInvoiceNumber() : null,
                    invoice != null ? invoice.getStatus() : null,
                    so.getCreatedAt(),
                    so.getTrackingToken()
            );
        }
    }

    public record CustomerResponse(UUID id, String name, String email, String phone,
                                   boolean anonymous, Instant createdAt) {
        public static CustomerResponse from(Customer c) {
            return new CustomerResponse(c.getId(), c.getName(), c.getEmail(), c.getPhone(),
                    c.isAnonymous(), c.getCreatedAt());
        }
    }

    public record LinkResponse(UUID id, String token, String label, boolean active, Instant createdAt) {
        public static LinkResponse from(SalesOrderLink l) {
            return new LinkResponse(l.getId(), l.getToken(), l.getLabel(), l.isEnabled(), l.getCreatedAt());
        }
    }

    /** Catálogo que ve el cliente en el enlace público. */
    public record PublicProductResponse(UUID id, String name, String unitOfMeasure,
                                        BigDecimal salePrice, String imageUrl,
                                        /** FRESH o FROZEN; null en lo que no aplica. */
                                        String conservation,
                                        /** Lo que la ficha del producto cuenta de él. */
                                        String description,
                                        /** Precio de oferta; null si no está en oferta. Es el que se cobra. */
                                        BigDecimal offerPrice,
                                        /** Categoría del catálogo, para los círculos y las secciones. */
                                        UUID categoryId,
                                        String categoryName,
                                        /** Todas las fotos en orden de galería; la primera es la de la tarjeta. */
                                        List<String> images) {}

    /** {@code storefront} lleva los textos editables de la página pública. */
    public record PublicCatalogResponse(String label, List<PublicProductResponse> products,
                                        java.util.Map<String, String> storefront) {}
}
