// ─── Iconos ───────────────────────────────────────────────────────────────────

/*
 * Los dibujos vienen de Lucide (licencia ISC), no se dibujan aquí: una retícula
 * de 24, trazo con `currentColor` y terminaciones redondeadas, que es el mismo
 * lenguaje que ya usaba la página. Un emoji queda descartado por lo de siempre
 * —cambia de dibujo en cada sistema operativo y trae su propio color—, pero un
 * icono hecho a mano tampoco servía: el pez tenía la cola encima de la cabeza y
 * el cuchillo se leía como un rectángulo.
 *
 * Este archivo es la tabla de equivalencias entre lo que significa algo en la
 * página y el dibujo que lo representa. La pantalla no nombra a Lucide: si un
 * día se cambia de juego, se cambia aquí y en ningún otro sitio.
 */
import {
  Check, Fish, LinkOff, Moped, Package, Share, ShoppingBag, Ship,
  Slice, SquarePlus, Store, Trash, X,
} from 'lucide-react'

export type IconoProps = { size?: number }

/*
 * La página pinta iconos de 13 px a 46 px. Con un trazo fijo en la retícula, el
 * de 46 saldría casi el doble de grueso que el de 20 y el juego dejaría de
 * parecer de una sola mano; `absoluteStrokeWidth` mantiene el grosor en píxeles
 * reales sea cual sea el tamaño.
 */
const TRAZO = 1.7

// Producto sin foto, y cada línea del carrito.
export function IconoPez({ size = 20 }: IconoProps) {
  return <Fish size={size} strokeWidth={TRAZO} absoluteStrokeWidth />
}

// «Fresco y congelado»: la pesca artesanal del Chocó que cuenta el texto.
export function IconoBarco({ size = 20 }: IconoProps) {
  return <Ship size={size} strokeWidth={TRAZO} absoluteStrokeWidth />
}

// «Preparado a tu gusto»: entero, limpio, en filetes o en postas.
export function IconoCuchillo({ size = 20 }: IconoProps) {
  return <Slice size={size} strokeWidth={TRAZO} absoluteStrokeWidth />
}

// Entrega a domicilio.
export function IconoMoto({ size = 20 }: IconoProps) {
  return <Moped size={size} strokeWidth={TRAZO} absoluteStrokeWidth />
}

// Recojo en el local.
export function IconoTienda({ size = 20 }: IconoProps) {
  return <Store size={size} strokeWidth={TRAZO} absoluteStrokeWidth />
}

/*
 * Estos dos repiten lo que el cliente ve en Safari al instalar la página, así
 * que valen por el parecido con los botones de iOS, no por ser bonitos.
 */
export function IconoCompartir({ size = 20 }: IconoProps) {
  return <Share size={size} strokeWidth={TRAZO} absoluteStrokeWidth />
}

export function IconoAnadir({ size = 20 }: IconoProps) {
  return <SquarePlus size={size} strokeWidth={TRAZO} absoluteStrokeWidth />
}

// Paso del asistente ya resuelto.
export function IconoCheck({ size = 14 }: IconoProps) {
  return <Check size={size} strokeWidth={TRAZO} absoluteStrokeWidth />
}

export function IconoCerrar({ size = 17 }: IconoProps) {
  return <X size={size} strokeWidth={TRAZO} absoluteStrokeWidth />
}

export function IconoCarrito({ size = 19 }: IconoProps) {
  return <ShoppingBag size={size} strokeWidth={TRAZO} absoluteStrokeWidth />
}

// Sacar una línea del carrito.
export function IconoBasura({ size = 15 }: IconoProps) {
  return <Trash size={size} strokeWidth={TRAZO} absoluteStrokeWidth />
}

/*
 * El enlace de pedido caducó o fue desactivado. Antes esta pantalla enseñaba un
 * barco, el mismo dibujo que la propuesta de valor y que el aviso de pedido en
 * curso: tres cosas sin relación con una sola cara.
 */
export function IconoEnlaceRoto({ size = 44 }: IconoProps) {
  return <LinkOff size={size} strokeWidth={TRAZO} absoluteStrokeWidth />
}

// Hay un pedido en curso que se puede rastrear.
export function IconoPedido({ size = 18 }: IconoProps) {
  return <Package size={size} strokeWidth={TRAZO} absoluteStrokeWidth />
}

// ─── Logotipo ─────────────────────────────────────────────────────────────────

/*
 * El logotipo no es un icono: no se recolorea ni se redibuja. Va como archivo
 * porque su tipografía, Coastal Hand, está reservada a la identidad y no se
 * puede componer con la del sitio.
 *
 * Esta es la versión de dos tintas para fondo oscuro que fija el manual —pez en
 * pacific sunset, palabra en sunlight charm—, y por eso solo debe ponerse sobre
 * deep aqua. Sobre fondo claro la palabra desaparecería.
 *
 * El manual pide no bajar de 2 × 1,20 cm, unos 76 px de ancho; `alto` nunca
 * debería quedar por debajo de 46.
 */
export function Logotipo({ alto = 46 }: { alto?: number }) {
  return (
    <img
      src="/pedido/logotipo.png"
      alt="Encanto Pacífico"
      width={Math.round(alto * (560 / 336))}
      height={alto}
      style={{ display: 'block', height: alto, width: 'auto' }}
    />
  )
}
