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
  /*
   * Paleta y tipografía oficiales de Encanto Pacífico. Los valores son los
   * mismos de storefront/src/styles/tokens.css, que los tomó del Brand
   * Guideline (Sapiens Studio). No inventar colores aquí: si hace falta uno
   * nuevo, sale del brand book o no sale.
   *
   * Van sobre .lp-page y no sobre :root para no pisar los tokens del panel
   * del ERP, que comparte documento con esta página.
   */
  .lp-page {
    --ep-deep-aqua:      #001d28;
    --ep-sunlight-charm: #e9d8a5;
    --ep-cream:          #faf8f4;
    --ep-white:          #ffffff;
    --ep-pacific-sunset: #c15402;   /* SOLO acción — nunca fondo de sección */
    --ep-sunset-hover:   #a44502;
    --ep-scarlet-red:    #9a2327;
    --ep-lake-sea:       #099fa1;
    --ep-dreamy-green:   #92d1bb;

    /* Derivados, con los mismos alfas que la tienda. */
    --ep-text-muted:     rgba(0, 29, 40, 0.72);
    --ep-text-soft:      rgba(0, 29, 40, 0.5);
    --ep-on-aqua-muted:  rgba(233, 216, 165, 0.75);
    --ep-hairline:       rgba(0, 29, 40, 0.12);
    --ep-hairline-aqua:  rgba(233, 216, 165, 0.18);
    /* Fondo suave de lo seleccionado. */
    --ep-tint:           rgba(9, 159, 161, 0.10);

    /* La marca es editorial y angulosa: 4 px, no esquinas de app. */
    --ep-radius:    4px;
    --ep-radius-sm: 2px;

    /* Alte Haas Grotesk es la institucional; mientras no esté en el repo
       manda Inter, igual que en la tienda. */
    --ep-font-sans: 'Alte Haas Grotesk', 'Inter', -apple-system, BlinkMacSystemFont,
                    'Segoe UI', Roboto, sans-serif;
    --ep-font-display: 'Cormorant Garamond', Georgia, serif;

    min-height: 100vh; background: var(--ep-cream); color: var(--ep-deep-aqua);
    font-family: var(--ep-font-sans); -webkit-font-smoothing: antialiased;
  }

  /*
   * Serif editorial. El brand book restringe su uso a piezas de marca —el
   * manifiesto y el nombre del producto—; en interfaz (botones, precios,
   * formularios, pasos del pedido) nunca.
   */
  .lp-serif { font-family: var(--ep-font-display); font-weight: 400; }

  .lp-eyebrow { font-size: 12px; font-weight: 700; letter-spacing: 0.16em; text-transform: uppercase; }

  .lp-hero { background: var(--ep-deep-aqua); color: var(--ep-sunlight-charm);
    padding: 26px 24px 0; position: relative; overflow: hidden; }
  .lp-hero-inner { max-width: 980px; margin: 0 auto; }
  .lp-hero h1 { font-size: clamp(34px, 6vw, 58px); line-height: 1.02; letter-spacing: -0.02em;
    font-weight: 700; margin: 22px 0 14px; }
  .lp-hero h1 em { font-family: var(--ep-font-display); font-style: italic;
    font-weight: 400; color: var(--ep-sunlight-charm); }
  .lp-waves { display: block; width: 100%; margin-top: 40px; }

  /* Banda de novedades. Sunlight charm de fondo: pacific sunset es color de
     acción y el brand book no lo admite como fondo de sección. */
  .lp-ticker { background: var(--ep-sunlight-charm); color: var(--ep-deep-aqua);
    overflow: hidden; white-space: nowrap; padding: 9px 0;
    font-size: 13px; font-weight: 700; letter-spacing: 0.04em; }
  .lp-ticker-track { display: inline-block; animation: lp-marquee 36s linear infinite; }
  @keyframes lp-marquee { from { transform: translateX(0); } to { transform: translateX(-50%); } }
  @media (prefers-reduced-motion: reduce) {
    .lp-ticker-track { animation: none; }
    .lp-card, .lp-hero h1 { animation: none !important; }
    .lp-cart-fondo, .lp-cart-panel { animation: none !important; }
    .lp-ficha { animation: none !important; }
  }

  .lp-section { max-width: 980px; margin: 0 auto; padding: 0 24px; }
  .lp-props { display: grid; grid-template-columns: repeat(3, 1fr); gap: 14px; margin: 34px auto; }
  @media (max-width: 680px) { .lp-props { grid-template-columns: 1fr; } }

  .lp-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(215px, 1fr));
    gap: 16px; margin-top: 20px; }
  .lp-card { background: var(--ep-white); border: 1px solid var(--ep-hairline);
    border-radius: var(--ep-radius); overflow: hidden;
    transition: transform 0.15s ease, box-shadow 0.15s ease; }
  .lp-card:hover { transform: translateY(-2px); box-shadow: 0 2px 6px rgba(0,29,40,0.10); }
  .lp-card.lp-in-cart { border-color: var(--ep-lake-sea);
    box-shadow: 0 0 0 2px rgba(9,159,161,0.18); }

  .lp-step-btn { width: 34px; height: 34px; border-radius: var(--ep-radius-sm);
    border: 1px solid var(--ep-lake-sea); background: var(--ep-white); color: var(--ep-lake-sea);
    font-size: 17px; font-weight: 700; cursor: pointer; font-family: inherit; line-height: 1; }
  .lp-step-btn:hover { background: var(--ep-lake-sea); color: var(--ep-white); }
  .lp-step-btn:focus-visible, .lp-cta:focus-visible, .lp-input:focus-visible {
    outline: 2px solid var(--ep-pacific-sunset); outline-offset: 2px; }

  .lp-input { width: 100%; padding: 11px 13px; border-radius: var(--ep-radius-sm);
    border: 1px solid var(--ep-hairline); background: var(--ep-white); color: var(--ep-deep-aqua);
    font-size: 14px; font-family: inherit; box-sizing: border-box; }
  .lp-input::placeholder { color: var(--ep-text-soft); }

  /* Pacific sunset es EL color de acción de la marca. */
  .lp-cta { background: var(--ep-pacific-sunset); color: var(--ep-cream); border: none;
    border-radius: var(--ep-radius-sm); padding: 14px 28px; font-size: 15px; font-weight: 700;
    cursor: pointer; font-family: inherit; letter-spacing: 0.01em; }
  .lp-cta:hover { background: var(--ep-sunset-hover); }
  .lp-cta:disabled { opacity: 0.45; cursor: default; }

  .lp-instalar { position: fixed; z-index: 60; left: 16px; right: 16px;
    bottom: calc(16px + env(safe-area-inset-bottom));
    display: flex; align-items: center; gap: 13px; max-width: 540px; margin: 0 auto;
    padding: 13px 14px; background: var(--ep-deep-aqua); border: 1px solid var(--ep-hairline-aqua);
    border-radius: var(--ep-radius); box-shadow: 0 14px 38px rgba(0,29,40,0.40);
    animation: lp-subir 0.4s ease both; }
  .lp-instalar svg { vertical-align: -0.12em; }
  @keyframes lp-subir { from { opacity: 0; transform: translateY(14px); } to { opacity: 1; transform: none; } }
  @media (prefers-reduced-motion: reduce) { .lp-instalar { animation: none; } }
  /* Con la barra del carrito abajo, el aviso sube para no taparla. */
  .lp-instalar.lp-sobre-carrito { bottom: calc(76px + env(safe-area-inset-bottom)); }

  /* Asistente del pedido: barra de pasos, errores y botón de volver. */
  .lp-pasos { display: flex; gap: 6px; list-style: none; padding: 0; margin: 0 0 16px; }
  .lp-paso { flex: 1; display: flex; align-items: center; gap: 7px; min-width: 0;
    font-family: inherit; font-size: 12.5px; font-weight: 700; text-align: left;
    background: none; border: none; padding: 0; color: var(--ep-text-soft); cursor: default; }
  .lp-paso-num { width: 23px; height: 23px; flex-shrink: 0; border-radius: 50%;
    display: grid; place-items: center; font-size: 11.5px; font-weight: 700;
    background: var(--ep-hairline); color: var(--ep-text-soft); }
  .lp-paso-txt { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .lp-paso.es-actual { color: var(--ep-deep-aqua); }
  .lp-paso.es-actual .lp-paso-num { background: var(--ep-lake-sea); color: var(--ep-white); }
  .lp-paso.es-hecho { color: var(--ep-lake-sea); cursor: pointer; }
  .lp-paso.es-hecho .lp-paso-num { background: var(--ep-lake-sea); color: var(--ep-white); }
  .lp-paso:focus-visible { outline: 2px solid var(--ep-pacific-sunset); outline-offset: 3px; }

  .lp-error { color: var(--ep-scarlet-red); font-size: 12.5px; margin-top: 6px; }
  .lp-input.es-malo { border-color: var(--ep-scarlet-red); }

  .lp-volver { background: none; border: 1px solid var(--ep-hairline);
    border-radius: var(--ep-radius-sm); color: var(--ep-deep-aqua); font-family: inherit;
    font-size: 14.5px; font-weight: 700; padding: 13px 20px; cursor: pointer; }
  .lp-volver:hover { background: var(--ep-tint); }
  .lp-volver:focus-visible { outline: 2px solid var(--ep-pacific-sunset); outline-offset: 2px; }

  /*
   * Tirador del carrito. Es un botón entero y no una barra con un botón dentro:
   * en un teléfono, el pulgar cae en cualquier punto de los 48 px de alto, y
   * todos abren el carrito.
   */
  .lp-cartbar { position: fixed; left: 0; right: 0; bottom: 0; z-index: 50;
    width: 100%; border: none; font-family: inherit; cursor: pointer; text-align: left;
    background: var(--ep-deep-aqua); color: var(--ep-sunlight-charm);
    padding: 13px calc(24px + env(safe-area-inset-right)) calc(13px + env(safe-area-inset-bottom)) calc(24px + env(safe-area-inset-left));
    display: flex; align-items: center; justify-content: center; gap: 18px;
    box-shadow: 0 -8px 30px rgba(0,29,40,0.35); }
  .lp-cartbar:hover { background: #002d3c; }
  .lp-cartbar:focus-visible { outline: 2px solid var(--ep-pacific-sunset); outline-offset: -4px; }
  /* Cuántos lleva, sobre el icono del carrito. */
  .lp-cart-cuenta { position: absolute; top: -7px; right: -8px; min-width: 18px; height: 18px;
    padding: 0 5px; box-sizing: border-box; border-radius: 9px;
    background: var(--ep-pacific-sunset); color: var(--ep-white);
    font-size: 11px; font-weight: 700; line-height: 18px; text-align: center; }

  /*
   * El carrito. Cajón lateral en pantalla ancha y hoja inferior en el teléfono:
   * el mismo nodo, porque es el mismo carrito, y porque duplicarlo obligaría a
   * mantener dos listas de líneas que tienen que decir lo mismo.
   */
  .lp-cart-fondo { position: fixed; inset: 0; z-index: 70; border: none; padding: 0;
    background: rgba(0, 29, 40, 0.52); cursor: pointer;
    animation: lp-fundido 0.18s ease both; }
  @keyframes lp-fundido { from { opacity: 0; } to { opacity: 1; } }

  .lp-cart-panel { position: fixed; z-index: 71; top: 0; right: 0; bottom: 0;
    width: min(430px, 100%); display: flex; flex-direction: column;
    background: var(--ep-cream); color: var(--ep-deep-aqua);
    box-shadow: -14px 0 44px rgba(0,29,40,0.38);
    animation: lp-entrar-lado 0.22s ease both; }
  @keyframes lp-entrar-lado { from { transform: translateX(100%); } to { transform: none; } }

  .lp-cart-cab { display: flex; align-items: center; gap: 10px; flex-shrink: 0;
    padding: 17px 18px 14px; border-bottom: 1px solid var(--ep-hairline); }
  .lp-cart-lineas { flex: 1; overflow-y: auto; -webkit-overflow-scrolling: touch;
    padding: 2px 18px; }
  .lp-cart-pie { flex-shrink: 0; padding: 15px 18px calc(17px + env(safe-area-inset-bottom));
    border-top: 1px solid var(--ep-hairline); background: var(--ep-white); }

  /* Una línea del carrito: miniatura, nombre, cantidad y lo que suma. */
  .lp-linea { display: flex; align-items: center; gap: 12px; padding: 13px 0;
    border-bottom: 1px solid var(--ep-hairline); }
  .lp-linea:last-child { border-bottom: none; }
  .lp-linea-foto { width: 54px; height: 54px; flex-shrink: 0; border-radius: var(--ep-radius-sm);
    object-fit: cover; background: var(--ep-tint); display: grid; place-items: center;
    color: var(--ep-text-soft); }
  .lp-quitar { width: 30px; height: 30px; flex-shrink: 0; display: grid; place-items: center;
    border: none; border-radius: var(--ep-radius-sm); background: transparent;
    color: var(--ep-text-soft); cursor: pointer; }
  .lp-quitar:hover { background: rgba(154,35,39,0.10); color: var(--ep-scarlet-red); }
  .lp-quitar:focus-visible { outline: 2px solid var(--ep-pacific-sunset); outline-offset: 1px; }

  /* Pasos de media unidad dentro de una línea: más pequeños que los del catálogo. */
  .lp-step-mini { width: 28px; height: 28px; border-radius: var(--ep-radius-sm);
    border: 1px solid var(--ep-lake-sea); background: var(--ep-white); color: var(--ep-lake-sea);
    font-size: 15px; font-weight: 700; cursor: pointer; font-family: inherit; line-height: 1;
    flex-shrink: 0; }
  .lp-step-mini:hover { background: var(--ep-lake-sea); color: var(--ep-white); }
  .lp-step-mini:focus-visible { outline: 2px solid var(--ep-pacific-sunset); outline-offset: 2px; }

  @media (max-width: 560px) {
    .lp-cart-panel { top: auto; left: 0; width: auto; max-height: 88vh;
      border-radius: var(--ep-radius) var(--ep-radius) 0 0;
      box-shadow: 0 -14px 44px rgba(0,29,40,0.38);
      animation-name: lp-entrar-abajo; }
    @keyframes lp-entrar-abajo { from { transform: translateY(100%); } to { transform: none; } }
  }

  /*
   * Ficha del producto. En pantalla ancha es un modal centrado; en el teléfono
   * sube desde abajo como el carrito, porque es el gesto que ya conoce quien
   * pide por el móvil. Comparte el fondo oscuro de lp-cart-fondo a propósito:
   * dos telones distintos para dos ventanas de la misma página se notan.
   */
  .lp-ficha { position: fixed; z-index: 71; top: 50%; left: 50%;
    transform: translate(-50%, -50%);
    width: min(460px, calc(100% - 32px)); max-height: min(88vh, 760px);
    display: flex; flex-direction: column; overflow: hidden;
    background: var(--ep-cream); color: var(--ep-deep-aqua);
    border-radius: var(--ep-radius); box-shadow: 0 20px 60px rgba(0,29,40,0.42);
    animation: lp-ficha-entrar 0.2s ease both; }
  @keyframes lp-ficha-entrar {
    from { opacity: 0; transform: translate(-50%, -46%) scale(0.98); }
    to { opacity: 1; transform: translate(-50%, -50%) scale(1); } }

  .lp-ficha-foto { position: relative; flex-shrink: 0; height: 196px; overflow: hidden;
    background: linear-gradient(150deg, rgba(233,216,165,0.45) 0%, rgba(146,209,187,0.35) 100%);
    display: grid; place-items: center; color: var(--ep-text-soft); }
  /* La foto se ancla a la caja, no se centra como un item del grid: un item
     centrado no tiene altura contra la que resolver una altura en porcentaje,
     y la foto crecía hasta su proporción natural tapando nombre y botón. */
  .lp-ficha-foto img { position: absolute; inset: 0;
    width: 100%; height: 100%; object-fit: cover; display: block; }

  /* El aspa va sobre la foto, así que lleva su propio fondo para contrastar. */
  .lp-ficha-cerrar { position: absolute; top: 11px; right: 11px; width: 32px; height: 32px;
    display: grid; place-items: center; border: none; border-radius: 50%;
    background: var(--ep-white); color: var(--ep-deep-aqua); cursor: pointer;
    box-shadow: 0 2px 8px rgba(0,29,40,0.22); }
  .lp-ficha-cerrar:focus-visible { outline: 2px solid var(--ep-pacific-sunset); outline-offset: 2px; }

  .lp-ficha-cuerpo { flex: 1; overflow-y: auto; -webkit-overflow-scrolling: touch;
    padding: 16px 18px 4px; }
  .lp-ficha-pie { flex-shrink: 0; padding: 14px 18px calc(16px + env(safe-area-inset-bottom));
    border-top: 1px solid var(--ep-hairline); background: var(--ep-white); }

  .lp-grupo { margin-top: 18px; }
  .lp-grupo-nombre { font-size: 11px; font-weight: 700; letter-spacing: 0.1em;
    text-transform: uppercase; color: var(--ep-text-muted); margin-bottom: 9px; }
  .lp-opciones { display: flex; flex-wrap: wrap; gap: 8px; }

  /* Una opción elegible. Es un radio de verdad por debajo: el teclado y el
     lector de pantalla necesitan saber que de este grupo se escoge uno. */
  .lp-opcion { position: relative; }
  .lp-opcion input { position: absolute; opacity: 0; width: 100%; height: 100%;
    margin: 0; cursor: pointer; }
  .lp-opcion span { display: block; padding: 9px 14px; border-radius: var(--ep-radius-sm);
    border: 1.5px solid var(--ep-hairline); background: var(--ep-white);
    font-size: 13.5px; font-weight: 600; color: var(--ep-deep-aqua);
    transition: border-color 0.12s ease, background 0.12s ease; }
  .lp-opcion input:checked + span { border-color: var(--ep-lake-sea);
    background: var(--ep-tint); color: var(--ep-lake-sea); }
  .lp-opcion input:focus-visible + span { outline: 2px solid var(--ep-pacific-sunset);
    outline-offset: 2px; }
  .lp-opcion input:hover:not(:checked) + span { border-color: var(--ep-lake-sea); }

  /* Cuánto lleva: los pasos y, al lado, en qué se traduce. */
  .lp-ficha-cantidad { display: flex; align-items: center; gap: 12px; }
  .lp-ficha-equivale { font-size: 12.5px; color: var(--ep-text-muted);
    margin-top: 9px; line-height: 1.45; }

  @media (max-width: 560px) {
    /* Flota a 10px de los bordes, con las cuatro esquinas redondeadas: pegada
       al borde del teléfono se leía como parte de la página y no como ficha. */
    .lp-ficha { top: auto; left: 10px; right: 10px;
      bottom: calc(10px + env(safe-area-inset-bottom)); transform: none;
      width: auto; max-height: calc(92vh - 20px);
      border-radius: var(--ep-radius);
      box-shadow: 0 -14px 44px rgba(0,29,40,0.38);
      animation-name: lp-ficha-subir; }
    .lp-ficha-pie { padding-bottom: 16px; }
    @keyframes lp-ficha-subir { from { transform: translateY(100%); } to { transform: none; } }
  }

  /* La zona de la tarjeta que abre la ficha. Es un botón, pero no debe
     parecerlo: hereda tipografía y color y no pinta borde ni fondo. */
  .lp-card-abrir { display: block; width: 100%; padding: 0; border: none;
    background: none; font: inherit; color: inherit; text-align: left;
    cursor: pointer; }
  .lp-card-abrir:focus-visible { outline: 2px solid var(--ep-pacific-sunset);
    outline-offset: -2px; border-radius: var(--ep-radius); }
`
