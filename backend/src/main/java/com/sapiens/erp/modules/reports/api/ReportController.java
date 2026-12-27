package com.sapiens.erp.modules.reports.api;

import com.sapiens.erp.modules.reports.api.dto.ReportDtos.*;
import com.sapiens.erp.modules.reports.application.ReportService;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.List;

/** Reportes transversales. Solo lectura: ninguno de estos endpoints escribe. */
@RestController
@RequestMapping("/api/v1/reports")
@RequiredArgsConstructor
public class ReportController {

    private final ReportService reportService;

    /** Cómo nos fue hoy: ventas, costo, margen, gastos y resultado. */
    @GetMapping("/daily-summary")
    @PreAuthorize("hasAuthority('REPORTS_VIEW')")
    public DailySummary dailySummary(
            @RequestParam(required = false)
            @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date) {
        return reportService.dailySummary(date != null ? date : LocalDate.now());
    }

    /** Lo mismo de un rango de días, con el día a día para ver la evolución. */
    @GetMapping("/period-summary")
    @PreAuthorize("hasAuthority('REPORTS_VIEW')")
    public PeriodSummary periodSummary(
            @RequestParam(required = false)
            @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false)
            @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
        LocalDate hasta = to != null ? to : LocalDate.now();
        return reportService.periodSummary(from != null ? from : hasta, hasta);
    }

    /** Cuánto vale el inventario a costo, producto por producto. */
    @GetMapping("/inventory-valuation")
    @PreAuthorize("hasAuthority('REPORTS_VIEW')")
    public InventoryValuation inventoryValuation() {
        return reportService.inventoryValuation();
    }

    /** Qué producto deja margen y cuál no, en un rango de fechas. */
    @GetMapping("/product-profitability")
    @PreAuthorize("hasAuthority('REPORTS_VIEW')")
    public ProductProfitability productProfitability(
            @RequestParam(required = false)
            @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false)
            @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
        LocalDate hasta = to != null ? to : LocalDate.now();
        LocalDate desde = from != null ? from : hasta.minusDays(29);
        return reportService.productProfitability(desde, hasta);
    }

    /** Qué margen deja cada producto tal como está configurado, se venda o no. */
    @GetMapping("/product-margins")
    @PreAuthorize("hasAuthority('REPORTS_VIEW')")
    public ProductMargins productMargins() {
        return reportService.productMargins();
    }

    /** Lo que está por debajo del mínimo y cuánto falta para reponerlo. */
    @GetMapping("/low-stock")
    @PreAuthorize("hasAuthority('INVENTORY_VIEW')")
    public List<LowStockLine> lowStock() {
        return reportService.lowStock();
    }
}
