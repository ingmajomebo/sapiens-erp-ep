import { useCallback, useEffect, useState } from 'react'

/**
 * El carrito de la página de venta. Vive en el navegador del cliente: hasta que
 * envía el pedido no hay nada que guardar en la base de datos.
 *
 * Se persiste porque la página es instalable. El cliente abre el icono, va
 * añadiendo media docena de cosas, le entra una llamada, y el teléfono descarga
 * la pestaña: sin esto vuelve a un carrito vacío y empieza de cero.
 */

const CLAVE = 'encanto:carrito'

/**
 * Un carrito de ayer no sirve: el género del día cambia y los precios con él.
 * Las cantidades se guardan solas —el precio sale siempre del catálogo vivo—,
 * pero un carrito viejo que reaparece confunde más de lo que ayuda.
 */
const HORAS_DE_VIDA = 18

interface CarritoGuardado {
  /** El enlace con el que se llenó. Otro enlace puede publicar otro catálogo. */
  token: string
  cantidades: Record<string, number>
  /** ISO. */
  fecha: string
}

export type Cantidades = Record<string, number>

function leerGuardado(token: string): Cantidades {
  try {
    const crudo = localStorage.getItem(CLAVE)
    if (!crudo) return {}
    const guardado = JSON.parse(crudo) as CarritoGuardado
    if (guardado?.token !== token || !guardado.cantidades) return {}
    const horas = (Date.now() - new Date(guardado.fecha).getTime()) / 3_600_000
    if (!Number.isFinite(horas) || horas < 0 || horas > HORAS_DE_VIDA) return {}
    return Object.fromEntries(
      Object.entries(guardado.cantidades)
        .filter(([, q]) => typeof q === 'number' && Number.isFinite(q) && q > 0))
  } catch {
    // Safari en navegación privada lanza al tocar localStorage.
    return {}
  }
}

/** Las cantidades van de media en media unidad; se redondea para no arrastrar colas. */
function redondear(cantidad: number) {
  return Math.round(cantidad * 100) / 100
}

export function useCarrito(token: string) {
  const [cantidades, setCantidades] = useState<Cantidades>(() => leerGuardado(token))

  useEffect(() => {
    try {
      const vivas = Object.entries(cantidades).filter(([, q]) => q > 0)
      if (vivas.length === 0) {
        localStorage.removeItem(CLAVE)
      } else {
        localStorage.setItem(CLAVE, JSON.stringify({
          token,
          cantidades: Object.fromEntries(vivas),
          fecha: new Date().toISOString(),
        } satisfies CarritoGuardado))
      }
    } catch {
      // Sin almacenamiento el carrito sigue vivo en memoria mientras dure la pestaña.
    }
  }, [cantidades, token])

  /** Fija la cantidad de un producto. Cero o menos lo saca del carrito. */
  const poner = useCallback((productId: string, cantidad: number) => {
    setCantidades(prev => {
      if (cantidad > 0) return { ...prev, [productId]: redondear(cantidad) }
      if (!(productId in prev)) return prev
      const siguiente = { ...prev }
      delete siguiente[productId]
      return siguiente
    })
  }, [])

  const quitar = useCallback((productId: string) => poner(productId, 0), [poner])

  const vaciar = useCallback(() => setCantidades({}), [])

  /**
   * Descarta lo que ya no está publicado. Un carrito guardado puede nombrar un
   * producto que hoy no se vende: sin esto se quedaría ahí, invisible en la
   * página pero contando en el carrito que se vuelve a guardar.
   */
  const ajustarAlCatalogo = useCallback((idsPublicados: string[]) => {
    setCantidades(prev => {
      const vigentes = Object.keys(prev).filter(id => idsPublicados.includes(id))
      if (vigentes.length === Object.keys(prev).length) return prev
      return Object.fromEntries(vigentes.map(id => [id, prev[id]]))
    })
  }, [])

  return { cantidades, poner, quitar, vaciar, ajustarAlCatalogo }
}
