import { useMemo, useState } from 'react'
import { Card } from '../shared/helpers'
import { Field, inputStyle } from './kit'
import type { ProductDto } from '../features/catalog/api/productApi'
import { formatCOP, formatQty } from '../shared/currency'

/* ============================================================================
   Editor de líneas de producto, compartido por la venta y la orden de compra.

   POR QUÉ NO ABRE OTRA HOJA PARA ELEGIR PRODUCTO
   Lo natural en escritorio es un modal encima del modal. En un teléfono eso
   deja dos capas sobre la pantalla y el botón de volver del navegador cierra
   la equivocada. Aquí el buscador vive dentro del formulario: se escribe, se
   toca el producto y la línea aparece debajo.

   La diferencia entre venta y compra es una sola: en la venta el precio lo
   pone el producto y no se toca; en la compra el costo se teclea, porque el
   pescado cambia de precio cada semana.
   ========================================================================== */

export interface Linea {
  productId: string
  nombre: string
  unidad: string
  cantidad: number
  precio: number
}

/** Abreviaturas de unidad; a 390 px «Kilogramo» no cabe junto a la cifra. */
const UNIDAD_CORTA: Record<string, string> = {
  KG: 'kg', LB: 'lb', UNIT: 'un', PACKAGE: 'paq', LITER: 'L',
}

function unidadCorta(u: string): string {
  return UNIDAD_CORTA[u] ?? u
}

function normalizar(texto: string): string {
  return texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()
}

export function LineasDeProductos({
  lineas, onChange, productos, precioDe, precioEditable = false,
  mostrarExistencia = false,
}: {
  lineas: Linea[]
  onChange: (lineas: Linea[]) => void
  productos: ProductDto[]
  /** Precio con el que entra una línea nueva: venta o costo. */
  precioDe: (p: ProductDto) => number
  /** La compra teclea el costo; la venta usa el precio del producto. */
  precioEditable?: boolean
  /** En la venta conviene ver qué hay antes de prometerlo. */
  mostrarExistencia?: boolean
}) {
  const [busqueda, setBusqueda] = useState('')

  const yaPuestos = useMemo(() => new Set(lineas.map(l => l.productId)), [lineas])

  const sugerencias = useMemo(() => {
    const q = normalizar(busqueda)
    if (q === '') return []
    return productos
      .filter(p => p.status !== 'INACTIVE' && !yaPuestos.has(p.id))
      .filter(p => normalizar(p.name).includes(q) || normalizar(p.categoryName ?? '').includes(q))
      .slice(0, 6)
  }, [busqueda, productos, yaPuestos])

  const agregar = (p: ProductDto) => {
    onChange([...lineas, {
      productId: p.id,
      nombre: p.name,
      unidad: unidadCorta(p.unitOfMeasure),
      cantidad: 1,
      precio: precioDe(p),
    }])
    setBusqueda('')
  }

  const cambiar = (i: number, campo: 'cantidad' | 'precio', valor: number) => {
    onChange(lineas.map((l, j) => (j === i ? { ...l, [campo]: valor } : l)))
  }

  const quitar = (i: number) => onChange(lineas.filter((_, j) => j !== i))

  const total = lineas.reduce((s, l) => s + l.cantidad * l.precio, 0)

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <Field
        label="Productos"
        // La nota va bajo las sugerencias; con la lista abierta estorba.
        note={lineas.length === 0 && sugerencias.length === 0 ? 'Busca y toca para agregarlo.' : undefined}
      >
        <input
          value={busqueda}
          onChange={e => setBusqueda(e.target.value)}
          placeholder="Buscar producto para agregar"
          aria-label="Buscar producto para agregar"
          type="search"
          autoComplete="off"
          style={inputStyle}
        />

        {sugerencias.length > 0 && (
          <Card style={{ marginTop: 8, overflow: 'hidden' }}>
            {sugerencias.map((p, i) => (
              <button
                key={p.id}
                type="button"
                onClick={() => agregar(p)}
                style={{
                  width: '100%', minHeight: 52, display: 'flex', alignItems: 'center', gap: 10,
                  padding: '10px 14px', textAlign: 'left', cursor: 'pointer',
                  background: 'transparent', border: 'none',
                  borderTop: i > 0 ? '1px solid var(--line)' : 'none',
                  color: 'inherit', font: 'inherit',
                }}
              >
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 14, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {p.name}
                  </div>
                  {mostrarExistencia && (
                    <div style={{ fontSize: 12, color: p.currentStock > 0 ? 'var(--muted)' : 'var(--neg)', marginTop: 2 }}>
                      {p.inventoryTrackingEnabled
                        ? `${formatQty(p.currentStock, 3, true)} ${unidadCorta(p.unitOfMeasure)} disponibles`
                        : 'Sin control de existencia'}
                    </div>
                  )}
                </div>
                <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--accent-text)', flexShrink: 0 }}>
                  {formatCOP(precioDe(p))}
                </span>
              </button>
            ))}
          </Card>
        )}
      </Field>

      {lineas.length > 0 && (
        <Card>
          {lineas.map((l, i) => (
            <div
              key={l.productId}
              style={{ padding: '12px 14px', borderTop: i > 0 ? '1px solid var(--line)' : 'none' }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 9 }}>
                <span style={{ flex: 1, minWidth: 0, fontSize: 14, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {l.nombre}
                </span>
                <button
                  type="button"
                  onClick={() => quitar(i)}
                  aria-label={`Quitar ${l.nombre}`}
                  style={{
                    width: 32, height: 32, borderRadius: 9, flexShrink: 0, cursor: 'pointer',
                    border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--neg)',
                    display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                  }}
                >
                  <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round">
                    <path d="M4 4l8 8M12 4l-8 8" />
                  </svg>
                </button>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <input
                  type="number"
                  inputMode="decimal"
                  min={0}
                  step="any"
                  value={l.cantidad}
                  onChange={e => cambiar(i, 'cantidad', parseFloat(e.target.value.replace(',', '.')) || 0)}
                  aria-label={`Cantidad de ${l.nombre}`}
                  style={{ ...inputStyle, height: 44, width: 86, padding: '0 10px', textAlign: 'right' }}
                />
                <span style={{ fontSize: 13, color: 'var(--muted)', flexShrink: 0 }}>
                  {l.unidad} ×{precioEditable ? ' $' : ''}
                </span>
                {precioEditable ? (
                  <input
                    type="number"
                    inputMode="decimal"
                    min={0}
                    step="any"
                    value={l.precio}
                    onChange={e => cambiar(i, 'precio', parseFloat(e.target.value.replace(',', '.')) || 0)}
                    aria-label={`Costo de ${l.nombre}`}
                    style={{ ...inputStyle, height: 44, flex: 1, minWidth: 0, padding: '0 10px', textAlign: 'right' }}
                  />
                ) : (
                  // Sin `flex` para que se lea pegado al «×» y no al otro borde.
                  <span style={{ fontSize: 13.5, color: 'var(--text-2)' }}>
                    {formatCOP(l.precio)}
                  </span>
                )}
              </div>

              <div style={{ marginTop: 7, textAlign: 'right', fontSize: 13.5, fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
                {formatCOP(l.cantidad * l.precio)}
              </div>
            </div>
          ))}

          <div style={{
            display: 'flex', justifyContent: 'space-between', alignItems: 'baseline',
            padding: '13px 14px', borderTop: '1px solid var(--border)', background: 'var(--surface-2)',
            borderRadius: '0 0 14px 14px',
          }}>
            <span style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              Total
            </span>
            <span style={{ fontSize: 17, fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
              {formatCOP(total)}
            </span>
          </div>
        </Card>
      )}
    </div>
  )
}
