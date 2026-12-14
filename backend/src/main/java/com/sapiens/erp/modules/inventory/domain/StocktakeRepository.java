package com.sapiens.erp.modules.inventory.domain;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface StocktakeRepository extends JpaRepository<Stocktake, UUID> {

    List<Stocktake> findAllByDeletedAtIsNullOrderByCountDateDescCreatedAtDesc();

    Optional<Stocktake> findByIdAndDeletedAtIsNull(UUID id);

    @Query(value = "SELECT COALESCE(MAX(CAST(SUBSTRING(stocktake_number FROM 4) AS INTEGER)), 0) + 1"
                 + " FROM stocktakes", nativeQuery = true)
    int nextNumber();
}
