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

    /** Un punto de la evolución: cómo fue un día dentro del rango pedido. */
    public record DayPoint(
            LocalDate date,
            BigDecimal netSales,
            BigDecimal salesCost,
            BigDecimal grossMargin,
            BigDecimal marginPct,
            long salesCount
    ) {}

    /**
     * Lo mismo que {@link DailySummary} pero de un rango de días, con el
     * desglose diario para ver la evolución.
     *
     * <p>Un día suelto no dice si el negocio va bien: el martes se vende poco
     * y el sábado mucho. Es el rango el que se compara con el anterior.
     */
    public record PeriodSummary(
            LocalDate from,
            LocalDate to,
            int days,
            BigDecimal salesTotal,
            long salesCount,
            BigDecimal returnsTotal,
            BigDecimal netSales,
            BigDecimal salesCost,
            BigDecimal grossMargin,
            BigDecimal marginPct,
            BigDecimal averageTicket,
            /** Venta neta dividida entre los días del rango. */
            BigDecimal dailyAverage,
            BigDecimal collected,
            BigDecimal supplierPayments,
            BigDecimal expensesTotal,
            List<Rubro> expensesByCategory,
            BigDecimal purchasesReceived,
            BigDecimal wasteCost,
            BigDecimal wasteQuantity,
            BigDecimal netResult,
            /** El día a día, para la gráfica y para ver el mejor y el peor. */
            List<DayPoint> breakdown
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

    /**
     * Un producto con su margen configurado: lo que cuesta contra lo que se
     * cobra. No mira ventas — responde «¿está bien puesto el precio?», no
     * «¿cuánto vendí?». Por eso incluye los productos que nunca se han vendido,
     * que son justo donde se esconden los errores de configuración.
     */
    public record ProductMarginLine(
            UUID productId,
            String productName,
            String sku,
            String unitOfMeasure,
            String categoryName,
            String status,
            /** Promedio ponderado de lo realmente pagado; nulo si nunca entró mercancía. */
            BigDecimal cost,
            /** Cierto cuando el costo sale de la ficha porque el producto aún no tiene compras. */
            boolean costFromCatalog,
            BigDecimal salePrice,
            BigDecimal margin,
            BigDecimal marginPct,
            /** LOSS, NO_PRICE, NO_COST, ZERO_MARGIN, LOW_MARGIN u OK. */
            String issue
    ) {}

    public record ProductMargins(
            int productCount,
            int issueCount,
            /** Mediana de los que sí tienen margen calculable, para situar el resto. */
            BigDecimal medianMarginPct,
            List<ProductMarginLine> lines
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
