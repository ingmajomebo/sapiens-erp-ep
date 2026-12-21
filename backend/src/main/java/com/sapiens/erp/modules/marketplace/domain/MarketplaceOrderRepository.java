package com.sapiens.erp.modules.marketplace.domain;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface MarketplaceOrderRepository extends JpaRepository<MarketplaceOrder, UUID> {

    /** La consulta que hace idempotente la recepción: si ya está, no se vuelve a crear. */
    Optional<MarketplaceOrder> findByPlatformAndExternalId(MarketplacePlatform platform, String externalId);

    Optional<MarketplaceOrder> findByIdAndDeletedAtIsNull(UUID id);

    @Query("""
            SELECT o FROM MarketplaceOrder o
            WHERE o.deletedAt IS NULL
              AND (:platform IS NULL OR o.platform = :platform)
              AND (:status   IS NULL OR o.status   = :status)
            ORDER BY o.createdAt DESC
            """)
    List<MarketplaceOrder> findFiltered(@Param("platform") MarketplacePlatform platform,
                                        @Param("status") MarketplaceOrderStatus status);

    /** Pendientes de responder, lo primero que debe ver quien atiende. */
    @Query("""
            SELECT COUNT(o) FROM MarketplaceOrder o
            WHERE o.deletedAt IS NULL AND o.status IN ('RECEIVED', 'FAILED')
            """)
    long countAwaitingAnswer();
}
