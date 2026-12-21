import { useEffect } from 'react'

/**
 * Carga la serif editorial de Encanto Pacífico mientras una pantalla de cara
 * al cliente está en pantalla.
 *
 * Solo Cormorant Garamond: Inter y los `preconnect` a Google Fonts ya vienen
 * de `index.html`, que esta página comparte con el panel del ERP, y pedirla
 * dos veces sería una descarga de más en el teléfono del cliente.
 *
 * Alte Haas Grotesk, la institucional del brand book, no está en el repo —
 * tampoco en el de la tienda—, así que manda Inter como respaldo, igual que
 * en `storefront/index.html`. El día que haya licencia y archivos, basta con
 * dejarlos en `public/fonts/` y declarar el @font-face: la cascada de
 * `--ep-font-sans` ya los prefiere.
 *
 * No va en `index.html` por lo mismo que el manifest: el panel tiene su propia
 * tipografía y no debe pagar una fuente que no usa.
 */
const HOJA =
  'https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,300;0,400;1,300;1,400&display=swap'

export function useFuentesDeLaMarca() {
  useEffect(() => {
    const hoja = document.createElement('link')
    hoja.rel = 'stylesheet'
    hoja.href = HOJA
    document.head.appendChild(hoja)
    return () => hoja.remove()
  }, [])
}
