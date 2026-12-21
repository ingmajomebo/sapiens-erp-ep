package com.sapiens.erp.modules.sales.domain;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface SalesOrderStatusHistoryRepository
        extends JpaRepository<SalesOrderStatusHistory, UUID> {

    List<SalesOrderStatusHistory> findAllBySalesOrderIdOrderByChangedAtAsc(UUID salesOrderId);
}
