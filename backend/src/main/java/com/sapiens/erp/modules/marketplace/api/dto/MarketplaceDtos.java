package com.sapiens.erp.modules.marketplace.api.dto;

import com.sapiens.erp.modules.marketplace.domain.MarketplaceOrder;
import com.sapiens.erp.modules.marketplace.domain.MarketplaceOrderStatus;
import com.sapiens.erp.modules.marketplace.domain.MarketplacePlatform;
import com.sapiens.erp.modules.marketplace.domain.ProductChannelMapping;
import com.sapiens.erp.modules.sales.domain.SalesOrder;
import com.sapiens.erp.modules.sales.domain.SalesOrderStatus;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

public final class MarketplaceDtos {

    private MarketplaceDtos() {}

    public record OrderResponse(
            UUID id,
            MarketplacePlatform platform,
            String externalId,
            String externalCode,
            MarketplaceOrderStatus status,
            UUID salesOrderId,
            String salesOrderNumber,
            SalesOrderStatus salesOrderStatus,
            String customerName,
            String deliveryAddress,
            BigDecimal reportedTotal,
            /** Lo que suma el pedido del ERP. Null si todavía no se pudo crear. */
            BigDecimal ownTotal,
            /**
             * Diferencia entre lo que cobró la plataforma y lo que suma el ERP.
             * No se corrige sola: ellos cobran precio cerrado y aquí se vende
             * por peso, así que una diferencia pequeña es normal y una grande
             * es una equivalencia mal hecha.
             */
            BigDecimal totalGap,
            String failureReason,
            Instant placedAt,
            Instant respondedAt,
            Instant createdAt
    ) {
        public static OrderResponse from(MarketplaceOrder o, SalesOrder venta) {
            BigDecimal propio = venta != null ? venta.total() : null;
            BigDecimal brecha = (o.getReportedTotal() != null && propio != null)
                    ? o.getReportedTotal().subtract(propio) : null;
            return new OrderResponse(
                    o.getId(), o.getPlatform(), o.getExternalId(), o.getExternalCode(),
                    o.getStatus(), o.getSalesOrderId(),
                    venta != null ? venta.getOrderNumber() : null,
                    venta != null ? venta.getStatus() : null,
                    venta != null && venta.getCustomer() != null ? venta.getCustomer().getName() : null,
                    venta != null ? venta.getDeliveryAddress() : null,
                    o.getReportedTotal(), propio, brecha,
                    o.getFailureReason(), o.getPlacedAt(), o.getRespondedAt(), o.getCreatedAt());
        }
    }

    public record AcceptRequest(Integer prepMinutes) {}

    public record RejectRequest(@NotBlank(message = "Rechazar un pedido exige decir por qué") String reason) {}

    public record MappingRequest(
            @NotNull MarketplacePlatform platform,
            @NotBlank String externalSku,
            @NotNull UUID productId
    ) {}

    public record MappingResponse(
            UUID id,
            MarketplacePlatform platform,
            String externalSku,
            UUID productId,
            String productName,
            String productSku
    ) {
        public static MappingResponse from(ProductChannelMapping m) {
            return new MappingResponse(m.getId(), m.getPlatform(), m.getExternalSku(),
                    m.getProduct().getId(), m.getProduct().getName(), m.getProduct().getSku());
        }
    }

    /** Lo que la pantalla necesita saber antes de mostrar nada. */
    public record StatusResponse(
            boolean rappiEnabled,
            boolean didiEnabled,
            long awaitingAnswer
    ) {}
}
