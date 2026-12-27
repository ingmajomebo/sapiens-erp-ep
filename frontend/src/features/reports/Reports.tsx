import React, { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  reportsApi, type PeriodSummaryDto, type InventoryValuationDto,
  type ProductProfitabilityDto, type LowStockLineDto,
  type ProductMarginLineDto,
} from './api/reportsApi'
import {
  Card, CardHeader, KpiCard, GhostBtn, tableStyle, thStyle, tdStyle,
  StatusChip, TableToolbar, CountPill, EmptyState, SortableTh, Select,
} from '../../shared/helpers'
import { useSort, compareBy } from '../../shared/kit'
import { formatCOP } from '../../shared/currency'
import { fechaLocalISO } from '../../shared/fechas'

// ── Apoyo ────────────────────────────────────────────────────────────────────

const UNIDAD: Record<string, string> = {
  KG: 'kg', LB: 'lb', UNIT: 'und', PACKAGE: 'paq', LITER: 'L',
}

const GASTO_LABEL: Record<string, string> = {
  SUPPLIES: 'Insumos', UTILITIES: 'Servicios', SALARIES: 'Sueldos', RENT: 'Alquiler',
  MAINTENANCE: 'Mantenimiento', TRANSPORT: 'Transporte', CLEANING: 'Limpieza',
  TAXES: 'Impuestos', INSURANCE: 'Seguros', PACKAGING: 'Embalaje', OTHER: 'Otros',
}

function cantidad(n: number, unidad: string) {
  const limpio = Number(n).toLocaleString('es-CO', { maximumFractionDigits: 3 })
  return `${limpio} ${UNIDAD[unidad] ?? unidad.toLowerCase()}`
}

/** Verde si deja plata, rojo si la quita. El cero es neutro, no «malo». */
function colorDeResultado(valor: number) {
  if (valor > 0) return 'var(--pos)'
  if (valor < 0) return 'var(--neg)'
  return 'var(--text)'
}

const PESTANAS = [
  { id: 'dia',   label: 'Cómo nos fue' },
  { id: 'valor', label: 'Valor del inventario' },
  { id: 'rent',  label: 'Rentabilidad' },
  { id: 'marg',  label: 'Márgenes por producto' },
  { id: 'bajo',  label: 'Bajo mínimo' },
] as const
type Pestana = typeof PESTANAS[number]['id']

const inputFecha: React.CSSProperties = {
  padding: '7px 10px', borderRadius: 8, border: '1px solid var(--border)',
  background: 'var(--surface)', color: 'var(--text)', fontSize: 13,
}

const vacio: React.CSSProperties = {
  padding: '32px 20px', textAlign: 'center', color: 'var(--muted)', fontSize: 13.5,
}

// ── Cómo nos fue: un día o un rango ──────────────────────────────────────────

/** Atajos de rango. Un día suelto no dice si el negocio va bien. */
const RANGOS = [
  { id: 'hoy',    label: 'Hoy' },
  { id: 'ayer',   label: 'Ayer' },
  { id: 'sem',    label: '7 días' },
  { id: 'mes',    label: 'Este mes' },
] as const
type RangoId = typeof RANGOS[number]['id'] | 'libre'

function rangoDe(id: RangoId, desde: string, hasta: string): [string, string] {
  const hoy = new Date()
  const iso = (d: Date) => fechaLocalISO(d)
  const menos = (n: number) => { const d = new Date(hoy); d.setDate(d.getDate() - n); return d }
  switch (id) {
    case 'hoy':  return [iso(hoy), iso(hoy)]
    case 'ayer': return [iso(menos(1)), iso(menos(1))]
    case 'sem':  return [iso(menos(6)), iso(hoy)]
    case 'mes':  return [iso(new Date(hoy.getFullYear(), hoy.getMonth(), 1)), iso(hoy)]
    default:     return [desde, hasta]
  }
}

function ResumenDelDia() {
  const [rango, setRango] = useState<RangoId>('hoy')
  const [desde, setDesde] = useState(() => fechaLocalISO())
  const [hasta, setHasta] = useState(() => fechaLocalISO())
  const [from, to] = rangoDe(rango, desde, hasta)

  const { data, isLoading } = useQuery({
    queryKey: ['reports', 'period-summary', from, to],
    queryFn: () => reportsApi.periodSummary(from, to),
  })

  const d: PeriodSummaryDto | undefined = data
  const esUnDia = from === to
  const hoy = fechaLocalISO()

  const elegirLibre = (nuevoDesde: string, nuevoHasta: string) => {
    setDesde(nuevoDesde); setHasta(nuevoHasta); setRango('libre')
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <Card>
        <CardHeader
          title="Cómo nos fue"
          subtitle={esUnDia ? undefined : `${d?.days ?? 0} días · ${from} a ${to}`}
          action={
            <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
              {RANGOS.map(r => (
                <GhostBtn
                  key={r.id}
                  onClick={() => setRango(r.id)}
                  style={rango === r.id
                    ? { background: 'var(--accent-weak)', color: 'var(--accent-text)', borderColor: 'var(--accent-line)' }
                    : undefined}
                >
                  {r.label}
                </GhostBtn>
              ))}
              <input
                type="date" value={from} max={to}
                onChange={e => elegirLibre(e.target.value, to)}
                style={inputFecha} aria-label="Desde"
              />
              <span style={{ color: 'var(--muted)', fontSize: 13 }}>a</span>
              <input
                type="date" value={to} min={from} max={hoy}
                onChange={e => elegirLibre(from, e.target.value)}
                style={inputFecha} aria-label="Hasta"
              />
            </div>
          }
        />
        {isLoading && <div style={vacio}>Calculando…</div>}
        {d && (
          <div style={{ padding: '4px 20px 20px' }}>
            <div style={{
              display: 'grid', gap: 12,
              gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))',
            }}>
              <KpiCard
                label="Venta neta"
                value={formatCOP(d.netSales)}
                sub={d.returnsTotal > 0
                  ? `${formatCOP(d.salesTotal)} facturado − ${formatCOP(d.returnsTotal)} devuelto`
                  : `${d.salesCount} ${d.salesCount === 1 ? 'factura' : 'facturas'}`}
              />
              <KpiCard
                label="Costo de lo vendido"
                value={formatCOP(d.salesCost)}
                sub="lo que costó la mercancía"
              />
              <KpiCard
                label="Margen bruto"
                value={formatCOP(d.grossMargin)}
                color={colorDeResultado(d.grossMargin)}
                trend={`${d.marginPct}%`}
                trendPositive={d.grossMargin >= 0}
                sub="venta neta menos su costo"
              />
              <KpiCard
                label={esUnDia ? 'Resultado del día' : 'Resultado del periodo'}
                value={formatCOP(d.netResult)}
                color={colorDeResultado(d.netResult)}
                sub="margen bruto menos gastos"
              />
              {!esUnDia && (
                <KpiCard
                  label="Promedio diario"
                  value={formatCOP(d.dailyAverage)}
                  sub={`venta neta repartida en ${d.days} días`}
                />
              )}
            </div>
          </div>
        )}
      </Card>

      {d && (
        <div style={{
          display: 'grid', gap: 16,
          gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
        }}>
          <Card>
            <CardHeader title="Movimiento de plata" />
            <div style={{ padding: '0 20px 18px' }}>
              <Fila label="Cobrado a clientes" valor={d.collected} />
              <Fila label="Pagado a proveedores" valor={-d.supplierPayments} />
              <Fila label={esUnDia ? 'Gastos del día' : 'Gastos del periodo'} valor={-d.expensesTotal} />
              <Fila label="Ticket promedio" valor={d.averageTicket} neutro />
            </div>
          </Card>

          <Card>
            <CardHeader title="Movimiento de mercancía" />
            <div style={{ padding: '0 20px 18px' }}>
              <Fila label="Compras recibidas" valor={d.purchasesReceived} neutro />
              <Fila label="Devoluciones de clientes" valor={-d.returnsTotal} />
              <Fila
                label="Mermas"
                valor={-d.wasteCost}
                nota={d.wasteQuantity > 0 ? `${d.wasteQuantity} unidades` : undefined}
              />
            </div>
          </Card>
        </div>
      )}

      {d && !esUnDia && (
        <Card>
          <CardHeader title="Día a día" subtitle="solo aparecen los días con ventas" />
          {d.breakdown.length === 0
            ? <EmptyState title="Sin ventas en el periodo" hint="Prueba con otro rango de fechas." />
            : (
              <table className="erp-table" style={tableStyle}>
                <thead>
                  <tr>
                    <th style={thStyle}>Día</th>
                    <th style={{ ...thStyle, textAlign: 'right' }}>Facturas</th>
                    <th style={{ ...thStyle, textAlign: 'right' }}>Venta neta</th>
                    <th style={{ ...thStyle, textAlign: 'right' }}>Costo</th>
                    <th style={{ ...thStyle, textAlign: 'right' }}>Margen</th>
                    <th style={{ ...thStyle, textAlign: 'right' }}>%</th>
                  </tr>
                </thead>
                <tbody>
                  {d.breakdown.map(p => (
                    <tr key={p.date}>
                      <td style={tdStyle}>{p.date}</td>
                      <td className="num" style={{ ...tdStyle, textAlign: 'right' }}>{p.salesCount}</td>
                      <td className="num" style={{ ...tdStyle, textAlign: 'right' }}>{formatCOP(p.netSales)}</td>
                      <td className="num" style={{ ...tdStyle, textAlign: 'right' }}>{formatCOP(p.salesCost)}</td>
                      <td className="num" style={{
                        ...tdStyle, textAlign: 'right', color: colorDeResultado(p.grossMargin),
                      }}>
                        {formatCOP(p.grossMargin)}
                      </td>
                      <td className="num" style={{ ...tdStyle, textAlign: 'right' }}>{p.marginPct}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
        </Card>
      )}

      {d && d.expensesByCategory.length > 0 && (
        <Card>
          <CardHeader title="Gastos por categoría" />
          <table className="erp-table" style={tableStyle}>
            <thead>
              <tr>
                <th style={thStyle}>Categoría</th>
                <th style={{ ...thStyle, textAlign: 'right' }}>Monto</th>
              </tr>
            </thead>
            <tbody>
              {d.expensesByCategory.map(r => (
                <tr key={r.label}>
                  <td style={tdStyle}>{GASTO_LABEL[r.label] ?? r.label}</td>
                  <td className="num" style={{ ...tdStyle, textAlign: 'right' }}>
                    {formatCOP(r.amount)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  )
}

function Fila({ label, valor, nota, neutro }: {
  label: string; valor: number; nota?: string; neutro?: boolean
}) {
  return (
    <div style={{
      display: 'flex', justifyContent: 'space-between', alignItems: 'baseline',
      padding: '9px 0', borderBottom: '1px solid var(--line)', gap: 12,
    }}>
      <span style={{ fontSize: 13.5, color: 'var(--text-2)' }}>
        {label}
        {nota && <span style={{ fontSize: 12, color: 'var(--muted)' }}> · {nota}</span>}
      </span>
      <span style={{
        fontSize: 14, fontWeight: 600, fontVariantNumeric: 'tabular-nums',
        color: neutro ? 'var(--text)' : colorDeResultado(valor),
      }}>
        {formatCOP(Math.abs(valor))}
      </span>
    </div>
  )
}

// ── Valor del inventario ─────────────────────────────────────────────────────

function ValorDelInventario() {
  const { data, isLoading } = useQuery({
    queryKey: ['reports', 'inventory-valuation'],
    queryFn: reportsApi.inventoryValuation,
  })
  const v: InventoryValuationDto | undefined = data

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div style={{
        display: 'grid', gap: 12,
        gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
      }}>
        <KpiCard label="Valor total a costo" value={formatCOP(v?.totalValue ?? 0)}
                 sub="lo que vale la mercancía que hay" />
        <KpiCard label="Productos con existencia" value={String(v?.productCount ?? 0)} />
      </div>

      <Card>
        <CardHeader title="Detalle por producto" />
        {isLoading && <div style={vacio}>Calculando…</div>}
        {v && v.lines.length === 0 && <div style={vacio}>No hay existencias para valorizar.</div>}
        {v && v.lines.length > 0 && (
          <table className="erp-table" style={tableStyle}>
            <thead>
              <tr>
                <th style={thStyle}>Producto</th>
                <th style={thStyle}>Categoría</th>
                <th style={{ ...thStyle, textAlign: 'right' }}>Existencia</th>
                <th style={{ ...thStyle, textAlign: 'right' }}>Costo unitario</th>
                <th style={{ ...thStyle, textAlign: 'right' }}>Valor</th>
              </tr>
            </thead>
            <tbody>
              {v.lines.map(l => (
                <tr key={l.productId}>
                  <td style={tdStyle}>
                    {l.productName}
                    {l.sku && <span style={{ color: 'var(--muted)', fontSize: 12 }}> · {l.sku}</span>}
                  </td>
                  <td style={{ ...tdStyle, color: 'var(--text-2)' }}>{l.categoryName ?? '—'}</td>
                  <td style={{ ...tdStyle, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>
                    {cantidad(l.quantity, l.unitOfMeasure)}
                  </td>
                  <td style={{ ...tdStyle, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>
                    {formatCOP(l.averageCost)}
                  </td>
                  <td style={{ ...tdStyle, textAlign: 'right', fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>
                    {formatCOP(l.value)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </div>
  )
}

// ── Rentabilidad ─────────────────────────────────────────────────────────────

function Rentabilidad() {
  const hoy = fechaLocalISO()
  // La fecha se calcula dentro del inicializador: en el cuerpo del componente
  // se recalcularía en cada render, y eso es justo lo que useState evita.
  const [desde, setDesde] = useState(() => fechaLocalISO(new Date(Date.now() - 29 * 86400000)))
  const [hasta, setHasta] = useState(hoy)

  const { data, isLoading } = useQuery({
    queryKey: ['reports', 'profitability', desde, hasta],
    queryFn: () => reportsApi.productProfitability(desde, hasta),
  })
  const r: ProductProfitabilityDto | undefined = data

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <Card>
        <CardHeader
          title="Qué deja margen"
          action={
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <input type="date" value={desde} max={hasta} style={inputFecha}
                     onChange={e => setDesde(e.target.value)} aria-label="Desde" />
              <span style={{ color: 'var(--muted)', fontSize: 13 }}>a</span>
              <input type="date" value={hasta} min={desde} max={hoy} style={inputFecha}
                     onChange={e => setHasta(e.target.value)} aria-label="Hasta" />
            </div>
          }
        />
        {r && (
          <div style={{ padding: '4px 20px 20px' }}>
            <div style={{
              display: 'grid', gap: 12,
              gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))',
            }}>
              <KpiCard label="Vendido" value={formatCOP(r.totalRevenue)} sub="neto de devoluciones" />
              <KpiCard label="Costó" value={formatCOP(r.totalCost)} />
              <KpiCard label="Margen" value={formatCOP(r.totalMargin)}
                       color={colorDeResultado(r.totalMargin)}
                       trend={`${r.totalMarginPct}%`} trendPositive={r.totalMargin >= 0} />
            </div>
          </div>
        )}
      </Card>

      <Card>
        <CardHeader title="Producto por producto" />
        {isLoading && <div style={vacio}>Calculando…</div>}
        {r && r.lines.length === 0 && (
          <div style={vacio}>No hubo ventas en ese rango.</div>
        )}
        {r && r.lines.length > 0 && (
          <table className="erp-table" style={tableStyle}>
            <thead>
              <tr>
                <th style={thStyle}>Producto</th>
                <th style={{ ...thStyle, textAlign: 'right' }}>Vendido</th>
                <th style={{ ...thStyle, textAlign: 'right' }}>Ingreso</th>
                <th style={{ ...thStyle, textAlign: 'right' }}>Costo</th>
                <th style={{ ...thStyle, textAlign: 'right' }}>Margen</th>
                <th style={{ ...thStyle, textAlign: 'right' }}>%</th>
              </tr>
            </thead>
            <tbody>
              {r.lines.map(l => (
                <tr key={l.productId}>
                  <td style={tdStyle}>{l.productName}</td>
                  <td style={{ ...tdStyle, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>
                    {cantidad(l.quantitySold, l.unitOfMeasure)}
                  </td>
                  <td style={{ ...tdStyle, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>
                    {formatCOP(l.revenue)}
                  </td>
                  <td style={{ ...tdStyle, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>
                    {formatCOP(l.cost)}
                  </td>
                  <td style={{
                    ...tdStyle, textAlign: 'right', fontWeight: 600,
                    fontVariantNumeric: 'tabular-nums', color: colorDeResultado(l.margin),
                  }}>
                    {formatCOP(l.margin)}
                  </td>
                  <td style={{
                    ...tdStyle, textAlign: 'right',
                    fontVariantNumeric: 'tabular-nums', color: colorDeResultado(l.margin),
                  }}>
                    {l.marginPct}%
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </div>
  )
}

// ── Bajo mínimo ──────────────────────────────────────────────────────────────

function BajoMinimo() {
  const { data = [], isLoading } = useQuery({
    queryKey: ['reports', 'low-stock'],
    queryFn: reportsApi.lowStock,
  })
  const lineas: LowStockLineDto[] = data
  const agotados = lineas.filter(l => l.outOfStock).length

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div style={{
        display: 'grid', gap: 12,
        gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
      }}>
        <KpiCard label="Por debajo del mínimo" value={String(lineas.length)}
                 color={lineas.length > 0 ? 'var(--warn)' : undefined} />
        <KpiCard label="Agotados" value={String(agotados)}
                 color={agotados > 0 ? 'var(--neg)' : undefined}
                 sub="sin una sola unidad" />
      </div>

      <Card>
        <CardHeader title="Qué hay que reponer" />
        {isLoading && <div style={vacio}>Revisando…</div>}
        {!isLoading && lineas.length === 0 && (
          <div style={vacio}>Todo está por encima del mínimo.</div>
        )}
        {lineas.length > 0 && (
          <table className="erp-table" style={tableStyle}>
            <thead>
              <tr>
                <th style={thStyle}>Producto</th>
                <th style={thStyle}>Categoría</th>
                <th style={{ ...thStyle, textAlign: 'right' }}>Hay</th>
                <th style={{ ...thStyle, textAlign: 'right' }}>Mínimo</th>
                <th style={{ ...thStyle, textAlign: 'right' }}>Falta</th>
              </tr>
            </thead>
            <tbody>
              {lineas.map(l => (
                <tr key={l.productId}>
                  <td style={tdStyle}>
                    {l.productName}
                    {l.outOfStock && (
                      <span style={{
                        marginLeft: 8, fontSize: 11.5, fontWeight: 600,
                        color: 'var(--neg)', background: 'var(--neg-bg)',
                        padding: '1px 7px', borderRadius: 6,
                      }}>agotado</span>
                    )}
                  </td>
                  <td style={{ ...tdStyle, color: 'var(--text-2)' }}>{l.categoryName ?? '—'}</td>
                  <td style={{ ...tdStyle, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>
                    {cantidad(l.currentStock, l.unitOfMeasure)}
                  </td>
                  <td style={{ ...tdStyle, textAlign: 'right', color: 'var(--muted)', fontVariantNumeric: 'tabular-nums' }}>
                    {cantidad(l.minimumStock, l.unitOfMeasure)}
                  </td>
                  <td style={{
                    ...tdStyle, textAlign: 'right', fontWeight: 600,
                    color: 'var(--warn)', fontVariantNumeric: 'tabular-nums',
                  }}>
                    {cantidad(l.missing, l.unitOfMeasure)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </div>
  )
}

// ── Margen configurado de cada producto ──────────────────────────────────────

/**
 * Qué deja cada producto tal como está hoy la ficha. Es distinto de
 * «Rentabilidad»: aquel mira lo que se vendió, este mira cómo está puesto el
 * precio. Un producto con el precio mal que todavía no se ha vendido no sale
 * en ningún reporte de ventas, y es justo el que hay que encontrar antes.
 */

const PROBLEMA: Record<string, { chip: string; label: string; ayuda: string }> = {
  LOSS:        { chip: 'neg',  label: 'Pierde',      ayuda: 'El precio está por debajo del costo' },
  NO_PRICE:    { chip: 'neg',  label: 'Sin precio',  ayuda: 'No se puede cobrar: falta el precio de venta' },
  NO_COST:     { chip: 'warn', label: 'Sin costo',   ayuda: 'Sus ventas aparecen como ganancia pura' },
  ZERO_MARGIN: { chip: 'warn', label: 'Margen cero', ayuda: 'Se vende exactamente a lo que cuesta' },
  LOW_MARGIN:  { chip: 'warn', label: 'Margen bajo', ayuda: 'Deja menos del 15%' },
}

const FILTROS = [
  { value: 'problema', label: 'Solo con problema' },
  { value: 'todos',    label: 'Todos los productos' },
  { value: 'LOSS',     label: 'Pierden plata' },
  { value: 'NO_COST',  label: 'Sin costo' },
  { value: 'NO_PRICE', label: 'Sin precio' },
  { value: 'OK',       label: 'Bien configurados' },
]

type CampoMargen = 'productName' | 'categoryName' | 'cost' | 'salePrice' | 'margin' | 'marginPct'

function MargenPorProducto() {
  const [filtro, setFiltro] = useState('problema')
  const { sort, onSort } = useSort<CampoMargen>('marginPct')

  const { data, isLoading } = useQuery({
    queryKey: ['reports', 'product-margins'],
    queryFn: reportsApi.productMargins,
  })

  const todas: ProductMarginLineDto[] = data?.lines ?? []
  const visibles = todas
    .filter(l =>
      filtro === 'todos' ? true
      : filtro === 'problema' ? l.issue !== 'OK'
      : l.issue === filtro)
    // El orden del servidor ya pone lo grave arriba; solo se reordena al pedirlo.
    .slice()
    .sort((a, b) => compareBy(a[sort.field], b[sort.field], sort.dir))

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16, flex: 1 }}>
      <div style={{
        display: 'grid', gap: 12,
        gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))',
      }}>
        <KpiCard label="Productos en el catálogo" value={String(data?.productCount ?? 0)} />
        <KpiCard
          label="Mal configurados"
          value={String(data?.issueCount ?? 0)}
          color={(data?.issueCount ?? 0) > 0 ? 'var(--warn)' : 'var(--pos)'}
          sub={(data?.issueCount ?? 0) > 0 ? 'revisar antes de vender' : 'todo en orden'}
        />
        <KpiCard
          label="Margen mediano"
          value={`${data?.medianMarginPct ?? 0}%`}
          sub="de los que tienen costo y precio"
        />
      </div>

      <Card style={{ display: 'flex', flexDirection: 'column', flex: 1 }}>
        <CardHeader
          title="Costo contra precio"
          subtitle="El costo es el promedio ponderado de lo realmente pagado."
        />
        <TableToolbar right={<CountPill>{visibles.length}</CountPill>}>
          <Select value={filtro} onChange={setFiltro} options={FILTROS} style={{ minWidth: 210 }} />
        </TableToolbar>

        {isLoading && <div style={vacio}>Calculando…</div>}
        {!isLoading && visibles.length === 0 && (
          <EmptyState
            title={filtro === 'problema' ? 'Ningún producto mal configurado' : 'Ningún producto coincide'}
            hint={filtro === 'problema'
              ? 'Todos tienen costo, precio y un margen por encima del 15%.'
              : 'Prueba con otro filtro.'}
          />
        )}
        {!isLoading && visibles.length > 0 && (
          <div style={{ overflowX: 'auto' }}>
            <table className="erp-table" style={tableStyle}>
              <thead>
                <tr>
                  <SortableTh field="productName" label="Producto" sort={sort} onSort={onSort} />
                  <SortableTh field="categoryName" label="Categoría" sort={sort} onSort={onSort} />
                  <SortableTh field="cost" label="Costo" sort={sort} onSort={onSort} align="right" />
                  <SortableTh field="salePrice" label="Precio" sort={sort} onSort={onSort} align="right" />
                  <SortableTh field="margin" label="Deja" sort={sort} onSort={onSort} align="right" />
                  <SortableTh field="marginPct" label="%" sort={sort} onSort={onSort} align="right" />
                  <th style={thStyle}>Qué pasa</th>
                </tr>
              </thead>
              <tbody>
                {visibles.map(l => {
                  const p = PROBLEMA[l.issue]
                  return (
                    <tr key={l.productId}>
                      <td style={tdStyle}>
                        {l.productName}
                        {l.status !== 'ACTIVE' && (
                          <span style={{ marginLeft: 8, fontSize: 11.5, color: 'var(--muted)' }}>
                            borrador
                          </span>
                        )}
                      </td>
                      <td style={{ ...tdStyle, color: 'var(--text-2)' }}>{l.categoryName}</td>
                      <td className="num" style={{ ...tdStyle, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>
                        {l.cost == null ? <span style={{ color: 'var(--muted)' }}>—</span> : formatCOP(l.cost)}
                        {l.costFromCatalog && (
                          <span
                            title="Sale de la ficha: el producto todavía no tiene compras"
                            style={{ marginLeft: 6, fontSize: 11, color: 'var(--muted)' }}
                          >ficha</span>
                        )}
                      </td>
                      <td className="num" style={{ ...tdStyle, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>
                        {l.salePrice == null || l.salePrice === 0
                          ? <span style={{ color: 'var(--muted)' }}>—</span>
                          : formatCOP(l.salePrice)}
                      </td>
                      <td className="num" style={{
                        ...tdStyle, textAlign: 'right', fontWeight: 600,
                        fontVariantNumeric: 'tabular-nums',
                        color: l.margin == null ? 'var(--muted)' : colorDeResultado(l.margin),
                      }}>
                        {l.margin == null ? '—' : formatCOP(l.margin)}
                      </td>
                      <td className="num" style={{
                        ...tdStyle, textAlign: 'right', fontVariantNumeric: 'tabular-nums',
                        color: l.marginPct == null ? 'var(--muted)' : colorDeResultado(l.marginPct),
                      }}>
                        {l.marginPct == null ? '—' : `${l.marginPct}%`}
                      </td>
                      <td style={tdStyle}>
                        {p
                          ? <span title={p.ayuda}><StatusChip status={p.chip} label={p.label} /></span>
                          : <span style={{ color: 'var(--muted)', fontSize: 12.5 }}>—</span>}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  )
}

// ── Pantalla ─────────────────────────────────────────────────────────────────

export default function Reports() {
  const [pestana, setPestana] = useState<Pestana>('dia')

  return (
    <div style={{
      padding: '24px 26px 40px', display: 'flex', flexDirection: 'column',
      gap: 20, animation: 'fadeUp 0.25s ease',
    }}>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {PESTANAS.map(p => (
          <GhostBtn
            key={p.id}
            onClick={() => setPestana(p.id)}
            style={pestana === p.id
              ? { background: 'var(--accent-weak)', color: 'var(--accent-text)', borderColor: 'var(--accent-line)' }
              : undefined}
          >
            {p.label}
          </GhostBtn>
        ))}
      </div>

      {pestana === 'dia'   && <ResumenDelDia />}
      {pestana === 'valor' && <ValorDelInventario />}
      {pestana === 'rent'  && <Rentabilidad />}
      {pestana === 'marg'  && <MargenPorProducto />}
      {pestana === 'bajo'  && <BajoMinimo />}
    </div>
  )
}
