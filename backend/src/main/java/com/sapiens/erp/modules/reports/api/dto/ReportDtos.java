package com.sapiens.erp.modules.reports.api.dto;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/** Contratos de los reportes transversales. Solo lectura. */
public final class ReportDtos {

    private ReportDtos() {}

    /** Un monto con su etiqueta, para los desgloses. */
    public record Rubro(String label, BigDecimal amount) {}

    /**
     * Resumen ejecutivo de un día: qué se vendió, qué costó, qué se gastó y
     * qué quedó. Es la respuesta a «cómo nos fue hoy».
     */
    public record DailySummary(
            LocalDate date,
            // Ventas
            BigDecimal salesTotal,
            long salesCount,
            /** Notas crédito del día: lo que los clientes devolvieron. */
            BigDecimal returnsTotal,
            /** Facturado menos devoluciones: la venta que de verdad quedó. */
            BigDecimal netSales,
            BigDecimal salesCost,
            BigDecimal grossMargin,
            BigDecimal marginPct,
            BigDecimal averageTicket,
            // Dinero que entró y salió
            BigDecimal collected,
            BigDecimal supplierPayments,
            BigDecimal expensesTotal,
            List<Rubro> expensesByCategory,
            // Inventario
            BigDecimal purchasesReceived,
            BigDecimal wasteCost,
            BigDecimal wasteQuantity,
            // Resultado
            BigDecimal netResult
    ) {}

    /** Una línea de la valorización: cuánto hay y cuánto vale a costo. */
    public record ValuationLine(
            UUID productId,
            String productName,
            String sku,
            String unitOfMeasure,
            String categoryName,
            BigDecimal quantity,
            BigDecimal averageCost,
            BigDecimal value
    ) {}

    public record InventoryValuation(
            BigDecimal totalValue,
            BigDecimal totalQuantity,
            int productCount,
            List<ValuationLine> lines
    ) {}

    /** Rentabilidad de un producto en un rango: vendido, costado, margen. */
    public record ProfitabilityLine(
            UUID productId,
            String productName,
            String sku,
            String unitOfMeasure,
            BigDecimal quantitySold,
            BigDecimal revenue,
            BigDecimal cost,
            BigDecimal margin,
            BigDecimal marginPct
    ) {}

    public record ProductProfitability(
            LocalDate from,
            LocalDate to,
            BigDecimal totalRevenue,
            BigDecimal totalCost,
            BigDecimal totalMargin,
            BigDecimal totalMarginPct,
            List<ProfitabilityLine> lines
    ) {}

    /** Producto por debajo de su mínimo, con cuánto falta para reponerlo. */
    public record LowStockLine(
            UUID productId,
            String productName,
            String sku,
            String unitOfMeasure,
            String categoryName,
            BigDecimal currentStock,
            BigDecimal minimumStock,
            BigDecimal missing,
            boolean outOfStock
    ) {}
}
