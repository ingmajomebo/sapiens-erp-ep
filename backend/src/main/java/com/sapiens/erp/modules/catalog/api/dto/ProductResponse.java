package com.sapiens.erp.modules.catalog.api.dto;

import com.sapiens.erp.modules.catalog.domain.Conservation;
import com.sapiens.erp.modules.catalog.domain.Product;
import com.sapiens.erp.modules.catalog.domain.ProductStatus;
import com.sapiens.erp.modules.catalog.domain.ProductType;
import com.sapiens.erp.modules.catalog.domain.UnitOfMeasure;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

public record ProductResponse(
        UUID id,
        String name,
        UUID categoryId,
        String categoryName,
        UUID subcategoryId,
        String subcategoryName,
        UnitOfMeasure unitOfMeasure,
        BigDecimal minimumStock,
        BigDecimal currentStock,
        String description,
        boolean active,
        String sku,
        String barcode,
        ProductType productType,
        BigDecimal purchaseCost,
        BigDecimal purchaseCostLast,
        BigDecimal averageCost,
        BigDecimal salePrice,
        boolean inventoryTrackingEnabled,
        String defaultWarehouse,
        UUID warehouseId,
        String warehouseName,
        ProductStatus status,
        String imageUrl,
        /** Puede consumirse en una transformación (sale del inventario). */
        boolean transformationInputEnabled,
        /** Puede obtenerse de una transformación (entra al inventario). */
        boolean transformationOutputEnabled,
        /** Fresco o congelado. Null en lo que no aplica. */
        Conservation conservation,
        /** Precio de oferta. Null si no está en oferta. */
        BigDecimal offerPrice,
        Instant createdAt,
        Instant updatedAt
) {
    public static ProductResponse from(Product p) {
        return new ProductResponse(
                p.getId(),
                p.getName(),
                p.getCategory() != null ? p.getCategory().getId() : null,
                p.getCategory() != null ? p.getCategory().getName() : null,
                p.getSubcategory() != null ? p.getSubcategory().getId() : null,
                p.getSubcategory() != null ? p.getSubcategory().getName() : null,
                p.getUnitOfMeasure(),
                p.getMinimumStock(),
                BigDecimal.ZERO,
                p.getDescription(),
                p.isActive(),
                p.getSku(),
                p.getBarcode(),
                p.getProductType(),
                p.getPurchaseCost(),
                p.getPurchaseCostLast(),
                p.getAverageCost(),
                p.getSalePrice(),
                p.isInventoryTrackingEnabled(),
                p.getDefaultWarehouse(),
                p.getWarehouse() != null ? p.getWarehouse().getId() : null,
                p.getWarehouse() != null ? p.getWarehouse().getName() : p.getDefaultWarehouse(),
                p.getStatus(),
                p.getImageUrl(),
                p.isTransformationInputEnabled(),
                p.isTransformationOutputEnabled(),
                p.getConservation(),
                p.getOfferPrice(),
                p.getCreatedAt(),
                p.getUpdatedAt()
        );
    }
}
