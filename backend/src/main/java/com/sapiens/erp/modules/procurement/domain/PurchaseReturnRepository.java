package com.sapiens.erp.modules.procurement.domain;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface PurchaseReturnRepository extends JpaRepository<PurchaseReturn, UUID> {

    List<PurchaseReturn> findAllByDeletedAtIsNullOrderByReturnDateDescCreatedAtDesc();

    Optional<PurchaseReturn> findByIdAndDeletedAtIsNull(UUID id);

    @Query(value = "SELECT COALESCE(MAX(CAST(SUBSTRING(return_number FROM 5) AS INTEGER)), 0) + 1"
                 + " FROM purchase_returns", nativeQuery = true)
    int nextNumber();
}
