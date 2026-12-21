package com.sapiens.erp.modules.storefront.api.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Contrato de la tienda pública. La forma la define el storefront, no el ERP:
 * un "producto" de la tienda es un grupo, y cada "presentación" es un producto
 * real del ERP con su propio stock.
 */
public final class StorefrontDtos {

    private StorefrontDtos() {}

    /* ── Catálogo ────────────────────────────────────────────────────────── */

    public record CategoryResponse(String id, String name, String description) {}

    /** Una presentación vendible. El {@code id} es el id del producto del ERP. */
    public record PresentationResponse(
            UUID id,
            String name,
            String axisPresentation,
            String axisSize,
            BigDecimal price,
            boolean available
    ) {}

    public record ProductResponse(
            String slug,
            String name,
            String categoryId,
            String origin,
            String description,
            String conservation,
            /** Cómo cocinarlo. Acompaña a `conservation`, que dice cómo guardarlo. */
            String preparation,
            /**
             * Ficha de la especie: los datos que explican QUÉ es el producto.
             * Vacía cuando nadie los ha cargado, y entonces la tienda no pinta
             * la sección en vez de mostrar una tabla con huecos.
             */
            List<SpecRow> spec,
            String imageUrl,
            String imageAlt,
            /**
             * Galería de la ficha, en orden de presentación. Va aparte de
             * `imageUrl` a propósito: la foto única sigue alimentando las
             * tarjetas del catálogo, y un producto sin galería debe seguir
             * mostrándose igual que antes.
             */
            List<GalleryImageResponse> images,
            List<PresentationResponse> presentations,
            boolean available,
            int webSortOrder
    ) {}

    /**
     * Una fila de la ficha de especie.
     *
     * @param label  cómo se llama el dato, ya traducido ("Nombre científico")
     * @param values uno o varios valores; varios se muestran separados por coma
     */
    public record SpecRow(String key, String label, List<String> values) {}

    /** Una foto de la galería, ya resuelta a una URL que el navegador puede pedir. */
    public record GalleryImageResponse(
            String id,
            String role,
            String url,
            String alt
    ) {}

    public record CatalogResponse(List<CategoryResponse> categories, List<ProductResponse> products) {}

    /**
     * Los más vendidos de la portada.
     *
     * @param withRealSales cuántos de los devueltos tienen ventas de verdad. El
     *        resto es relleno por orden de vitrina, y la tienda lo necesita
     *        saber para no titular "los más vendidos" cuando no lo son.
     * @param windowDays    ventana considerada, en días
     */
    public record BestSellersResponse(
            List<ProductResponse> products,
            int withRealSales,
            int windowDays
    ) {}


    /* ── Catálogo especializado de categoría ─────────────────────────────── */

    /**
     * Disponibilidad en tres niveles. El umbral de POCO no se inventa: sale de
     * {@code products.minimum_stock}, que el ERP ya usa para reponer.
     */
    public enum Availability { AVAILABLE, LOW_STOCK, OUT_OF_STOCK }

    /** Portada de la página: el hero configurable desde datos, no desde el código. */
    public record CategoryHeroResponse(
            String slug,
            String kind,
            String parentSlug,
            String title,
            String description,
            String bannerUrl,
            String bannerAlt
    ) {}

    public record BreadcrumbResponse(String label, String path) {}

    /** Declaración de un eje de filtro: su etiqueta y su orden en la barra. */
    public record AttributeDefinitionResponse(
            String key,
            String label,
            boolean filterable,
            int sortOrder
    ) {}

    /**
     * Un ítem del catálogo ES una presentación vendible, no una familia: es lo
     * que tiene precio, stock y SKU propios, y lo que el cliente compara.
     */
    public record CatalogItemResponse(
            UUID id,
            String slug,
            String groupSlug,
            String groupName,
            String variantName,
            String axisPresentation,
            String axisSize,
            BigDecimal price,
            /** Null cuando la unidad no es masa: un paquete no tiene precio por kilo. */
            BigDecimal pricePerKg,
            BigDecimal weightValue,
            String weightUnit,
            String origin,
            String originKind,
            String imageUrl,
            /** Null cuando no se cargó segunda foto: entonces no hay hover. */
            String secondaryImageUrl,
            String imageAlt,
            Availability availability,
            /** Atributos comerciales: presentacion, procedencia, etiqueta… */
            Map<String, List<String>> attributes,
            String categoryId,
            String categoryName,
            String subcategoryId,
            String subcategoryName,
            int sortOrder,
            /** Publicación en la vitrina: es lo que hace real el orden "Más recientes". */
            Instant publishedAt
    ) {}

    /**
     * Todo lo que necesita la página de una categoría en una sola respuesta.
     * <p>
     * Las opciones de filtro NO viajan aquí: se derivan de {@code items} en el
     * cliente. Así filtrar es instantáneo, los contadores siempre concuerdan
     * con lo que se ve, y no aparece nunca una opción que no exista.
     */
    public record CategoryPageResponse(
            CategoryHeroResponse hero,
            List<BreadcrumbResponse> breadcrumbs,
            List<CatalogItemResponse> items,
            List<AttributeDefinitionResponse> attributeDefinitions,
            List<CategoryHeroResponse> children
    ) {}

    /* ── Solicitud de aviso de disponibilidad ────────────────────────────── */

    public record StockRequestCreate(
            @NotNull UUID presentationId,
            @NotBlank @Size(max = 120) String customerName,
            @NotBlank @Size(max = 40) String phone,
            @Email @Size(max = 160) String email,
            @DecimalMin("0.001") BigDecimal desiredQuantity,
            /** Honeypot antispam: debe llegar vacío. */
            String website
    ) {}

    public record StockRequestResponse(UUID id, String status, boolean alreadyRegistered) {}

    /* ── Pedido ──────────────────────────────────────────────────────────── */


    public record OrderCustomerRequest(
            @NotBlank @Size(max = 120) String fullName,
            @Size(max = 40) String document,
            @NotBlank @Size(max = 40) String phone,
            @Email @Size(max = 160) String email
    ) {}

    public record OrderShippingRequest(
            @NotBlank @Size(max = 255) String address,
            @NotBlank @Size(max = 80) String city,
            @Size(max = 500) String notes
    ) {}

    /** Solo identificadores y cantidades: el cliente nunca envía precios. */
    public record OrderItemRequest(
            @NotNull UUID presentationId,
            @NotNull @DecimalMin("0.001") BigDecimal quantity
    ) {}

    public record CreateOrderRequest(
            @NotNull @Valid OrderCustomerRequest customer,
            @NotNull @Valid OrderShippingRequest shipping,
            @NotNull PaymentMethod paymentMethod,
            @NotEmpty @Valid List<OrderItemRequest> items,
            /** Honeypot antispam: debe llegar vacío. */
            String website
    ) {}

    public enum PaymentMethod { CASH_ON_DELIVERY, BANK_TRANSFER }

    public record OrderResultResponse(
            String number,
            String trackingToken,
            BigDecimal subtotal,
            BigDecimal shippingCost,
            BigDecimal total,
            String status
    ) {}

    public record OrderLineResponse(
            String productName,
            String presentationName,
            BigDecimal quantity,
            BigDecimal unitPrice,
            BigDecimal lineTotal
    ) {}

    public record OrderStatusResponse(
            String number,
            String status,
            Instant placedAt,
            String customerName,
            String shippingCity,
            String paymentMethod,
            List<OrderLineResponse> lines,
            BigDecimal subtotal,
            BigDecimal shippingCost,
            BigDecimal total,
            String cancelReason,
            /** PICKUP o DELIVERY: decide si la pantalla habla de recoger o de llevar. */
            String deliveryMethod,
            String deliveryAddress,
            String contactPhone,
            /** Hitos ya ocurridos, del más antiguo al más reciente. */
            List<OrderMilestoneResponse> timeline
    ) {}

    /** Un paso ya cumplido del pedido, con la hora en que ocurrió. */
    public record OrderMilestoneResponse(
            String status,
            Instant at,
            String note
    ) {}

    /* ── Cuentas ─────────────────────────────────────────────────────────── */

    public record RegisterRequest(
            @NotBlank @Size(max = 120) String name,
            @NotBlank @Email @Size(max = 160) String email,
            @NotBlank @Size(min = 8, max = 72) String password,
            @Size(max = 40) String phone
    ) {}

    public record LoginRequest(
            @NotBlank @Email String email,
            @NotBlank String password
    ) {}

    public record AccountResponse(UUID id, String name, String email, String phone) {}

    public record SessionResponse(String token, AccountResponse account) {}

    /* ── Administración de la vitrina (panel del ERP) ─────────────────────── */

    /** Un producto del ERP con su estado de publicación en la tienda. */
    public record AdminProductRow(
            UUID productId,
            String productName,
            String sku,
            String categoryName,
            BigDecimal salePrice,
            BigDecimal currentStock,
            boolean published,
            String slug,
            String groupSlug,
            String groupName,
            String axisPresentation,
            String axisSize,
            String origin,
            String description,
            String conservation,
            Integer sortOrder
    ) {}

    public record PublishRequest(
            @NotBlank @Size(max = 120) String slug,
            @NotBlank @Size(max = 120) String groupSlug,
            @NotBlank @Size(max = 120) String groupName,
            @Size(max = 60) String axisPresentation,
            @NotBlank @Size(max = 60) String axisSize,
            @Size(max = 80) String origin,
            String description,
            String conservation,
            Integer sortOrder,
            boolean published
    ) {}
}
