package com.sapiens.erp.modules.procurement.domain;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface SupplierRepository extends JpaRepository<Supplier, UUID> {
    List<Supplier> findAllByDeletedAtIsNullOrderByNameAsc();
    boolean existsByNameIgnoreCaseAndDeletedAtIsNull(String name);
    boolean existsByNameIgnoreCaseAndIdNotAndDeletedAtIsNull(String name, UUID id);
    boolean existsByTaxIdIgnoreCaseAndDeletedAtIsNull(String taxId);
    boolean existsByTaxIdIgnoreCaseAndIdNotAndDeletedAtIsNull(String taxId, UUID id);
}
