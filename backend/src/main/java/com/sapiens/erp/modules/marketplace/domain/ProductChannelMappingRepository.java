package com.sapiens.erp.modules.marketplace.domain;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface ProductChannelMappingRepository extends JpaRepository<ProductChannelMapping, UUID> {

    Optional<ProductChannelMapping> findByPlatformAndExternalSkuAndDeletedAtIsNull(
            MarketplacePlatform platform, String externalSku);

    List<ProductChannelMapping> findByDeletedAtIsNullOrderByPlatformAscExternalSkuAsc();

    Optional<ProductChannelMapping> findByIdAndDeletedAtIsNull(UUID id);
}
