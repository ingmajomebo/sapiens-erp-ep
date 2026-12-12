import { useSyncExternalStore } from 'react'

/**
 * Ancho por debajo del cual se usa el shell móvil en vez del de escritorio.
 *
 * El de escritorio es un flex con un sidebar fijo de 248 px y tablas de ocho a
 * doce columnas. Por debajo de 860 px el contenido deja de caber y la tabla se
 * desborda a lo ancho; ahí conviene una lista de tarjetas antes que una tabla
 * recortada.
 */
const MOBILE_MAX_WIDTH = 860

const mq = window.matchMedia(`(max-width: ${MOBILE_MAX_WIDTH}px)`)

function subscribe(onChange: () => void): () => void {
  mq.addEventListener('change', onChange)
  return () => mq.removeEventListener('change', onChange)
}

/**
 * ¿Estamos en pantalla angosta?
 *
 * Se usa useSyncExternalStore y no useState + useEffect por dos razones: React
 * lee el valor en el mismo render (sin un primer pintado con el shell
 * equivocado), y no hay ventana entre el render y el efecto en la que un
 * cambio de tamaño se pierda por no haber todavía escucha.
 */
export function useIsMobile(): boolean {
  return useSyncExternalStore(subscribe, () => mq.matches)
}
