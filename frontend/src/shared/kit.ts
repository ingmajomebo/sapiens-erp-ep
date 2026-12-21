import React from 'react'

/**
 * Piezas del kit que no son componentes.
 *
 * Viven aparte de `helpers.tsx` porque Fast Refresh solo funciona cuando un
 * archivo exporta únicamente componentes; mezclarlas allí rompe la recarga en
 * caliente de todo el kit.
 */

// ─── Contenedor de página ──────────────────────────────────────────────
/**
 * Caja estándar de una pantalla.
 *
 * El `minHeight` existe porque sin él una pantalla con pocos datos termina
 * a media altura y deja una franja de fondo vacía debajo. Con él, la última
 * tarjeta puede crecer (`flex: 1`) y llenar la ventana, que es lo que hace
 * que la aplicación se vea armada y no a medio dibujar.
 */
export const pageStyle: React.CSSProperties = {
  padding: '24px 26px 40px',
  display: 'flex',
  flexDirection: 'column',
  gap: 20,
  animation: 'fadeUp 0.25s ease',
  minHeight: 'calc(100vh - 64px)',
}

// ─── Orden por columna ─────────────────────────────────────────────────
export type SortDir = 'asc' | 'desc'
export type SortState<K extends string> = { field: K; dir: SortDir }

/**
 * Estado de orden de una tabla. Un clic en la columna ya ordenada invierte
 * el sentido; en otra, empieza ascendente.
 */
export function useSort<K extends string>(field: K, dir: SortDir = 'asc') {
  const [sort, setSort] = React.useState<SortState<K>>({ field, dir })
  const onSort = (f: K) =>
    setSort(s => (s.field === f ? { field: f, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { field: f, dir: 'asc' }))
  return { sort, onSort }
}

/** Compara dos valores respetando números, fechas y texto en español. */
export function compareBy(a: unknown, b: unknown, dir: SortDir): number {
  const signo = dir === 'asc' ? 1 : -1
  if (a == null && b == null) return 0
  if (a == null) return 1   // los vacíos siempre al final, ordene como ordene
  if (b == null) return -1
  if (typeof a === 'number' && typeof b === 'number') return (a - b) * signo
  return String(a).localeCompare(String(b), 'es', { numeric: true, sensitivity: 'base' }) * signo
}
