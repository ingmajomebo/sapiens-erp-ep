import { useCallback, useEffect, useState } from 'react'
import { SIN_OPCIONES, type OpcionesDelProducto } from './opcionesDelProducto'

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

/** Una línea del carrito: cuánto lleva y cómo lo quiere. */
export interface LineaDelCarrito {
  qty: number
  opciones: OpcionesDelProducto
}

export type Cantidades = Record<string, LineaDelCarrito>

interface CarritoGuardado {
  /** El enlace con el que se llenó. Otro enlace puede publicar otro catálogo. */
  token: string
  cantidades: Cantidades
  /** ISO. */
  fecha: string
}

/**
 * Lo guardado es de fuera: puede venir de una versión anterior de la página,
 * cuando una línea era un número suelto y no había opciones. Lo que no encaje
 * se descarta en silencio; perder un carrito de hace unas horas es barato,
 * arrastrar uno con forma de otra época no.
 */
function lineaValida(valor: unknown): valor is LineaDelCarrito {
  if (typeof valor !== 'object' || valor === null) return false
  const linea = valor as Partial<LineaDelCarrito>
  if (typeof linea.qty !== 'number' || !Number.isFinite(linea.qty) || linea.qty <= 0) return false
  const o = linea.opciones
  if (typeof o !== 'object' || o === null) return false
  const gramos = (o as OpcionesDelProducto).gramosPorPieza
  const presentacion = (o as OpcionesDelProducto).presentacion
  if (gramos !== null && (typeof gramos !== 'number' || !Number.isFinite(gramos) || gramos <= 0)) return false
  if (presentacion !== null && typeof presentacion !== 'string') return false
  return true
}

function leerGuardado(token: string): Cantidades {
  try {
    const crudo = localStorage.getItem(CLAVE)
    if (!crudo) return {}
    const guardado = JSON.parse(crudo) as CarritoGuardado
    if (guardado?.token !== token || !guardado.cantidades) return {}
    const horas = (Date.now() - new Date(guardado.fecha).getTime()) / 3_600_000
    if (!Number.isFinite(horas) || horas < 0 || horas > HORAS_DE_VIDA) return {}
    return Object.fromEntries(
      Object.entries(guardado.cantidades).filter(([, linea]) => lineaValida(linea)))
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
      const vivas = Object.entries(cantidades).filter(([, l]) => l.qty > 0)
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

  /**
   * Fija la cantidad de un producto. Cero o menos lo saca del carrito.
   *
   * Sin `opciones` se conservan las que ya tuviera: los botones +/− de la
   * tarjeta y de la línea solo hablan de cuánto, y no deben borrar en silencio
   * el «al vacío, en postas» que el cliente eligió en la ficha.
   */
  const poner = useCallback((
    productId: string, cantidad: number, opciones?: OpcionesDelProducto,
  ) => {
    setCantidades(prev => {
      if (cantidad > 0) {
        return {
          ...prev,
          [productId]: {
            qty: redondear(cantidad),
            opciones: opciones ?? prev[productId]?.opciones ?? SIN_OPCIONES,
          },
        }
      }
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
