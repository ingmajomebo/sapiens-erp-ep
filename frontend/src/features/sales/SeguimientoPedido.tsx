import { useEffect } from 'react'
import { useQuery } from '@tanstack/react-query'
import { publicOrderApi, type EstadoSeguimiento, type SeguimientoPedidoDto } from './api/salesApi'
import { formatCOP } from '../../shared/currency'
import { CSS } from './pedidoKit'
import { IconoBarco, IconoCheck, IconoMoto, IconoTienda, Logotipo } from './pedidoIconos'
import { useFuentesDeLaMarca } from './fuentesDeLaMarca'

/**
 * Seguimiento del pedido para el cliente, sin cuenta ni contraseña: lo abre con
 * el token opaco que recibió al confirmar.
 *
 * La línea de tiempo se pinta desde los hitos que el backend guarda en
 * `sales_order_status_history` (V59). Antes solo existía el estado actual, así
 * que el cliente veía «en preparación» sin saber desde cuándo.
 *
 * NO hay mapa en vivo ni posición del domiciliario: el ERP todavía no registra
 * ni domiciliarios ni coordenadas, y dibujar un mapa sin datos sería inventarle
 * al cliente una información que nadie está midiendo.
 */

/** Los cuatro pasos que recorre un pedido que llega a término. */
const PASOS: EstadoSeguimiento[] = ['RECEIVED', 'PREPARING', 'DISPATCHED', 'DELIVERED']

/** El tercer y cuarto paso se llaman distinto según cómo lo reciba el cliente. */
function etiquetaDe(estado: EstadoSeguimiento, aDomicilio: boolean): string {
  switch (estado) {
    case 'RECEIVED': return 'Pedido recibido'
    case 'PREPARING': return 'En preparación'
    case 'DISPATCHED': return aDomicilio ? 'En camino' : 'Listo para recoger'
    case 'DELIVERED': return aDomicilio ? 'Entregado' : 'Recogido'
    case 'CANCELLED': return 'Pedido cancelado'
  }
}

function detalleDe(estado: EstadoSeguimiento, aDomicilio: boolean): string {
  switch (estado) {
    case 'RECEIVED': return 'Lo tenemos en la pizarra. Te llamamos para confirmarlo.'
    case 'PREPARING': return 'Estamos pesando y empacando tu pedido.'
    case 'DISPATCHED': return aDomicilio
      ? 'Ya salió hacia tu dirección.'
      : 'Puedes pasar a recogerlo cuando quieras.'
    case 'DELIVERED': return 'Gracias por comprarnos. Buen provecho.'
    case 'CANCELLED': return 'Este pedido no sigue adelante.'
  }
}

/** Hoy muestra solo la hora; otro día, también la fecha. */
function formatearMomento(iso: string): string {
  const fecha = new Date(iso)
  const hoy = new Date()
  const mismoDia = fecha.toDateString() === hoy.toDateString()
  const hora = fecha.toLocaleTimeString('es-CO', { hour: 'numeric', minute: '2-digit', hour12: true })
  if (mismoDia) return hora
  return `${fecha.toLocaleDateString('es-CO', { day: 'numeric', month: 'short' })} · ${hora}`
}

/** Deja el número listo para wa.me: solo dígitos. */
const soloDigitos = (s: string) => s.replace(/\D/g, '')

export function SeguimientoPedido({
  trackingToken, telefono, onVolver,
}: {
  trackingToken: string
  telefono: string
  onVolver?: () => void
}) {
  useFuentesDeLaMarca()

  const { data: pedido, isLoading, isError } = useQuery({
    queryKey: ['seguimiento-pedido', trackingToken],
    queryFn: () => publicOrderApi.track(trackingToken),
    retry: false,
    // Mientras el pedido siga vivo se refresca solo: el cliente deja la
    // pantalla abierta esperando, y recargar a mano no es razonable pedírselo.
    refetchInterval: (q) => {
      const s = q.state.data?.status
      return s === 'DELIVERED' || s === 'CANCELLED' ? false : 60_000
    },
  })

  // Solo escribe el título; devolverlo a su sitio al cerrar el seguimiento es
  // cosa de la página que lo abrió. Si ambos intentaran restaurarlo acabarían
  // pisándose: los efectos del hijo corren antes que los del padre.
  useEffect(() => {
    document.title = pedido
      ? `${pedido.number} · Encanto Pacífico`
      : 'Tu pedido · Encanto Pacífico'
  }, [pedido])

  if (isLoading) {
    return (
      <div className="lp-page" style={{ display: 'grid', placeItems: 'center' }}>
        <style>{CSS}</style>
        <div style={{ color: 'var(--ep-text-muted)', fontSize: 14 }}>Buscando tu pedido…</div>
      </div>
    )
  }

  if (isError || !pedido) {
    return (
      <div className="lp-page" style={{ display: 'grid', placeItems: 'center', padding: 24 }}>
        <style>{CSS}</style>
        <div style={{ textAlign: 'center', maxWidth: 420 }}>
          <div style={{ color: 'var(--ep-text-soft)', display: 'flex', justifyContent: 'center', marginBottom: 14 }}>
            <IconoBarco size={44} />
          </div>
          <div style={{ fontSize: 19, fontWeight: 700 }}>No encontramos este pedido</div>
          <div style={{ fontSize: 14, color: 'var(--ep-text-muted)', marginTop: 10, lineHeight: 1.6 }}>
            Puede que el enlace esté incompleto. Escríbenos y lo buscamos por ti.
          </div>
          {onVolver && (
            <button className="lp-cta" style={{ marginTop: 18 }} onClick={onVolver}>
              Volver al catálogo
            </button>
          )}
        </div>
      </div>
    )
  }

  return <Detalle pedido={pedido} telefono={telefono} onVolver={onVolver} />
}

function Detalle({
  pedido, telefono, onVolver,
}: {
  pedido: SeguimientoPedidoDto
  telefono: string
  onVolver?: () => void
}) {
  const aDomicilio = pedido.deliveryMethod === 'DELIVERY'
  const cancelado = pedido.status === 'CANCELLED'

  // Hora en que entró cada paso, si ya ocurrió. El historial es de solo
  // inserción, así que el primer registro de un estado es el bueno.
  const horaDe = new Map<string, string>()
  for (const hito of pedido.timeline) {
    if (!horaDe.has(hito.status)) horaDe.set(hito.status, hito.at)
  }
  const indiceActual = PASOS.indexOf(pedido.status)

  const mensajeWhatsapp = encodeURIComponent(
    `Hola, escribo por mi pedido ${pedido.number} de Encanto Pacífico.`)

  return (
    <div className="lp-page">
      <style>{CSS}</style>

      <header style={{ background: 'var(--ep-deep-aqua)', color: 'var(--ep-cream)' }}>
        <div className="lp-section" style={{ maxWidth: 620, padding: '26px 24px 30px' }}>
          <Logotipo alto={46} />
          <div className="lp-eyebrow" style={{ color: 'var(--ep-on-aqua-muted)', marginTop: 20 }}>
            Pedido {pedido.number}
          </div>
          <h1 style={{ fontSize: 28, fontWeight: 700, margin: '8px 0 6px', letterSpacing: '-0.01em' }}>
            {etiquetaDe(pedido.status, aDomicilio)}
          </h1>
          <div style={{ fontSize: 14, color: 'var(--ep-on-aqua-muted)', lineHeight: 1.6 }}>
            {cancelado && pedido.cancelReason
              ? pedido.cancelReason
              : detalleDe(pedido.status, aDomicilio)}
          </div>
        </div>
      </header>

      <div className="lp-section" style={{ maxWidth: 620, padding: '26px 24px 36px', display: 'flex', flexDirection: 'column', gap: 16 }}>

        {/* Línea de tiempo. Un paso cumplido lleva su hora; los que faltan,
            el mismo texto en gris, para que se vea lo que queda por delante. */}
        <div style={{ background: 'var(--ep-white)', border: '1px solid var(--ep-hairline)', borderRadius: 4, padding: '20px 22px' }}>
          {cancelado ? (
            <Fila cumplido titulo={etiquetaDe('CANCELLED', aDomicilio)}
              momento={horaDe.get('CANCELLED')} ultimo />
          ) : PASOS.map((p, i) => (
            <Fila key={p}
              cumplido={i <= indiceActual}
              actual={i === indiceActual}
              titulo={etiquetaDe(p, aDomicilio)}
              momento={horaDe.get(p)}
              ultimo={i === PASOS.length - 1} />
          ))}
        </div>

        {/* Cómo lo recibe */}
        <div style={{ background: 'var(--ep-white)', border: '1px solid var(--ep-hairline)', borderRadius: 4, padding: '18px 22px', display: 'flex', gap: 13, alignItems: 'flex-start' }}>
          <span style={{ color: 'var(--ep-lake-sea)', display: 'flex', marginTop: 2 }}>
            {aDomicilio ? <IconoMoto size={19} /> : <IconoTienda size={19} />}
          </span>
          <div style={{ fontSize: 14, lineHeight: 1.65 }}>
            <div style={{ fontWeight: 700 }}>
              {aDomicilio ? 'Envío a domicilio' : 'Recojo en el local'}
            </div>
            {aDomicilio && pedido.deliveryAddress && (
              <div style={{ color: 'var(--ep-text-muted)' }}>{pedido.deliveryAddress}</div>
            )}
            <div style={{ color: 'var(--ep-text-muted)' }}>A nombre de {pedido.customerName}</div>
          </div>
        </div>

        {/* Lo que lleva */}
        <div style={{ background: 'var(--ep-white)', border: '1px solid var(--ep-hairline)', borderRadius: 4, padding: '18px 22px' }}>
          <div className="lp-eyebrow" style={{ color: 'var(--ep-pacific-sunset)', marginBottom: 12 }}>Resumen</div>
          {pedido.lines.map((l, i) => (
            <div key={i} style={{ display: 'flex', justifyContent: 'space-between', gap: 12, fontSize: 14, padding: '5px 0' }}>
              <span>
                {l.productName} <span style={{ color: 'var(--ep-text-muted)' }}>× {l.quantity}</span>
                {/* Cómo lo pidió: llega en presentationName, que en un pedido
                    del enlace lleva lo que eligió en la ficha. */}
                {l.presentationName && (
                  <span style={{ display: 'block', fontSize: 12.5, color: 'var(--ep-lake-sea)', marginTop: 2 }}>
                    {l.presentationName}
                  </span>
                )}
              </span>
              <span style={{ fontWeight: 700, flexShrink: 0 }}>{formatCOP(l.lineTotal)}</span>
            </div>
          ))}
          {pedido.shippingCost > 0 && (
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14, padding: '5px 0', color: 'var(--ep-text-muted)' }}>
              <span>Domicilio</span><span>{formatCOP(pedido.shippingCost)}</span>
            </div>
          )}
          <div style={{
            display: 'flex', justifyContent: 'space-between', fontSize: 16, fontWeight: 700,
            borderTop: '2px solid var(--ep-deep-aqua)', marginTop: 10, paddingTop: 12,
          }}>
            <span>Total</span><span style={{ color: 'var(--ep-lake-sea)' }}>{formatCOP(pedido.total)}</span>
          </div>
          <div style={{ fontSize: 12.5, color: 'var(--ep-text-muted)', marginTop: 8, lineHeight: 1.6 }}>
            El valor final se ajusta al peso exacto al momento de empacar.
          </div>
        </div>

        <a className="lp-cta" style={{ textAlign: 'center', textDecoration: 'none', display: 'block' }}
          href={`https://wa.me/${soloDigitos(telefono)}?text=${mensajeWhatsapp}`}
          target="_blank" rel="noopener noreferrer">
          Escríbenos por WhatsApp
        </a>

        {onVolver && (
          <button type="button" className="lp-volver" onClick={onVolver}>
            Volver al catálogo
          </button>
        )}
      </div>
    </div>
  )
}

/** Un paso de la línea de tiempo. */
function Fila({
  cumplido, actual, titulo, momento, ultimo,
}: {
  cumplido: boolean
  actual?: boolean
  titulo: string
  momento?: string
  ultimo: boolean
}) {
  return (
    <div style={{ display: 'flex', gap: 13 }}>
      {/* Punto y línea que baja al siguiente paso. */}
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
        <span style={{
          width: 22, height: 22, borderRadius: '50%', flexShrink: 0,
          display: 'grid', placeItems: 'center',
          background: cumplido ? 'var(--ep-lake-sea)' : 'var(--ep-hairline)',
          color: cumplido ? 'var(--ep-white)' : 'var(--ep-text-soft)',
        }}>
          {cumplido ? <IconoCheck size={12} /> : <span style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--ep-text-soft)' }} />}
        </span>
        {!ultimo && (
          <span style={{ width: 2, flex: 1, minHeight: 22, background: cumplido ? 'var(--ep-lake-sea)' : 'var(--ep-hairline)' }} />
        )}
      </div>
      <div style={{ paddingBottom: ultimo ? 0 : 16, minWidth: 0 }}>
        <div style={{
          fontSize: 14.5, fontWeight: actual ? 800 : 700,
          color: cumplido ? 'var(--ep-deep-aqua)' : 'var(--ep-text-soft)',
        }}>
          {titulo}
        </div>
        <div style={{ fontSize: 12.5, color: 'var(--ep-text-soft)', marginTop: 2 }}>
          {momento ? formatearMomento(momento) : 'Pendiente'}
        </div>
      </div>
    </div>
  )
}
