// ─── Iconos ───────────────────────────────────────────────────────────────────

/*
 * Trazo, `currentColor` y nada de relleno: un emoji cambia de dibujo en cada
 * sistema operativo y trae su propio color, que nunca es el de la marca.
 */
export type IconoProps = { size?: number }

export function IconoPez({ size = 20 }: IconoProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M2 12c3-4.5 7-6.5 11-6.5 3.2 0 5.8 1.3 7.4 3.2.5.6.5 1.4 0 2C18.8 12.7 16.2 14 13 14 9 14 5 12 2 12Z" />
      <path d="M2 12c3 0 7 2 11 2" />
      <path d="M22 8.5 19 12l3 3.5" />
      <circle cx="16.5" cy="10.5" r=".9" fill="currentColor" stroke="none" />
    </svg>
  )
}

export function IconoBarco({ size = 20 }: IconoProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 15.5h18l-2.2 4.2a2 2 0 0 1-1.8 1.1H7a2 2 0 0 1-1.8-1.1Z" />
      <path d="M5.5 15.5V9l6.5-3 6.5 3v6.5" />
      <path d="M12 6V3" />
    </svg>
  )
}

export function IconoCuchillo({ size = 20 }: IconoProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 15 15 4l3 3c1 1 1 2.4 0 3.4L9.5 19" />
      <path d="M9.5 19 6 22l-4-4 2-3" />
    </svg>
  )
}

export function IconoMoto({ size = 20 }: IconoProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="5" cy="17" r="3" />
      <circle cx="19" cy="17" r="3" />
      <path d="M8 17h5l3.5-7H20" />
      <path d="M13 10H9.5L7 13" />
      <path d="M14.5 10 13 6h-2" />
    </svg>
  )
}

export function IconoTienda({ size = 20 }: IconoProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 10v9a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-9" />
      <path d="M3 10 4.8 4.6A1 1 0 0 1 5.7 4h12.6a1 1 0 0 1 .9.6L21 10a2.6 2.6 0 0 1-4.5 1.8A2.6 2.6 0 0 1 12 11a2.6 2.6 0 0 1-4.5.8A2.6 2.6 0 0 1 3 10Z" />
      <path d="M9.5 20v-5h5v5" />
    </svg>
  )
}

export function IconoCompartir({ size = 20 }: IconoProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 15V3" /><path d="m8 7 4-4 4 4" />
      <path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" />
    </svg>
  )
}

export function IconoAnadir({ size = 20 }: IconoProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="3" width="18" height="18" rx="4" />
      <path d="M12 8v8M8 12h8" />
    </svg>
  )
}

export function IconoCheck({ size = 14 }: IconoProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m5 13 4.5 4.5L19 7" />
    </svg>
  )
}

export function IconoCerrar({ size = 17 }: IconoProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <path d="M18 6 6 18M6 6l12 12" />
    </svg>
  )
}

export function IconoCarrito({ size = 19 }: IconoProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 8h14l-1.1 9.2a2 2 0 0 1-2 1.8H8.1a2 2 0 0 1-2-1.8Z" />
      <path d="M9 8V6.5a3 3 0 0 1 6 0V8" />
    </svg>
  )
}

export function IconoBasura({ size = 15 }: IconoProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 7h16" />
      <path d="M9.5 7V5.5a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1V7" />
      <path d="M6.5 7l.8 11.1a2 2 0 0 0 2 1.9h5.4a2 2 0 0 0 2-1.9L17.5 7" />
    </svg>
  )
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
