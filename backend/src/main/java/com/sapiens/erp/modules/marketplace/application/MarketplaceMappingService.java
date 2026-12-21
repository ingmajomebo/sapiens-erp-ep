package com.sapiens.erp.modules.marketplace.application;

import com.sapiens.erp.modules.catalog.domain.Product;
import com.sapiens.erp.modules.catalog.domain.ProductRepository;
import com.sapiens.erp.modules.marketplace.api.dto.MarketplaceDtos.MappingResponse;
import com.sapiens.erp.modules.marketplace.domain.*;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.UUID;

/**
 * Equivalencias entre el código de un producto en la plataforma y el del ERP.
 *
 * <p>Es la tabla que hace posible todo lo demás. Sin una equivalencia el pedido
 * entra igual, pero queda fallido hasta que alguien la cree: es preferible un
 * pedido parado y visible a una venta silenciosa del producto equivocado.
 */
@Service
@RequiredArgsConstructor
public class MarketplaceMappingService {

    private final ProductChannelMappingRepository repository;
    private final ProductRepository productRepository;

    /**
     * Lo que ve la pantalla, armado dentro de la transacción.
     *
     * <p>El DTO lee el nombre y el SKU del producto, que es una referencia
     * perezosa. Armarlo en el controlador reventaba con
     * {@code LazyInitializationException}.
     */
    @Transactional(readOnly = true)
    public List<MappingResponse> listView() {
        return repository.findByDeletedAtIsNullOrderByPlatformAscExternalSkuAsc()
                .stream().map(MappingResponse::from).toList();
    }

    @Transactional
    public MappingResponse save(MarketplacePlatform platform, String externalSku, UUID productId) {
        if (externalSku == null || externalSku.isBlank()) {
            throw new IllegalArgumentException("El código del producto en la plataforma es obligatorio");
        }
        Product product = productRepository.findByIdAndDeletedAtIsNull(productId)
                .orElseThrow(() -> new IllegalArgumentException("Producto no encontrado: " + productId));

        // Reapuntar la equivalencia existente en vez de crear otra: el índice
        // único lo impediría, y además perdería el histórico de a qué apuntaba.
        ProductChannelMapping guardada = repository
                .findByPlatformAndExternalSkuAndDeletedAtIsNull(platform, externalSku.trim())
                .map(existing -> {
                    existing.setProduct(product);
                    return repository.save(existing);
                })
                .orElseGet(() -> repository.save(
                        ProductChannelMapping.of(platform, externalSku, product)));
        return MappingResponse.from(guardada);
    }

    @Transactional
    public void delete(UUID id) {
        repository.findByIdAndDeletedAtIsNull(id).ifPresent(m -> {
            m.softDelete();
            repository.save(m);
        });
    }
}
