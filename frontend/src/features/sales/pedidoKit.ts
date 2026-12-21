/**
 * Marca y hoja de estilos compartidas por la página de venta y por la pantalla
 * de seguimiento. Viven aquí y no dentro de `PublicOrderPage` porque las dos
 * pantallas son la misma cara del negocio y tienen que verse igual; importarlas
 * de una a la otra habría dejado un ciclo.
 *
 * Los iconos están en `pedidoIconos.tsx`: separar constantes de componentes es
 * lo que pide la recarga en caliente de Vite.
 */

export const UNIT_LABELS: Record<string, string> = {
  KG: 'kg', LB: 'lb', UNIT: 'ud', PACKAGE: 'paq', LITER: 'L',
}

/**
 * Datos verificados de la marca. Fuente: Brand Guideline (Sapiens Studio).
 * No inventar nada aquí: la dirección de calle y el horario de atención no
 * están verificados, y por eso no tienen respaldo — se dejan en blanco hasta
 * que el negocio los escriba en Ajustes.
 */
export const MARCA = {
  nombre: 'ENCANTO PACÍFICO',
  lema: 'Del mar a tu mesa',
  descripcion: 'Sabores del mar, recetas con tradición y productos artesanales del Pacífico colombiano.',
  telefono: '+57 322 272 3808',
  ciudad: 'Medellín, Colombia',
} as const

export const CSS = `
  .lp-page { min-height: 100vh; background: #F2F7F7; color: #0B2436;
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
    -webkit-font-smoothing: antialiased; }
  .lp-serif { font-family: Georgia, 'Times New Roman', serif; font-style: italic; font-weight: 400; }
  .lp-eyebrow { font-size: 11px; font-weight: 800; letter-spacing: 0.22em; text-transform: uppercase; }

  .lp-hero { background: linear-gradient(168deg, #0B2436 0%, #0E3A4E 62%, #0E7C86 130%);
    color: #F2F7F7; padding: 26px 24px 0; position: relative; overflow: hidden; }
  .lp-hero-inner { max-width: 980px; margin: 0 auto; }
  .lp-hero h1 { font-size: clamp(34px, 6vw, 58px); line-height: 1.04; letter-spacing: -0.02em;
    font-weight: 800; margin: 22px 0 14px; }
  .lp-hero h1 em { color: #BFE0E2; }
  .lp-waves { display: block; width: 100%; margin-top: 40px; }

  .lp-ticker { background: #FF6B4A; color: #FFF6F0; overflow: hidden; white-space: nowrap;
    padding: 9px 0; font-size: 13px; font-weight: 700; letter-spacing: 0.04em; }
  .lp-ticker-track { display: inline-block; animation: lp-marquee 36s linear infinite; }
  @keyframes lp-marquee { from { transform: translateX(0); } to { transform: translateX(-50%); } }
  @media (prefers-reduced-motion: reduce) {
    .lp-ticker-track { animation: none; }
    .lp-card, .lp-hero h1 { animation: none !important; }
  }

  .lp-section { max-width: 980px; margin: 0 auto; padding: 0 24px; }
  .lp-props { display: grid; grid-template-columns: repeat(3, 1fr); gap: 14px; margin: 34px auto; }
  @media (max-width: 680px) { .lp-props { grid-template-columns: 1fr; } }

  .lp-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(215px, 1fr));
    gap: 16px; margin-top: 20px; }
  .lp-card { background: #fff; border: 1px solid #DCE8E9; border-radius: 14px; overflow: hidden;
    transition: transform 0.15s ease, box-shadow 0.15s ease; }
  .lp-card:hover { transform: translateY(-2px); box-shadow: 0 10px 28px rgba(11,36,54,0.10); }
  .lp-card.lp-in-cart { border-color: #0E7C86; box-shadow: 0 0 0 2px rgba(14,124,134,0.18); }

  .lp-step-btn { width: 34px; height: 34px; border-radius: 9px; border: 1.5px solid #0E7C86;
    background: #fff; color: #0E7C86; font-size: 17px; font-weight: 800; cursor: pointer;
    font-family: inherit; line-height: 1; }
  .lp-step-btn:hover { background: #0E7C86; color: #fff; }
  .lp-step-btn:focus-visible, .lp-cta:focus-visible, .lp-input:focus-visible { outline: 2px solid #FF6B4A; outline-offset: 2px; }

  .lp-input { width: 100%; padding: 11px 13px; border-radius: 10px; border: 1.5px solid #DCE8E9;
    background: #fff; color: #0B2436; font-size: 14px; font-family: inherit; box-sizing: border-box; }
  .lp-input::placeholder { color: #7C97A3; }

  .lp-cta { background: #0E7C86; color: #fff; border: none; border-radius: 12px;
    padding: 14px 28px; font-size: 15px; font-weight: 800; cursor: pointer; font-family: inherit;
    letter-spacing: 0.01em; }
  .lp-cta:hover { background: #0A6570; }
  .lp-cta:disabled { opacity: 0.45; cursor: default; }

  .lp-instalar { position: fixed; z-index: 60; left: 16px; right: 16px;
    bottom: calc(16px + env(safe-area-inset-bottom));
    display: flex; align-items: center; gap: 13px; max-width: 540px; margin: 0 auto;
    padding: 13px 14px; background: #0B2436; border: 1px solid #1C4257; border-radius: 14px;
    box-shadow: 0 14px 38px rgba(11,36,54,0.40); animation: lp-subir 0.4s ease both; }
  .lp-instalar svg { vertical-align: -0.12em; }
  @keyframes lp-subir { from { opacity: 0; transform: translateY(14px); } to { opacity: 1; transform: none; } }
  @media (prefers-reduced-motion: reduce) { .lp-instalar { animation: none; } }
  /* Con la barra del carrito abajo, el aviso sube para no taparla. */
  .lp-instalar.lp-sobre-carrito { bottom: calc(76px + env(safe-area-inset-bottom)); }

  /* Asistente del pedido: barra de pasos, errores y botón de volver. */
  .lp-pasos { display: flex; gap: 6px; list-style: none; padding: 0; margin: 0 0 16px; }
  .lp-paso { flex: 1; display: flex; align-items: center; gap: 7px; min-width: 0;
    font-family: inherit; font-size: 12.5px; font-weight: 700; text-align: left;
    background: none; border: none; padding: 0; color: #7C97A3; cursor: default; }
  .lp-paso-num { width: 23px; height: 23px; flex-shrink: 0; border-radius: 50%;
    display: grid; place-items: center; font-size: 11.5px; font-weight: 800;
    background: #E3EDEE; color: #7C97A3; }
  .lp-paso-txt { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .lp-paso.es-actual { color: #0B2436; }
  .lp-paso.es-actual .lp-paso-num { background: #0E7C86; color: #fff; }
  .lp-paso.es-hecho { color: #0E7C86; cursor: pointer; }
  .lp-paso.es-hecho .lp-paso-num { background: #0E7C86; color: #fff; }
  .lp-paso:focus-visible { outline: 2px solid #FF6B4A; outline-offset: 3px; border-radius: 4px; }

  .lp-error { color: #C2402A; font-size: 12.5px; margin-top: 6px; }
  .lp-input.es-malo { border-color: #C2402A; }

  .lp-volver { background: none; border: 1.5px solid #DCE8E9; border-radius: 12px;
    color: #0B2436; font-family: inherit; font-size: 14.5px; font-weight: 700;
    padding: 13px 20px; cursor: pointer; }
  .lp-volver:hover { background: #F2F8F8; }
  .lp-volver:focus-visible { outline: 2px solid #FF6B4A; outline-offset: 2px; }

  .lp-cartbar { position: fixed; left: 0; right: 0; bottom: 0; z-index: 50;
    background: #0B2436; color: #F2F7F7; padding: 13px 24px;
    display: flex; align-items: center; justify-content: center; gap: 18px;
    box-shadow: 0 -8px 30px rgba(11,36,54,0.35); }
`
