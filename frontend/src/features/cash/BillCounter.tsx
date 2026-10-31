import { formatCOP } from '../../shared/currency'
import type { DenominationCounts } from './cashSessionApi'

/** Billetes y monedas en circulación (COP). El de 1.000 cubre billete y moneda. */
export const COP_DENOMINATIONS = [100000, 50000, 20000, 10000, 5000, 2000, 1000, 500, 200, 100, 50]

export function countTotal(counts: DenominationCounts): number {
  return Object.entries(counts).reduce((sum, [value, qty]) => sum + Number(value) * (qty || 0), 0)
}

/** Solo las denominaciones con cantidad — lo que se guarda en la sesión. */
export function nonEmptyCounts(counts: DenominationCounts): DenominationCounts | undefined {
  const entries = Object.entries(counts).filter(([, qty]) => qty > 0)
  return entries.length > 0 ? Object.fromEntries(entries) : undefined
}

const rowStyle: React.CSSProperties = {
  display: 'grid', gridTemplateColumns: '1fr 74px 1fr', gap: 8, alignItems: 'center',
  padding: '5px 12px', borderBottom: '1px solid color-mix(in srgb, var(--border) 55%, transparent)',
}
const qtyStyle: React.CSSProperties = {
  padding: '5px 8px', borderRadius: 6, border: '1px solid var(--border)',
  background: 'var(--surface)', color: 'var(--text)', fontSize: 13, fontFamily: 'inherit',
  outline: 'none', textAlign: 'center', width: '100%',
}

export function BillCounter({
  counts,
  onChange,
}: {
  counts: DenominationCounts
  onChange: (counts: DenominationCounts) => void
}) {
  const total = countTotal(counts)

  return (
    <div style={{ border: '1px solid var(--border)', borderRadius: 8, overflow: 'hidden' }}>
      <div style={{ ...rowStyle, background: 'var(--surface-2)', fontSize: 10.5, fontWeight: 600, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: 0.4 }}>
        <span>Denominación</span>
        <span style={{ textAlign: 'center' }}>Cantidad</span>
        <span style={{ textAlign: 'right' }}>Subtotal</span>
      </div>

      <div style={{ maxHeight: 210, overflowY: 'auto' }}>
        {COP_DENOMINATIONS.map(denomination => {
          const qty = counts[String(denomination)] ?? 0
          return (
            <div key={denomination} style={rowStyle}>
              <span style={{ fontSize: 13 }}>{formatCOP(denomination)}</span>
              <input
                type="number"
                min={0}
                step={1}
                inputMode="numeric"
                value={qty === 0 ? '' : qty}
                placeholder="0"
                aria-label={`Cantidad de ${formatCOP(denomination)}`}
                onFocus={e => e.currentTarget.select()}
                onChange={e => {
                  const next = Math.max(0, Math.floor(Number(e.target.value) || 0))
                  onChange({ ...counts, [String(denomination)]: next })
                }}
                style={qtyStyle}
              />
              <span style={{ fontSize: 13, textAlign: 'right', color: qty > 0 ? 'var(--text)' : 'var(--muted)' }}>
                {formatCOP(denomination * qty)}
              </span>
            </div>
          )
        })}
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '9px 12px', background: 'var(--surface-2)', borderTop: '1px solid var(--border)' }}>
        <span style={{ fontSize: 12.5, color: 'var(--muted)' }}>Total contado</span>
        <span style={{ fontSize: 15, fontWeight: 700 }}>{formatCOP(total)}</span>
      </div>
    </div>
  )
}
