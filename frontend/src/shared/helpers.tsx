import React from 'react'
import { Button } from './Button'
import type { ButtonProps } from './Button'
import { Select } from './Select'
import type { SortState } from './kit'
export { Select }
export type { SelectOption, SelectProps } from './Select'

// Tile color map
const tileColors: Record<string, { bg: string; color: string }> = {
  teal: { bg: 'color-mix(in srgb, #0d9488 15%, transparent)', color: '#0d9488' },
  blue: { bg: 'color-mix(in srgb, #2563eb 15%, transparent)', color: '#2563eb' },
  orange: { bg: 'color-mix(in srgb, #ea580c 15%, transparent)', color: '#ea580c' },
  purple: { bg: 'color-mix(in srgb, #7c3aed 15%, transparent)', color: '#7c3aed' },
  red: { bg: 'color-mix(in srgb, #dc2626 15%, transparent)', color: '#dc2626' },
  green: { bg: 'color-mix(in srgb, #16a34a 15%, transparent)', color: '#16a34a' },
}

export function Tile({ initial, tile, size = 32 }: { initial: string; tile: string; size?: number }) {
  const colors = tileColors[tile] ?? tileColors.blue
  return (
    <div style={{
      width: size,
      height: size,
      borderRadius: size * 0.28,
      background: colors.bg,
      color: colors.color,
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      fontSize: size * 0.34,
      fontWeight: 700,
      flexShrink: 0,
    }}>
      {initial}
    </div>
  )
}

// Status chip
type StatusVariant = 'pos' | 'warn' | 'neg' | 'muted'

function getStatusVariant(status: string): StatusVariant {
  const s = status.toLowerCase()
  if (['ok', 'confirmed', 'received', 'paid', 'delivered'].includes(s)) return 'pos'
  if (['pending', 'issued', 'ordered', 'low', 'partial'].includes(s)) return 'warn'
  if (['critical', 'overdue', 'expired', 'neg'].includes(s)) return 'neg'
  return 'muted'
}

const variantStyles: Record<StatusVariant, React.CSSProperties> = {
  pos: { background: 'var(--pos-bg)', color: 'var(--pos)' },
  warn: { background: 'var(--warn-bg)', color: 'var(--warn)' },
  neg: { background: 'var(--neg-bg)', color: 'var(--neg)' },
  muted: { background: 'var(--bg)', color: 'var(--muted)' },
}

export function StatusChip({ status, label }: { status: string; label?: string }) {
  const variant = getStatusVariant(status)
  return (
    <span style={{
      display: 'inline-flex',
      alignItems: 'center',
      gap: 6,
      padding: '2px 9px',
      borderRadius: 100,
      fontSize: 12,
      fontWeight: 600,
      ...variantStyles[variant],
    }}>
      {label ?? status.charAt(0).toUpperCase() + status.slice(1)}
    </span>
  )
}

// Card wrapper
export function Card({ children, style }: { children: React.ReactNode; style?: React.CSSProperties }) {
  return (
    <div style={{
      background: 'var(--surface)',
      border: '1px solid var(--border)',
      borderRadius: 14,
      boxShadow: 'var(--shadow-sm)',
      ...style,
    }}>
      {children}
    </div>
  )
}

// Card header
export function CardHeader({ title, subtitle, action }: {
  title: string
  /** Segunda línea en gris. Da contexto sin competir con el título. */
  subtitle?: string
  action?: React.ReactNode
}) {
  return (
    <div style={{
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 12,
      padding: subtitle ? '15px 18px 13px' : '16px 18px 12px',
      borderBottom: '1px solid var(--line)',
    }}>
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: 14, fontWeight: 650, color: 'var(--text)', letterSpacing: '-0.1px' }}>{title}</div>
        {subtitle && (
          <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 2 }}>{subtitle}</div>
        )}
      </div>
      {action}
    </div>
  )
}

// KPI card
export function KpiCard({
  label, value, sub, trend, trendPositive, color, compact = false,
}: {
  label: string
  value: string
  sub?: string
  trend?: string
  trendPositive?: boolean
  /** Color del valor. Usar tokens del tema (var(--accent), var(--warn)…) */
  color?: string
  /**
   * Versión angosta, para dos tarjetas lado a lado en un teléfono.
   *
   * A 24 px, «$ 2.460.500» no cabe en media pantalla de 390 px y parte
   * después del signo de peso. Baja la cifra a 19 px y evita el corte: una
   * cifra de dinero partida en dos renglones se lee mal y se confunde.
   */
  compact?: boolean
}) {
  return (
    <Card style={{ padding: compact ? '14px 15px' : '18px 20px', animation: 'fadeUp 0.3s ease' }}>
      <div style={{ fontSize: 12, fontWeight: 500, color: 'var(--muted)', marginBottom: compact ? 6 : 8 }}>{label}</div>
      <div style={{
        fontSize: compact ? 19 : 24,
        fontWeight: 700,
        color: color ?? 'var(--text)',
        letterSpacing: '-0.5px',
        fontVariantNumeric: 'tabular-nums',
        whiteSpace: compact ? 'nowrap' : undefined,
        overflow: compact ? 'hidden' : undefined,
        textOverflow: compact ? 'ellipsis' : undefined,
      }}>{value}</div>
      {(trend || sub) && (
        <div style={{ marginTop: 6, display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
          {trend && (
            <span style={{
              fontSize: 12,
              fontWeight: 600,
              color: trendPositive ? 'var(--pos)' : 'var(--neg)',
              background: trendPositive ? 'var(--pos-bg)' : 'var(--neg-bg)',
              padding: '1px 7px',
              borderRadius: 6,
            }}>
              {trend}
            </span>
          )}
          {sub && <span style={{ fontSize: 12, color: 'var(--muted)' }}>{sub}</span>}
        </div>
      )}
    </Card>
  )
}

// Pie de paginación para tablas con datos en el cliente (volúmenes bajos):
// muestra el conteo y navega por páginas. Usar junto con items.slice(page*size, ...).
export function PaginationFooter({ total, page, pageSize, onPage, unit = 'registros' }: {
  total: number
  page: number
  pageSize: number
  onPage: (page: number) => void
  unit?: string
}) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize))
  if (total === 0) return null
  return (
    <div style={{ padding: '12px 18px', display: 'flex', alignItems: 'center', gap: 10, borderTop: '1px solid var(--line)' }}>
      <span style={{ fontSize: 12.5, color: 'var(--muted)' }}>
        {total} {unit} · página {Math.min(page + 1, totalPages)} de {totalPages}
      </span>
      <div style={{ marginLeft: 'auto', display: 'flex', gap: 6 }}>
        <GhostBtn disabled={page === 0} onClick={() => onPage(page - 1)}>← Anterior</GhostBtn>
        <GhostBtn disabled={page + 1 >= totalPages} onClick={() => onPage(page + 1)}>Siguiente →</GhostBtn>
      </div>
    </div>
  )
}

// Ghost button — thin wrapper so existing call sites need no changes
export function GhostBtn({ onClick, children, style, disabled, title }: { onClick?: () => void; children: React.ReactNode; style?: React.CSSProperties; disabled?: boolean; title?: string }) {
  return (
    <Button variant="ghost" size="sm" onClick={onClick} style={style} disabled={disabled} title={title}>
      {children}
    </Button>
  )
}

// Primary button — thin wrapper so existing call sites need no changes
export function PrimaryBtn({ onClick, children, loading, success, disabled, style, type }: Pick<ButtonProps, 'onClick' | 'children' | 'loading' | 'success' | 'disabled' | 'style' | 'type'>) {
  return (
    <Button variant="primary" type={type} onClick={onClick} loading={loading} success={success} disabled={disabled} style={style}>
      {children}
    </Button>
  )
}

// Table styles
export const tableStyle: React.CSSProperties = {
  width: '100%',
  borderCollapse: 'collapse',
  fontSize: 13,
}

export const thStyle: React.CSSProperties = {
  textAlign: 'left',
  padding: '11px 14px',
  fontSize: 11.5,
  fontWeight: 600,
  color: 'var(--muted)',
  borderBottom: '1px solid var(--border)',
  whiteSpace: 'nowrap',
}

export const tdStyle: React.CSSProperties = {
  padding: '12px 14px',
  borderBottom: '1px solid var(--line)',
  color: 'var(--text-2)',
  fontSize: 13,
}

// Filter select
export function FilterSelect({ value, onChange, options }: {
  value: string
  onChange: (v: string) => void
  options: { value: string; label: string }[]
}) {
  return <Select value={value} onChange={onChange} options={options} />
}

// Simple bar chart (CSS-only)
export function SimpleBarChart({ data, height = 160 }: {
  data: { label: string; value: number; value2?: number }[]
  height?: number
}) {
  const max = Math.max(...data.flatMap((d) => [d.value, d.value2 ?? 0]))
  return (
    <div style={{ display: 'flex', alignItems: 'flex-end', gap: 8, height, padding: '0 4px' }}>
      {data.map((d) => (
        <div key={d.label} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, height: '100%', justifyContent: 'flex-end' }}>
          <div style={{ display: 'flex', alignItems: 'flex-end', gap: 3, height: height - 20 }}>
            <div style={{
              width: d.value2 !== undefined ? '45%' : '60%',
              height: `${(d.value / max) * 100}%`,
              background: 'var(--accent)',
              borderRadius: '3px 3px 0 0',
              minHeight: 2,
              opacity: 0.85,
            }} />
            {d.value2 !== undefined && (
              <div style={{
                width: '45%',
                height: `${(d.value2 / max) * 100}%`,
                background: 'var(--neg)',
                borderRadius: '3px 3px 0 0',
                minHeight: 2,
                opacity: 0.7,
              }} />
            )}
          </div>
          <div style={{ fontSize: 10, color: 'var(--muted)', textAlign: 'center' }}>{d.label}</div>
        </div>
      ))}
    </div>
  )
}

// Donut-style category legend
export function CategoryLegend({ items }: { items: { label: string; value: number; color: string }[] }) {
  const total = items.reduce((s, i) => s + i.value, 0)
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {items.map((item) => (
        <div key={item.label}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <div style={{ width: 10, height: 10, borderRadius: 3, background: item.color, flexShrink: 0 }} />
              <span style={{ fontSize: 12.5, color: 'var(--text-2)', fontWeight: 500 }}>{item.label}</span>
            </div>
            <span style={{ fontSize: 12.5, color: 'var(--muted)' }}>{Math.round((item.value / total) * 100)}%</span>
          </div>
          <div style={{ height: 5, borderRadius: 3, background: 'var(--bg)', overflow: 'hidden' }}>
            <div style={{ height: '100%', width: `${(item.value / total) * 100}%`, background: item.color, borderRadius: 3 }} />
          </div>
        </div>
      ))}
    </div>
  )
}

// ─── Avatar con iniciales ──────────────────────────────────────────────
const tileKeys = Object.keys(tileColors)

/** Color estable a partir del texto: el mismo cliente sale siempre igual. */
function tileFor(text: string): string {
  let h = 0
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) >>> 0
  return tileKeys[h % tileKeys.length]
}

export function Avatar({ name, size = 28 }: { name: string; size?: number }) {
  const limpio = name.trim()
  const iniciales =
    limpio.split(/\s+/).filter(Boolean).slice(0, 2).map(p => p[0].toUpperCase()).join('') || '—'
  return <Tile initial={iniciales} tile={tileFor(limpio)} size={size} />
}

// ─── Barra de herramientas de una tabla ────────────────────────────────
/**
 * Franja de filtros encima de una tabla: buscador, selectores y contador a
 * la izquierda, acciones a la derecha. Tener fondo propio es lo que la
 * separa de los datos; sueltos sobre la tarjeta, los filtros parecen parte
 * de la primera fila.
 */
export function TableToolbar({ children, right }: {
  children: React.ReactNode
  right?: React.ReactNode
}) {
  return (
    <div style={{
      display: 'flex',
      alignItems: 'center',
      gap: 10,
      flexWrap: 'wrap',
      padding: '11px 14px',
      /* --surface-2 es casi blanco: contra la tarjeta no se veía la franja.
         --bg sí separa los filtros de los datos en los dos temas. */
      background: 'var(--bg)',
      borderBottom: '1px solid var(--border)',
    }}>
      {children}
      {right && (
        <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 10 }}>
          {right}
        </div>
      )}
    </div>
  )
}

/** Contador de registros. Un número con forma de píldora se lee de un vistazo. */
export function CountPill({ children }: { children: React.ReactNode }) {
  return (
    <span style={{
      display: 'inline-flex',
      alignItems: 'center',
      padding: '3px 10px',
      borderRadius: 100,
      background: 'var(--accent-weak)',
      color: 'var(--accent-text)',
      fontSize: 12,
      fontWeight: 600,
      whiteSpace: 'nowrap',
      fontVariantNumeric: 'tabular-nums',
    }}>
      {children}
    </span>
  )
}

// ─── Estado vacío ──────────────────────────────────────────────────────
/**
 * Lo que se ve cuando una tabla no tiene filas. Una celda con «Sin datos»
 * no dice si falta cargar algo, si el filtro está de más, o si el sistema
 * falló: el título dice qué pasa y la pista dice qué hacer.
 */
export function EmptyState({ title, hint, action }: {
  title: string
  hint?: string
  action?: React.ReactNode
}) {
  return (
    <div style={{
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 7,
      padding: '56px 24px',
      textAlign: 'center',
      flex: 1,
    }}>
      <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--text-2)' }}>{title}</div>
      {hint && (
        <div style={{ fontSize: 12.5, color: 'var(--muted)', maxWidth: 380, lineHeight: 1.55 }}>
          {hint}
        </div>
      )}
      {action && <div style={{ marginTop: 9 }}>{action}</div>}
    </div>
  )
}

export function SortableTh<K extends string>({ field, label, sort, onSort, align, style }: {
  field: K
  label: string
  sort: SortState<K>
  onSort: (field: K) => void
  align?: 'left' | 'right'
  style?: React.CSSProperties
}) {
  const dir = sort.field === field ? sort.dir : undefined
  return (
    <th
      style={{ ...thStyle, textAlign: align ?? 'left', ...style }}
      aria-sort={dir ? (dir === 'asc' ? 'ascending' : 'descending') : 'none'}
    >
      <button type="button" className="erp-th-sort" data-dir={dir} onClick={() => onSort(field)}>
        {label}
        <span className="erp-th-arrow" aria-hidden="true">▲</span>
      </button>
    </th>
  )
}
