import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Card, StatusChip } from '../../shared/helpers'
import { Screen, Row, Sheet, EmptyState, Loading, inputStyle } from '../kit'
import { productApi, type ProductDto } from '../../features/catalog/api/productApi'
import { formatCOP, formatQty } from '../../shared/currency'

/* ============================================================================
   Consultar inventario y precios.

   Responde la pregunta que se hace estando fuera del local: «¿tenemos pargo
   y a cuánto?». Solo lectura.

   Se trae el catálogo completo en una llamada y se filtra en el teléfono: son
   unas decenas de productos, y así escribir en el buscador no dispara una
   petición por letra sobre datos móviles.
   ========================================================================== */

/** Abreviaturas: a 390 px «Kilogramo» no cabe al lado de la cifra. */
const UNIDAD_CORTA: Record<string, string> = {
  KG: 'kg', LB: 'lb', UNIT: 'un', PACKAGE: 'paq', LITER: 'L',
}

/** Sin tildes y en minúsculas, para que «cojinua» encuentre «cojinúa». */
function normalizar(texto: string): string {
  return texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()
}

type Nivel = 'ok' | 'low' | 'critical'

function nivelDe(p: ProductDto): Nivel {
  if (!p.inventoryTrackingEnabled) return 'ok'
  if (p.currentStock <= 0) return 'critical'
  if (p.minimumStock != null && p.currentStock <= p.minimumStock) return 'low'
  return 'ok'
}

const ETIQUETA_NIVEL: Record<Nivel, string> = {
  ok: 'Disponible', low: 'Bajo', critical: 'Agotado',
}

export function Stock() {
  const [busqueda, setBusqueda] = useState('')
  const [abierto, setAbierto] = useState<ProductDto | null>(null)

  const { data, isLoading } = useQuery({
    queryKey: ['products'],
    queryFn: () => productApi.listAll(0, 500),
  })

  const productos = useMemo(() => {
    const todos = (data?.content ?? []).filter(p => p.status !== 'INACTIVE')
    const q = normalizar(busqueda)
    const filtrados = q === ''
      ? todos
      : todos.filter(p =>
          normalizar(p.name).includes(q) ||
          normalizar(p.categoryName ?? '').includes(q) ||
          normalizar(p.subcategoryName ?? '').includes(q) ||
          normalizar(p.sku ?? '').includes(q))
    // Lo agotado primero: es lo que hay que saber antes de prometer un pedido.
    const orden: Record<Nivel, number> = { critical: 0, low: 1, ok: 2 }
    return [...filtrados].sort((a, b) =>
      orden[nivelDe(a)] - orden[nivelDe(b)] || a.name.localeCompare(b.name, 'es'))
  }, [data, busqueda])

  return (
    <Screen>
      <input
        value={busqueda}
        onChange={e => setBusqueda(e.target.value)}
        placeholder="Buscar producto o categoría"
        aria-label="Buscar producto"
        type="search"
        autoComplete="off"
        style={inputStyle}
      />

      <Card>
        {isLoading ? <Loading rows={6} /> : productos.length === 0 ? (
          <EmptyState text={busqueda ? `Nada coincide con «${busqueda}».` : 'No hay productos activos.'} />
        ) : (
          productos.map((p, i) => {
            const nivel = nivelDe(p)
            const unidad = UNIDAD_CORTA[p.unitOfMeasure] ?? p.unitOfMeasure
            return (
              <Row
                key={p.id}
                divider={i > 0}
                onClick={() => setAbierto(p)}
                title={p.name}
                sub={
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
                    {nivel !== 'ok' && <StatusChip status={nivel} label={ETIQUETA_NIVEL[nivel]} />}
                    <span>
                      {p.inventoryTrackingEnabled
                        ? `${formatQty(p.currentStock, 3, true)} ${unidad}`
                        : 'Sin control de existencia'}
                    </span>
                  </span>
                }
                value={p.salePrice != null ? formatCOP(p.salePrice) : 'Sin precio'}
                valueSub={p.salePrice != null ? `por ${unidad}` : undefined}
              />
            )
          })
        )}
      </Card>

      {abierto && <DetalleProducto producto={abierto} onClose={() => setAbierto(null)} />}
    </Screen>
  )
}

/**
 * Ficha del producto.
 *
 * NO muestra costo de compra ni margen a propósito: esta pantalla se consulta
 * delante de clientes y proveedores, y el precio al que compramos no es algo
 * que convenga tener a un toque en la calle.
 */
function DetalleProducto({ producto: p, onClose }: { producto: ProductDto; onClose: () => void }) {
  const unidad = UNIDAD_CORTA[p.unitOfMeasure] ?? p.unitOfMeasure
  const nivel = nivelDe(p)

  const datos: { etiqueta: string; valor: string }[] = [
    { etiqueta: 'Precio de venta', valor: p.salePrice != null ? `${formatCOP(p.salePrice)} por ${unidad}` : 'Sin precio' },
    { etiqueta: 'Existencia', valor: p.inventoryTrackingEnabled ? `${formatQty(p.currentStock, 3, true)} ${unidad}` : 'No se controla' },
    { etiqueta: 'Mínimo', valor: p.minimumStock != null ? `${formatQty(p.minimumStock, 3, true)} ${unidad}` : '—' },
    { etiqueta: 'Categoría', valor: [p.categoryName, p.subcategoryName].filter(Boolean).join(' › ') || '—' },
    { etiqueta: 'Bodega', valor: p.warehouseName ?? p.defaultWarehouse ?? '—' },
    { etiqueta: 'Código', valor: p.sku ?? '—' },
  ]

  return (
    <Sheet title={p.name} onClose={onClose}>
      {nivel !== 'ok' && (
        <div>
          <StatusChip status={nivel} label={ETIQUETA_NIVEL[nivel]} />
        </div>
      )}

      <Card>
        {datos.map((d, i) => (
          <Row key={d.etiqueta} divider={i > 0} title={d.etiqueta} value={d.valor} />
        ))}
      </Card>

      {p.description && (
        <p style={{ margin: 0, fontSize: 13.5, lineHeight: 1.5, color: 'var(--text-2)' }}>
          {p.description}
        </p>
      )}
    </Sheet>
  )
}
