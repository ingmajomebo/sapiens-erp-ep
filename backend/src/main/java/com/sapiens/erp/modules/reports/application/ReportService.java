package com.sapiens.erp.modules.reports.application;

import com.sapiens.erp.modules.reports.api.dto.ReportDtos.*;
import jakarta.persistence.EntityManager;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Reportes transversales, solo lectura.
 *
 * <p>Las cifras se agregan en la base, no en el navegador: el panel traía mil
 * facturas y quinientos productos para sumarlos en el cliente, y eso deja de
 * funcionar al año de operación.
 *
 * <p>El costo de lo vendido sale de los lotes que realmente consumió cada
 * salida ({@code movement_lots}), no de un costo promedio: es el costo FIFO
 * exacto de esa venta.
 */
@Service
@RequiredArgsConstructor
public class ReportService {

    private final EntityManager em;

    /** La pescadería está en Colombia; «el día de hoy» no es el día UTC. */
    @Value("${app.business.zone:America/Bogota}")
    private String businessZone;

    private ZoneId zone() {
        return ZoneId.of(businessZone);
    }

    private Instant startOf(LocalDate d) { return d.atStartOfDay(zone()).toInstant(); }
    private Instant endOf(LocalDate d)   { return d.plusDays(1).atStartOfDay(zone()).toInstant(); }

    private static BigDecimal money(Object o) {
        if (o == null) return BigDecimal.ZERO;
        return ((Number) o).doubleValue() == 0
                ? BigDecimal.ZERO
                : new BigDecimal(o.toString()).setScale(2, RoundingMode.HALF_UP);
    }

    private static BigDecimal pct(BigDecimal parte, BigDecimal total) {
        if (total == null || total.signum() == 0) return BigDecimal.ZERO;
        return parte.multiply(BigDecimal.valueOf(100))
                .divide(total, 2, RoundingMode.HALF_UP);
    }

    private Object scalar(String sql, Object... params) {
        var q = em.createNativeQuery(sql);
        for (int i = 0; i < params.length; i++) q.setParameter(i + 1, params[i]);
        return q.getSingleResult();
    }

    @SuppressWarnings("unchecked")
    private List<Object[]> rows(String sql, Object... params) {
        var q = em.createNativeQuery(sql);
        for (int i = 0; i < params.length; i++) q.setParameter(i + 1, params[i]);
        return q.getResultList();
    }

    // ── Resumen ejecutivo del día ─────────────────────────────────────────────

    @Transactional(readOnly = true)
    public DailySummary dailySummary(LocalDate date) {
        PeriodSummary p = periodSummary(date, date);
        return new DailySummary(date,
                p.salesTotal(), p.salesCount(), p.returnsTotal(), p.netSales(), p.salesCost(),
                p.grossMargin(), p.marginPct(), p.averageTicket(),
                p.collected(), p.supplierPayments(), p.expensesTotal(), p.expensesByCategory(),
                p.purchasesReceived(), p.wasteCost(), p.wasteQuantity(), p.netResult());
    }

    /**
     * Lo mismo, de un rango de días, con el desglose diario.
     *
     * <p>Un día suelto no dice si el negocio va bien: el martes se vende poco
     * y el sábado mucho. El resumen del día es este mismo con {@code from} y
     * {@code to} iguales, para no tener dos cuentas que puedan discrepar.
     */
    @Transactional(readOnly = true)
    public PeriodSummary periodSummary(LocalDate from, LocalDate to) {
        if (to.isBefore(from)) { LocalDate x = from; from = to; to = x; }
        Instant desde = startOf(from), hasta = endOf(to);

        Object[] ventas = (Object[]) scalar("""
                SELECT COALESCE(SUM(i.total), 0), COUNT(*)
                FROM sales_invoices i
                WHERE i.deleted_at IS NULL
                  AND i.status <> 'CANCELLED'
                  AND i.issued_at >= ?1 AND i.issued_at < ?2
                """, desde, hasta);
        BigDecimal salesTotal = money(ventas[0]);
        long salesCount = ((Number) ventas[1]).longValue();

        // El costo se fecha por la factura que lo originó, no por cuándo se
        // tecleó el movimiento. Si no, cargar hoy una venta de anteayer deja
        // el ingreso en su día y el costo en este: aquel sale con 100% de
        // margen y este con un margen negativo que nunca ocurrió.
        BigDecimal salesCost = money(scalar("""
                SELECT COALESCE(SUM(ml.quantity * l.purchase_price), 0)
                FROM inventory_movements m
                  JOIN movement_lots ml ON ml.movement_id = m.id
                  JOIN lots l           ON l.id = ml.lot_id
                  JOIN sales_invoices i ON i.id = m.source_id
                WHERE m.source_type = 'SALES_INVOICE'
                  AND i.deleted_at IS NULL
                  AND i.status <> 'CANCELLED'
                  AND i.issued_at >= ?1 AND i.issued_at < ?2
                """, desde, hasta));

        // Devoluciones de clientes: bajan la venta y devuelven su costo al
        // inventario. Solo cuentan las de facturas vivas. La nota crédito de
        // una factura anulada no es una devolución: esa factura ya quedó
        // fuera de las ventas, y restarla además la descontaría dos veces.
        BigDecimal returnsTotal = money(scalar("""
                SELECT COALESCE(SUM(n.total), 0)
                FROM credit_notes n
                  JOIN sales_invoices i ON i.id = n.invoice_id
                WHERE n.deleted_at IS NULL
                  AND i.deleted_at IS NULL
                  AND i.status <> 'CANCELLED'
                  AND n.issued_at >= ?1 AND n.issued_at < ?2
                """, desde, hasta));

        BigDecimal returnedCost = money(scalar("""
                SELECT COALESCE(SUM(m.quantity * COALESCE(m.unit_cost, 0)), 0)
                FROM inventory_movements m
                  JOIN credit_notes n   ON n.id = m.source_id
                  JOIN sales_invoices i ON i.id = n.invoice_id
                WHERE m.source_type = 'CUSTOMER_RETURN'
                  AND n.deleted_at IS NULL
                  AND i.deleted_at IS NULL
                  AND i.status <> 'CANCELLED'
                  AND n.issued_at >= ?1 AND n.issued_at < ?2
                """, desde, hasta));

        Object[] merma = (Object[]) scalar("""
                SELECT COALESCE(SUM(ml.quantity * l.purchase_price), 0),
                       COALESCE(SUM(ml.quantity), 0)
                FROM inventory_movements m
                  JOIN movement_lots ml ON ml.movement_id = m.id
                  JOIN lots l           ON l.id = ml.lot_id
                WHERE m.movement_type = 'WASTE'
                  AND m.created_at >= ?1 AND m.created_at < ?2
                """, desde, hasta);

        BigDecimal compras = money(scalar("""
                SELECT COALESCE(SUM(m.quantity * COALESCE(m.unit_cost, 0)), 0)
                FROM inventory_movements m
                WHERE m.source_type = 'PURCHASE_RECEIPT'
                  AND m.created_at >= ?1 AND m.created_at < ?2
                """, desde, hasta));

        BigDecimal cobrado = money(scalar("""
                SELECT COALESCE(SUM(p.amount), 0)
                FROM sales_invoice_payments p
                WHERE p.deleted_at IS NULL AND p.paid_on BETWEEN ?1 AND ?2
                """, from, to));

        BigDecimal pagosProveedor = money(scalar("""
                SELECT COALESCE(SUM(sp.amount), 0)
                FROM supplier_payments sp
                WHERE sp.payment_date BETWEEN ?1 AND ?2
                """, from, to));

        List<Rubro> gastos = new ArrayList<>();
        BigDecimal gastoTotal = BigDecimal.ZERO;
        for (Object[] r : rows("""
                SELECT e.category, COALESCE(SUM(e.amount), 0)
                FROM expenses e
                WHERE e.deleted_at IS NULL AND e.expense_date BETWEEN ?1 AND ?2
                GROUP BY e.category
                ORDER BY 2 DESC
                """, from, to)) {
            BigDecimal monto = money(r[1]);
            gastos.add(new Rubro((String) r[0], monto));
            gastoTotal = gastoTotal.add(monto);
        }

        // El margen se mide sobre lo que quedó vendido: si el cliente devolvió
        // tres kilos, ni ese ingreso ni ese costo son del día.
        BigDecimal netSales = salesTotal.subtract(returnsTotal);
        BigDecimal netCost = salesCost.subtract(returnedCost).max(BigDecimal.ZERO);
        BigDecimal margen = netSales.subtract(netCost);
        BigDecimal ticket = salesCount == 0 ? BigDecimal.ZERO
                : salesTotal.divide(BigDecimal.valueOf(salesCount), 2, RoundingMode.HALF_UP);

        long dias = ChronoUnit.DAYS.between(from, to) + 1;
        BigDecimal promedioDiario = netSales.divide(BigDecimal.valueOf(dias), 2, RoundingMode.HALF_UP);

        return new PeriodSummary(
                from, to, (int) dias,
                salesTotal, salesCount, returnsTotal, netSales, netCost, margen,
                pct(margen, netSales), ticket, promedioDiario,
                cobrado, pagosProveedor, gastoTotal, gastos,
                compras, money(merma[0]), money(merma[1]),
                margen.subtract(gastoTotal),
                desglosePorDia(desde, hasta)
        );
    }

    /**
     * Venta y costo de cada día del rango, para la gráfica.
     *
     * <p>Una sola consulta en vez de una por día: un mes son 31 resúmenes
     * completos, con sus diez consultas cada uno.
     */
    private List<DayPoint> desglosePorDia(Instant desde, Instant hasta) {
        Map<LocalDate, BigDecimal[]> porDia = new LinkedHashMap<>();
        Map<LocalDate, Long> conteo = new HashMap<>();

        for (Object[] r : rows("""
                SELECT (i.issued_at AT TIME ZONE ?3)::date AS dia,
                       COALESCE(SUM(i.total), 0), COUNT(*)
                FROM sales_invoices i
                WHERE i.deleted_at IS NULL AND i.status <> 'CANCELLED'
                  AND i.issued_at >= ?1 AND i.issued_at < ?2
                GROUP BY 1 ORDER BY 1
                """, desde, hasta, businessZone)) {
            LocalDate dia = ((java.sql.Date) r[0]).toLocalDate();
            porDia.computeIfAbsent(dia, k -> new BigDecimal[]{BigDecimal.ZERO, BigDecimal.ZERO})[0] = money(r[1]);
            conteo.put(dia, ((Number) r[2]).longValue());
        }

        for (Object[] r : rows("""
                SELECT (i.issued_at AT TIME ZONE ?3)::date AS dia,
                       COALESCE(SUM(ml.quantity * l.purchase_price), 0)
                FROM inventory_movements m
                  JOIN movement_lots ml ON ml.movement_id = m.id
                  JOIN lots l           ON l.id = ml.lot_id
                  JOIN sales_invoices i ON i.id = m.source_id
                WHERE m.source_type = 'SALES_INVOICE'
                  AND i.deleted_at IS NULL AND i.status <> 'CANCELLED'
                  AND i.issued_at >= ?1 AND i.issued_at < ?2
                GROUP BY 1 ORDER BY 1
                """, desde, hasta, businessZone)) {
            LocalDate dia = ((java.sql.Date) r[0]).toLocalDate();
            porDia.computeIfAbsent(dia, k -> new BigDecimal[]{BigDecimal.ZERO, BigDecimal.ZERO})[1] = money(r[1]);
        }

        // Las devoluciones del día bajan su venta, igual que en el total.
        for (Object[] r : rows("""
                SELECT (n.issued_at AT TIME ZONE ?3)::date AS dia,
                       COALESCE(SUM(n.total), 0)
                FROM credit_notes n
                  JOIN sales_invoices i ON i.id = n.invoice_id
                WHERE n.deleted_at IS NULL AND i.deleted_at IS NULL
                  AND i.status <> 'CANCELLED'
                  AND n.issued_at >= ?1 AND n.issued_at < ?2
                GROUP BY 1
                """, desde, hasta, businessZone)) {
            LocalDate dia = ((java.sql.Date) r[0]).toLocalDate();
            BigDecimal[] v = porDia.computeIfAbsent(dia, k -> new BigDecimal[]{BigDecimal.ZERO, BigDecimal.ZERO});
            v[0] = v[0].subtract(money(r[1]));
        }

        return porDia.entrySet().stream()
                .sorted(Map.Entry.comparingByKey())
                .map(e -> {
                    BigDecimal venta = e.getValue()[0], costo = e.getValue()[1];
                    BigDecimal m = venta.subtract(costo);
                    return new DayPoint(e.getKey(), venta, costo, m, pct(m, venta),
                            conteo.getOrDefault(e.getKey(), 0L));
                })
                .toList();
    }

    // ── Valorización del inventario ───────────────────────────────────────────

    /**
     * La cantidad es la oficial del sistema (suma de movimientos, ADR-004). El
     * costo unitario es el promedio ponderado de los lotes que quedan; si un
     * producto no tiene lotes vivos se usa su costo de compra de catálogo.
     */
    @Transactional(readOnly = true)
    public InventoryValuation inventoryValuation() {
        List<ValuationLine> lines = new ArrayList<>();
        BigDecimal totalValor = BigDecimal.ZERO, totalCant = BigDecimal.ZERO;

        for (Object[] r : rows("""
                WITH stock AS (
                    SELECT m.product_id,
                           SUM(CASE
                                 WHEN m.movement_type IN ('ENTRY','POSITIVE_ADJUSTMENT') THEN  m.quantity
                                 WHEN m.movement_type IN ('EXIT','WASTE','NEGATIVE_ADJUSTMENT') THEN -m.quantity
                                 ELSE 0 END) AS qty
                    FROM inventory_movements m
                    GROUP BY m.product_id
                ),
                costo AS (
                    SELECT l.product_id,
                           SUM(disp.restante * l.purchase_price) AS valor_lotes,
                           SUM(disp.restante)                    AS cant_lotes
                    FROM lots l
                      JOIN LATERAL (
                        SELECT l.quantity - COALESCE(
                                 (SELECT SUM(ml.quantity) FROM movement_lots ml WHERE ml.lot_id = l.id), 0
                               ) AS restante
                      ) disp ON TRUE
                    WHERE disp.restante > 0
                    GROUP BY l.product_id
                )
                SELECT p.id, p.name, p.sku, p.unit_of_measure, c.name,
                       COALESCE(s.qty, 0),
                       CASE WHEN COALESCE(co.cant_lotes, 0) > 0
                            THEN co.valor_lotes / co.cant_lotes
                            ELSE COALESCE(p.purchase_cost, 0) END
                FROM products p
                  LEFT JOIN categories c ON c.id = p.category_id
                  LEFT JOIN stock s      ON s.product_id = p.id
                  LEFT JOIN costo co     ON co.product_id = p.id
                WHERE p.deleted_at IS NULL
                  AND p.inventory_tracking_enabled = TRUE
                  AND COALESCE(s.qty, 0) > 0
                ORDER BY p.name
                """)) {
            BigDecimal cant = money(r[5]);
            BigDecimal costo = money(r[6]);
            BigDecimal valor = cant.multiply(costo).setScale(2, RoundingMode.HALF_UP);
            lines.add(new ValuationLine((UUID) r[0], (String) r[1], (String) r[2],
                    (String) r[3], (String) r[4], cant, costo, valor));
            totalValor = totalValor.add(valor);
            totalCant = totalCant.add(cant);
        }
        return new InventoryValuation(totalValor, totalCant, lines.size(), lines);
    }

    // ── Rentabilidad por producto ─────────────────────────────────────────────

    @Transactional(readOnly = true)
    public ProductProfitability productProfitability(LocalDate from, LocalDate to) {
        Instant desde = startOf(from), hasta = endOf(to);
        List<ProfitabilityLine> lines = new ArrayList<>();
        BigDecimal tIngreso = BigDecimal.ZERO, tCosto = BigDecimal.ZERO;

        for (Object[] r : rows("""
                WITH vendido AS (
                    SELECT il.product_id,
                           SUM(il.quantity)   AS cantidad,
                           SUM(il.line_total) AS ingreso
                    FROM sales_invoice_lines il
                      JOIN sales_invoices i ON i.id = il.invoice_id
                    WHERE il.deleted_at IS NULL
                      AND i.deleted_at IS NULL
                      AND i.status <> 'CANCELLED'
                      AND i.issued_at >= ?1 AND i.issued_at < ?2
                    GROUP BY il.product_id
                ),
                -- El costo se fecha por la factura, igual que su ingreso: si no,
                -- una venta cargada días después saldría sin costo en su día.
                costeado AS (
                    SELECT m.product_id,
                           SUM(ml.quantity * l.purchase_price) AS costo
                    FROM inventory_movements m
                      JOIN movement_lots ml ON ml.movement_id = m.id
                      JOIN lots l           ON l.id = ml.lot_id
                      JOIN sales_invoices i ON i.id = m.source_id
                    WHERE m.source_type = 'SALES_INVOICE'
                      AND i.deleted_at IS NULL
                      AND i.status <> 'CANCELLED'
                      AND i.issued_at >= ?1 AND i.issued_at < ?2
                    GROUP BY m.product_id
                ),
                -- Lo devuelto por clientes no se vendió: ni su ingreso ni su
                -- costo cuentan. Solo las devoluciones de facturas vivas: la
                -- nota de una factura anulada ya salió con su factura.
                devuelto AS (
                    SELECT nl.product_id,
                           SUM(nl.quantity)   AS cantidad,
                           SUM(nl.line_total) AS ingreso
                    FROM credit_note_lines nl
                      JOIN credit_notes n   ON n.id = nl.credit_note_id
                      JOIN sales_invoices i ON i.id = n.invoice_id
                    WHERE n.deleted_at IS NULL
                      AND i.deleted_at IS NULL
                      AND i.status <> 'CANCELLED'
                      AND n.issued_at >= ?1 AND n.issued_at < ?2
                    GROUP BY nl.product_id
                ),
                devuelto_costo AS (
                    SELECT m.product_id,
                           SUM(m.quantity * COALESCE(m.unit_cost, 0)) AS costo
                    FROM inventory_movements m
                      JOIN credit_notes n   ON n.id = m.source_id
                      JOIN sales_invoices i ON i.id = n.invoice_id
                    WHERE m.source_type = 'CUSTOMER_RETURN'
                      AND n.deleted_at IS NULL
                      AND i.deleted_at IS NULL
                      AND i.status <> 'CANCELLED'
                      AND n.issued_at >= ?1 AND n.issued_at < ?2
                    GROUP BY m.product_id
                )
                SELECT p.id, p.name, p.sku, p.unit_of_measure,
                       COALESCE(v.cantidad, 0) - COALESCE(d.cantidad, 0),
                       COALESCE(v.ingreso, 0)  - COALESCE(d.ingreso, 0),
                       GREATEST(COALESCE(c.costo, 0) - COALESCE(dc.costo, 0), 0)
                FROM vendido v
                  JOIN products p ON p.id = v.product_id
                  LEFT JOIN costeado c       ON c.product_id  = v.product_id
                  LEFT JOIN devuelto d       ON d.product_id  = v.product_id
                  LEFT JOIN devuelto_costo dc ON dc.product_id = v.product_id
                ORDER BY (COALESCE(v.ingreso, 0) - COALESCE(d.ingreso, 0))
                       - GREATEST(COALESCE(c.costo, 0) - COALESCE(dc.costo, 0), 0) DESC
                """, desde, hasta)) {
            BigDecimal ingreso = money(r[5]), costo = money(r[6]);
            BigDecimal margen = ingreso.subtract(costo);
            lines.add(new ProfitabilityLine((UUID) r[0], (String) r[1], (String) r[2], (String) r[3],
                    money(r[4]), ingreso, costo, margen, pct(margen, ingreso)));
            tIngreso = tIngreso.add(ingreso);
            tCosto = tCosto.add(costo);
        }
        BigDecimal tMargen = tIngreso.subtract(tCosto);
        return new ProductProfitability(from, to, tIngreso, tCosto, tMargen, pct(tMargen, tIngreso), lines);
    }

    // ── Margen configurado de cada producto ───────────────────────────────────

    /** Por debajo de esto el producto deja tan poco que conviene revisarlo. */
    private static final BigDecimal LOW_MARGIN_THRESHOLD = new BigDecimal("15");

    /**
     * Qué margen deja cada producto tal como está configurado hoy.
     *
     * <p>No mira ventas a propósito. Un producto con el precio mal puesto que
     * nunca se ha vendido no sale en ningún reporte de rentabilidad, y es
     * precisamente el que hay que encontrar antes de que se venda.
     *
     * <p>El costo es el promedio ponderado de lo realmente pagado. Cuando el
     * producto todavía no tiene compras no hay promedio, y entonces se usa el
     * de la ficha avisando que viene de ahí: decir «sin costo» cuando la ficha
     * sí lo trae escondería el dato, y usarlo callando lo haría pasar por real.
     */
    @Transactional(readOnly = true)
    public ProductMargins productMargins() {
        List<ProductMarginLine> lines = new ArrayList<>();
        List<BigDecimal> calculables = new ArrayList<>();
        int conProblema = 0;

        for (Object[] r : rows("""
                SELECT p.id, p.name, p.sku, p.unit_of_measure,
                       COALESCE(c.name, 'Sin categoría'), p.status,
                       p.average_cost, p.purchase_cost, p.sale_price,
                       p.purchase_cost_last
                FROM products p
                  LEFT JOIN categories c ON c.id = p.category_id
                WHERE p.deleted_at IS NULL
                """)) {
            BigDecimal promedio = r[6] != null ? new BigDecimal(r[6].toString()) : null;
            BigDecimal ficha    = r[7] != null ? new BigDecimal(r[7].toString()) : null;
            BigDecimal precio   = r[8] != null ? new BigDecimal(r[8].toString()) : null;

            // Nunca entró mercancía con costo: entonces el promedio, si lo
            // hay, es el que alguien escribió en la ficha, no uno calculado.
            // Mirar el promedio no sirve para distinguirlo, porque escribir
            // el costo a mano también lo fija.
            boolean sinCompras = r[9] == null;
            BigDecimal costo = promedio != null && promedio.signum() != 0 ? promedio : ficha;
            if (costo != null && costo.signum() == 0) costo = null;

            BigDecimal margen = null, margenPct = null;
            if (precio != null && precio.signum() > 0 && costo != null) {
                margen = precio.subtract(costo);
                margenPct = pct(margen, precio);
                calculables.add(margenPct);
            }

            String issue;
            if (precio == null || precio.signum() <= 0)                 issue = "NO_PRICE";
            else if (costo == null)                                     issue = "NO_COST";
            else if (precio.compareTo(costo) < 0)                       issue = "LOSS";
            else if (precio.compareTo(costo) == 0)                      issue = "ZERO_MARGIN";
            else if (margenPct.compareTo(LOW_MARGIN_THRESHOLD) < 0)     issue = "LOW_MARGIN";
            else                                                        issue = "OK";
            if (!"OK".equals(issue)) conProblema++;

            lines.add(new ProductMarginLine(
                    (UUID) r[0], (String) r[1], (String) r[2], (String) r[3],
                    (String) r[4], String.valueOf(r[5]),
                    costo, costo != null && sinCompras,
                    precio, margen, margenPct, issue));
        }

        lines.sort(Comparator
                .comparingInt((ProductMarginLine l) -> severity(l.issue()))
                .thenComparing(l -> l.marginPct() != null ? l.marginPct() : BigDecimal.ZERO)
                .thenComparing(ProductMarginLine::productName, String.CASE_INSENSITIVE_ORDER));

        return new ProductMargins(lines.size(), conProblema, median(calculables), lines);
    }

    /** Lo que más duele primero: perder plata, luego no poder cobrar, luego no saber. */
    private static int severity(String issue) {
        return switch (issue) {
            case "LOSS"        -> 0;
            case "NO_PRICE"    -> 1;
            case "NO_COST"     -> 2;
            case "ZERO_MARGIN" -> 3;
            case "LOW_MARGIN"  -> 4;
            default            -> 5;
        };
    }

    private static BigDecimal median(List<BigDecimal> valores) {
        if (valores.isEmpty()) return BigDecimal.ZERO;
        List<BigDecimal> orden = new ArrayList<>(valores);
        orden.sort(Comparator.naturalOrder());
        int n = orden.size(), mitad = n / 2;
        return n % 2 == 1
                ? orden.get(mitad)
                : orden.get(mitad - 1).add(orden.get(mitad))
                       .divide(BigDecimal.valueOf(2), 2, RoundingMode.HALF_UP);
    }

    // ── Productos bajo el mínimo ──────────────────────────────────────────────

    @Transactional(readOnly = true)
    public List<LowStockLine> lowStock() {
        List<LowStockLine> lines = new ArrayList<>();
        for (Object[] r : rows("""
                WITH stock AS (
                    SELECT m.product_id,
                           SUM(CASE
                                 WHEN m.movement_type IN ('ENTRY','POSITIVE_ADJUSTMENT') THEN  m.quantity
                                 WHEN m.movement_type IN ('EXIT','WASTE','NEGATIVE_ADJUSTMENT') THEN -m.quantity
                                 ELSE 0 END) AS qty
                    FROM inventory_movements m
                    GROUP BY m.product_id
                )
                SELECT p.id, p.name, p.sku, p.unit_of_measure, c.name,
                       COALESCE(s.qty, 0), p.minimum_stock
                FROM products p
                  LEFT JOIN categories c ON c.id = p.category_id
                  LEFT JOIN stock s      ON s.product_id = p.id
                WHERE p.deleted_at IS NULL
                  AND p.active = TRUE
                  AND p.inventory_tracking_enabled = TRUE
                  AND p.minimum_stock > 0
                  AND COALESCE(s.qty, 0) < p.minimum_stock
                ORDER BY (COALESCE(s.qty, 0) / NULLIF(p.minimum_stock, 0)) ASC, p.name
                """)) {
            BigDecimal actual = money(r[5]), minimo = money(r[6]);
            lines.add(new LowStockLine((UUID) r[0], (String) r[1], (String) r[2], (String) r[3], (String) r[4],
                    actual, minimo, minimo.subtract(actual), actual.signum() <= 0));
        }
        return lines;
    }
}
