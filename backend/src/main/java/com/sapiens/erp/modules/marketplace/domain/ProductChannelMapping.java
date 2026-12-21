package com.sapiens.erp.modules.marketplace.domain;

import com.sapiens.erp.modules.catalog.domain.Product;
import com.sapiens.erp.shared.domain.AuditableEntity;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.util.UUID;

/**
 * Equivalencia entre el código de un producto en la plataforma y el producto
 * del ERP.
 *
 * <p>Sin esto no hay integración: la plataforma manda su propio identificador y
 * no hay ninguna razón para que coincida con el SKU de la casa. Se deja como
 * tabla y no como campo del producto porque el mismo producto puede tener un
 * código distinto en cada plataforma.
 */
@Entity
@Table(name = "marketplace_product_mappings")
@Getter
@Setter
@NoArgsConstructor
public class ProductChannelMapping extends AuditableEntity {

    @Id
    private UUID id;

    @Enumerated(EnumType.STRING)
    @Column(length = 20, nullable = false)
    private MarketplacePlatform platform;

    @Column(name = "external_sku", length = 120, nullable = false)
    private String externalSku;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "product_id", nullable = false)
    private Product product;

    public static ProductChannelMapping of(MarketplacePlatform platform, String externalSku, Product product) {
        ProductChannelMapping m = new ProductChannelMapping();
        m.id = UUID.randomUUID();
        m.platform = platform;
        m.externalSku = externalSku.trim();
        m.product = product;
        return m;
    }
}
