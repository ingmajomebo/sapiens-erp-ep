import type { PublicProductDto } from './api/salesApi'

/**
 * Cómo se vende el género: porcionado y empacado a gusto del cliente.
 *
 * Esto no es texto libre. Lo que el negocio ofrece de verdad son unas pocas
 * presentaciones y unos pocos gramajes, así que la ficha los enseña como
 * opciones y de ahí sale la indicación que acompaña a la línea del pedido. Un
 * campo abierto habría producido «como siempre» y llamadas de teléfono.
 */

/** Lo que el cliente eligió para un producto. */
export interface OpcionesDelProducto {
  /** Gramos por pieza. `null` = a peso libre, sin porcionar. */
  gramosPorPieza: number | null
  /** Identificador de la presentación, o `null` si no eligió ninguna. */
  presentacion: string | null
}

export const SIN_OPCIONES: OpcionesDelProducto = { gramosPorPieza: null, presentacion: null }

/** Gramajes que el negocio corta. El respaldo es el texto si nadie lo cambia. */
export const GRAMAJES = [
  { gramos: 250, clave: 'opt_size_250', respaldo: '250 g' },
  { gramos: 500, clave: 'opt_size_500', respaldo: '500 g' },
  { gramos: 1000, clave: 'opt_size_1000', respaldo: '1 kg' },
] as const

export const PRESENTACIONES = [
  { id: 'TRAY', clave: 'opt_pack_tray', respaldo: 'En bandeja' },
  { id: 'VACUUM', clave: 'opt_pack_vacuum', respaldo: 'Empacado al vacío' },
] as const

/**
 * Solo se porciona y se empaca lo que se vende al peso. El agua de coco va en
 * su botella y el coco rallado en su bolsa: preguntarle al cliente en cuántas
 * piezas quiere una unidad no significa nada.
 */
export function admiteOpciones(product: PublicProductDto) {
  return product.unitOfMeasure === 'KG'
}

/** Cuántas piezas son esos kilos. Nunca menos de una. */
export function piezasDe(qty: number, gramosPorPieza: number) {
  return Math.max(1, Math.round((qty * 1000) / gramosPorPieza))
}

/** Los kilos que suman esas piezas. */
export function kilosDe(piezas: number, gramosPorPieza: number) {
  return Math.round(piezas * gramosPorPieza) / 1000
}

/**
 * La indicación que viaja con la línea y que se lee al empacar: «Piezas de
 * 500 g · Empacado al vacío». Sin nada elegido devuelve `undefined`, para no
 * guardar cadenas vacías en la base de datos.
 *
 * @param texto el traductor de la página, para respetar lo que el negocio haya
 *              escrito en Ajustes en vez de los respaldos de aquí.
 */
export function textoDeLasOpciones(
  opciones: OpcionesDelProducto,
  texto: (clave: string, respaldo: string) => string,
): string | undefined {
  const partes: string[] = []

  if (opciones.gramosPorPieza !== null) {
    const gramaje = GRAMAJES.find(g => g.gramos === opciones.gramosPorPieza)
    partes.push(gramaje
      ? texto('opt_size_prefix', 'Piezas de ') + texto(gramaje.clave, gramaje.respaldo)
      // Un gramaje guardado que ya no se ofrece sigue siendo lo que pidió.
      : `${texto('opt_size_prefix', 'Piezas de ')}${opciones.gramosPorPieza} g`)
  }

  if (opciones.presentacion !== null) {
    const presentacion = PRESENTACIONES.find(p => p.id === opciones.presentacion)
    if (presentacion) partes.push(texto(presentacion.clave, presentacion.respaldo))
  }

  return partes.length > 0 ? partes.join(' · ') : undefined
}
