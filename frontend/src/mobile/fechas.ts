/* ============================================================================
   Fechas del shell móvil.

   POR QUÉ NO SE USA toISOString().slice(0, 10)
   Esa expresión convierte a UTC. El servidor corre en UTC y el teléfono está
   en Colombia (UTC-5), así que entre las 7 de la noche y la medianoche
   devuelve la fecha de MAÑANA: un gasto anotado a las 8 p.m. quedaría con la
   fecha del día siguiente, y «las ventas de hoy» empezarían a contar las de
   mañana. Aquí se trabaja siempre con la fecha local del dispositivo.
   ========================================================================== */

/** Fecha local del dispositivo en formato yyyy-mm-dd. */
export function fechaLocalISO(d: Date = new Date()): string {
  const mes = String(d.getMonth() + 1).padStart(2, '0')
  const dia = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${mes}-${dia}`
}

/**
 * ¿Esta marca de tiempo cae en el día local indicado?
 *
 * Se compara convirtiendo la marca a la zona del dispositivo, no recortando
 * la cadena: `createdAt` llega en UTC y recortarla compararía días distintos.
 */
export function esDelDia(iso: string | null, dia: string = fechaLocalISO()): boolean {
  if (!iso) return false
  const d = new Date(iso)
  return !Number.isNaN(d.getTime()) && fechaLocalISO(d) === dia
}

/** Hora local corta, para listas de movimientos: «14:05». */
export function horaCorta(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return d.toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit', hour12: false })
}
