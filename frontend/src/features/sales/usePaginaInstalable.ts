import { useCallback, useEffect, useState } from 'react'

/**
 * Deja la página de venta instalable en el teléfono del cliente, sin arrastrar
 * el panel del ERP: el manifest y el service worker viven bajo `/pedido/`, de
 * modo que lo instalado empieza y termina en esta ruta.
 *
 * El enlace se guarda en el navegador porque el icono instalado abre en
 * `/pedido/` a secas — el manifest no puede llevar un token distinto por
 * cliente — y es la propia página la que reabre el último enlace usado.
 */

const CLAVE_ENLACE = 'encanto:ultimo-enlace-de-pedido'
const CLAVE_DESCARTE = 'encanto:instalacion-descartada'
const CLAVE_PEDIDO = 'encanto:ultimo-pedido'
/** Un «ahora no» se respeta dos semanas; después se vuelve a ofrecer. */
const DIAS_DE_SILENCIO = 14

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

/** Cómo se le ofrece la instalación a este navegador. */
export type ModoInstalacion =
  /** Ya está instalada, o este navegador no la ofrece. */
  | 'oculto'
  /** Chrome y Android: hay diálogo del sistema. */
  | 'boton'
  /** iOS: Safari no tiene diálogo, hay que explicar Compartir → Añadir. */
  | 'instrucciones'

/** El token del enlace por el que entró el cliente la última vez. */
export function ultimoEnlaceGuardado(): string | null {
  try {
    return localStorage.getItem(CLAVE_ENLACE)
  } catch {
    // Safari en navegación privada lanza al tocar localStorage.
    return null
  }
}

/**
 * El último pedido que hizo este teléfono. Se guarda para que el cliente vuelva
 * a su seguimiento sin tener que haber copiado el enlace: si cierra la pestaña
 * y reabre el icono, la página se lo ofrece.
 *
 * Es un dato del cliente en su propio dispositivo, no una credencial del
 * negocio: el token solo sirve para consultar ese pedido.
 */
export interface PedidoRecordado {
  trackingToken: string
  numero: string
  /** ISO. Pasado un tiempo deja de ofrecerse: el pedido ya se resolvió. */
  fecha: string
}

export function ultimoPedidoGuardado(): PedidoRecordado | null {
  try {
    const crudo = localStorage.getItem(CLAVE_PEDIDO)
    if (!crudo) return null
    const p = JSON.parse(crudo) as PedidoRecordado
    if (!p?.trackingToken || !p?.numero) return null
    // Una semana: más allá, el pedido ya se entregó o se canceló.
    const dias = (Date.now() - new Date(p.fecha).getTime()) / 86_400_000
    return dias > 7 ? null : p
  } catch {
    return null
  }
}

export function recordarPedido(trackingToken: string, numero: string) {
  try {
    localStorage.setItem(CLAVE_PEDIDO, JSON.stringify({
      trackingToken, numero, fecha: new Date().toISOString(),
    } satisfies PedidoRecordado))
  } catch {
    // Sin almacenamiento el seguimiento sigue abierto por el enlace de la URL.
  }
}

function guardarEnlace(token: string) {
  try {
    localStorage.setItem(CLAVE_ENLACE, token)
  } catch {
    // Sin memoria no se puede instalar con sentido, pero la página sigue.
  }
}

function descartadaRecientemente(): boolean {
  try {
    const guardado = localStorage.getItem(CLAVE_DESCARTE)
    if (!guardado) return false
    const cuando = Number(guardado)
    return Number.isFinite(cuando) && Date.now() - cuando < DIAS_DE_SILENCIO * 24 * 60 * 60 * 1000
  } catch {
    return false
  }
}

function yaInstalada(): boolean {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    // Safari en iOS no implementa display-mode: standalone.
    ('standalone' in window.navigator && Boolean(window.navigator.standalone))
  )
}

function esIOS(): boolean {
  const ua = window.navigator.userAgent
  // El iPad con iPadOS 13+ se presenta como Mac: se delata por el táctil.
  const iPadModerno = /Macintosh/.test(ua) && window.navigator.maxTouchPoints > 1
  return /iPhone|iPod|iPad/.test(ua) || iPadModerno
}

export function usePaginaInstalable(token: string) {
  const [evento, setEvento] = useState<BeforeInstallPromptEvent | null>(null)
  // Todo lo que decide el modo se sabe ya en el primer render; lo único que
  // llega después es el evento de Chrome, y de eso se encarga el efecto.
  const [modo, setModo] = useState<ModoInstalacion>(() => {
    if (yaInstalada() || descartadaRecientemente()) return 'oculto'
    return esIOS() ? 'instrucciones' : 'oculto'
  })

  // El manifest no se pone en index.html: ahí haría instalable también el
  // panel. Se engancha solo mientras esta página está en pantalla.
  useEffect(() => {
    const link = document.createElement('link')
    link.rel = 'manifest'
    link.href = '/pedido/app.webmanifest'
    document.head.appendChild(link)

    const tema = document.createElement('meta')
    tema.name = 'theme-color'
    tema.content = '#001d28'   // deep aqua del brand book
    document.head.appendChild(tema)

    return () => {
      link.remove()
      tema.remove()
    }
  }, [])

  useEffect(() => {
    if (token) guardarEnlace(token)
  }, [token])

  useEffect(() => {
    if (!('serviceWorker' in navigator)) return
    // El alcance sale de la carpeta del archivo: encerrado en /pedido/.
    navigator.serviceWorker.register('/pedido/sw.js').catch(() => {
      // Sin service worker la página funciona igual; solo deja de instalarse.
    })
  }, [])

  useEffect(() => {
    if (modo === 'instrucciones' || yaInstalada() || descartadaRecientemente()) return

    function alPoderInstalar(e: Event) {
      // Sin esto Chrome muestra su propia barra, que no es de la marca.
      e.preventDefault()
      setEvento(e as BeforeInstallPromptEvent)
      setModo('boton')
    }

    function alInstalar() {
      setModo('oculto')
      setEvento(null)
    }

    window.addEventListener('beforeinstallprompt', alPoderInstalar)
    window.addEventListener('appinstalled', alInstalar)
    return () => {
      window.removeEventListener('beforeinstallprompt', alPoderInstalar)
      window.removeEventListener('appinstalled', alInstalar)
    }
  }, [modo])

  const descartar = useCallback(() => {
    try {
      localStorage.setItem(CLAVE_DESCARTE, String(Date.now()))
    } catch {
      // Sin memoria el aviso volverá a salir; no es motivo para romper nada.
    }
    setModo('oculto')
  }, [])

  const instalar = useCallback(async () => {
    if (!evento) return
    await evento.prompt()
    const { outcome } = await evento.userChoice
    // El evento no se puede reutilizar: Chrome manda otro si hace falta.
    setEvento(null)
    if (outcome === 'accepted') setModo('oculto')
    else descartar()
  }, [evento, descartar])

  return { modo, instalar, descartar }
}
