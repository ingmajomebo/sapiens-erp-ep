/*
 * Service worker de la página de venta.
 *
 * Vive bajo /pedido/ a propósito: un service worker solo puede gobernar su
 * propia carpeta hacia abajo, así que colocándolo aquí queda encerrado en la
 * página pública y jamás toca el panel del ERP, que no es instalable ni debe
 * funcionar sin conexión.
 *
 * Se escribe a mano, sin plugin de compilación, porque el panel y la página de
 * venta comparten build: cualquier generador habría precargado el ERP entero
 * en el teléfono del cliente.
 */

const CACHE = 'encanto-pedido-v3'

/* Lo que se guarda al instalar: solo lo propio de esta carpeta. Los bundles de
   la aplicación llevan hash en el nombre y se van guardando al vuelo. */
const BASE = [
  '/pedido/app.webmanifest',
  '/pedido/icono-192.png',
  '/pedido/icono-512.png',
  '/pedido/icono-maskable.png',
  '/pedido/logotipo.png',
]

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(c => c.addAll(BASE)).then(() => self.skipWaiting()))
})

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(claves => Promise.all(claves.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})

/** El precio y las existencias nunca salen de la caché: cambian cada día. */
function esDatos(url) {
  return url.pathname.startsWith('/api/')
}

self.addEventListener('fetch', event => {
  const peticion = event.request
  if (peticion.method !== 'GET') return

  const url = new URL(peticion.url)
  if (url.origin !== self.location.origin) return
  if (esDatos(url)) return

  // Navegación: primero la red, para que un enlace recién publicado se vea al
  // instante. Sin señal, el cascarón guardado deja abrir la página.
  if (peticion.mode === 'navigate') {
    event.respondWith(
      fetch(peticion)
        .then(respuesta => {
          const copia = respuesta.clone()
          caches.open(CACHE).then(c => c.put('/index.html', copia))
          return respuesta
        })
        .catch(() => caches.match('/index.html').then(r => r || Response.error())),
    )
    return
  }

  // Cascarón (js, css, tipografías, imágenes): de la caché si está, y se
  // refresca por detrás para la próxima visita.
  event.respondWith(
    caches.match(peticion).then(guardada => {
      const red = fetch(peticion)
        .then(respuesta => {
          if (respuesta.ok) {
            const copia = respuesta.clone()
            caches.open(CACHE).then(c => c.put(peticion, copia))
          }
          return respuesta
        })
        .catch(() => guardada)
      return guardada || red
    }),
  )
})
