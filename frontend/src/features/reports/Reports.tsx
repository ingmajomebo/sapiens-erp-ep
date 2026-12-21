import React, { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  reportsApi, type DailySummaryDto, type InventoryValuationDto,
  type ProductProfitabilityDto, type LowStockLineDto,
} from './api/reportsApi'
import {
  Card, CardHeader, KpiCard, GhostBtn, tableStyle, thStyle, tdStyle,
} from '../../shared/helpers'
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
  { id: 'dia',   label: 'Resumen del día' },
  { id: 'valor', label: 'Valor del inventario' },
  { id: 'rent',  label: 'Rentabilidad' },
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

// ── Resumen del día ──────────────────────────────────────────────────────────

function ResumenDelDia() {
  const [fecha, setFecha] = useState(() => fechaLocalISO())
  const { data, isLoading } = useQuery({
    queryKey: ['reports', 'daily-summary', fecha],
    queryFn: () => reportsApi.dailySummary(fecha),
  })

  const d: DailySummaryDto | undefined = data

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <Card>
        <CardHeader
          title="Cómo nos fue"
          action={
            <input
              type="date"
              value={fecha}
              max={fechaLocalISO()}
              onChange={e => setFecha(e.target.value)}
              style={inputFecha}
              aria-label="Día del resumen"
            />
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
                label="Resultado del día"
                value={formatCOP(d.netResult)}
                color={colorDeResultado(d.netResult)}
                sub="margen bruto menos gastos"
              />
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
              <Fila label="Gastos del día" valor={-d.expensesTotal} />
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
                  <td style={{ ...tdStyle, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>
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
  const haceUnMes = new Date(Date.now() - 29 * 86400000)
  const [desde, setDesde] = useState(() => fechaLocalISO(haceUnMes))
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
      {pestana === 'bajo'  && <BajoMinimo />}
    </div>
  )
}
