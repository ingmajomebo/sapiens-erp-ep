import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useQuery, useMutation } from '@tanstack/react-query'
import { publicOrderApi, type PublicProductDto, type SalesOrderDto, type DeliveryMethod } from './api/salesApi'
import { productImageSrc } from '../catalog/api/productApi'
import { formatCOP } from '../../shared/currency'
import { usePaginaInstalable, recordarPedido, ultimoPedidoGuardado } from './usePaginaInstalable'
import { SeguimientoPedido } from './SeguimientoPedido'
import { UNIT_LABELS, MARCA, CSS } from './pedidoKit'
import {
  IconoPez, IconoBarco, IconoCuchillo, IconoMoto, IconoTienda,
  IconoCompartir, IconoAnadir, IconoCheck, IconoCerrar,
} from './pedidoIconos'

/**
 * Canal público de pedidos (REQ-VEN-001) — página de venta de Encanto Pacífico.
 * Página standalone (sin autenticación) accesible en /pedido/{token}.
 *
 * Todo texto visible pasa por `sf()`, de modo que el negocio puede cambiarlo
 * desde Ajustes › Página de venta. Los respaldos de este archivo son los datos
 * verificados de la marca (Brand Guideline), no texto de plantilla: si los
 * ajustes están vacíos —un entorno nuevo, una base recién creada— la página
 * tiene que verse correcta igual.
 */


/**
 * Invitación a dejar la página en la pantalla de inicio. Se cierra y quien
 * dijo que no queda en paz dos semanas.
 */
function AvisoInstalar({ token, sobreCarrito }: { token: string; sobreCarrito: boolean }) {
  const { modo, instalar, descartar } = usePaginaInstalable(token)
  if (modo === 'oculto') return null

  return (
    <aside className={`lp-instalar${sobreCarrito ? ' lp-sobre-carrito' : ''}`}
      role="complementary" aria-label="Instalar la página de pedidos">
      <img src="/pedido/icono-192.png" alt="" width={42} height={42}
        style={{ borderRadius: 9, flexShrink: 0 }} />
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 14, fontWeight: 800, color: '#fff' }}>Pide con un solo toque</div>
        <div style={{ fontSize: 12.5, color: '#BFE0E2', lineHeight: 1.45, marginTop: 2 }}>
          {modo === 'boton' ? (
            'Deja Encanto Pacífico en tu pantalla de inicio.'
          ) : (
            <>
              Toca <IconoCompartir size={13} /> <b>Compartir</b> y luego{' '}
              <IconoAnadir size={13} /> <b>Añadir a pantalla de inicio</b>.
            </>
          )}
        </div>
      </div>
      {modo === 'boton' && (
        <button className="lp-cta" style={{ background: '#FF6B4A', padding: '10px 18px', fontSize: 13, flexShrink: 0 }}
          onClick={() => void instalar()}>
          Instalar
        </button>
      )}
      <button type="button" onClick={descartar} aria-label="Ahora no"
        style={{
          flexShrink: 0, width: 30, height: 30, display: 'grid', placeItems: 'center',
          border: 0, borderRadius: '50%', background: 'transparent', color: '#7FB3B8', cursor: 'pointer',
        }}>
        <IconoCerrar />
      </button>
    </aside>
  )
}

// ─── Piezas ───────────────────────────────────────────────────────────────────

function Waves({ fill }: { fill: string }) {
  return (
    <svg className="lp-waves" viewBox="0 0 1440 70" preserveAspectRatio="none" aria-hidden="true" style={{ height: 54 }}>
      <path d="M0,40 C240,80 480,0 720,30 C960,60 1200,10 1440,40 L1440,70 L0,70 Z" fill={fill} />
    </svg>
  )
}

function Prop({ icon, title, text }: { icon: ReactNode; title: string; text: string }) {
  return (
    <div style={{ background: '#fff', border: '1px solid #DCE8E9', borderRadius: 14, padding: '20px 20px 18px' }}>
      <div style={{
        width: 42, height: 42, borderRadius: '50%', background: '#E7F3F4', display: 'flex',
        alignItems: 'center', justifyContent: 'center', marginBottom: 12, color: '#0E7C86',
      }}>{icon}</div>
      <div style={{ fontSize: 14.5, fontWeight: 800, marginBottom: 5 }}>{title}</div>
      <div style={{ fontSize: 13, color: '#4A6572', lineHeight: 1.55 }}>{text}</div>
    </div>
  )
}

function ProductCard({ product, qty, onChange }: {
  product: PublicProductDto
  qty: number
  onChange: (next: number) => void
}) {
  const img = productImageSrc(product.imageUrl)
  const unit = UNIT_LABELS[product.unitOfMeasure] ?? product.unitOfMeasure
  return (
    <div className={`lp-card${qty > 0 ? ' lp-in-cart' : ''}`}>
      <div style={{
        height: 128, background: 'linear-gradient(150deg, #DCEDEE 0%, #BFE0E2 100%)',
        display: 'flex', alignItems: 'center', justifyContent: 'center', position: 'relative',
      }}>
        {img
          ? <img src={img} alt={product.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
          : <span style={{ color: '#7FB3B8' }}><IconoPez size={46} /></span>}
        <span style={{
          position: 'absolute', top: 10, left: 10, background: '#FF6B4A', color: '#fff',
          fontSize: 10, fontWeight: 800, letterSpacing: '0.1em', padding: '3px 8px', borderRadius: 20,
        }}>FRESCO HOY</span>
      </div>
      <div style={{ padding: '13px 15px 15px' }}>
        <div style={{ fontSize: 15, fontWeight: 800, lineHeight: 1.25 }}>{product.name}</div>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 4, margin: '5px 0 13px' }}>
          <span style={{ fontSize: 17, fontWeight: 800, color: '#0E7C86' }}>{formatCOP(product.salePrice)}</span>
          <span className="lp-serif" style={{ fontSize: 12.5, color: '#4A6572' }}>el {unit}</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button className="lp-step-btn" aria-label={`Quitar ${product.name}`}
            onClick={() => onChange(Math.max(0, qty - 0.5))}>−</button>
          <div style={{
            flex: 1, textAlign: 'center', fontSize: 14.5, fontWeight: 800,
            color: qty > 0 ? '#0B2436' : '#7C97A3',
          }}>
            {qty > 0 ? `${qty} ${unit}` : `0 ${unit}`}
          </div>
          <button className="lp-step-btn" aria-label={`Añadir ${product.name}`}
            onClick={() => onChange(qty + 0.5)}>+</button>
        </div>
      </div>
    </div>
  )
}

// ─── Página ───────────────────────────────────────────────────────────────────

export function PublicOrderPage({ token }: { token: string }) {
  const [quantities, setQuantities] = useState<Record<string, number>>({})
  const [contactName, setContactName] = useState('')
  const [contactPhone, setContactPhone] = useState('')
  const [contactEmail, setContactEmail] = useState('')
  const [notes, setNotes] = useState('')
  const [deliveryMethod, setDeliveryMethod] = useState<DeliveryMethod>('PICKUP')
  const [deliveryAddress, setDeliveryAddress] = useState('')
  const [confirmed, setConfirmed] = useState<SalesOrderDto | null>(null)
  // Paso del asistente (1 pedido · 2 entrega · 3 datos). `tocado` guarda si el
  // cliente ya intentó avanzar: los errores no se pintan antes de eso, para no
  // recibirlo con un formulario en rojo.
  const [paso, setPaso] = useState(1)
  const [tocado, setTocado] = useState(false)
  /**
   * Token del pedido que se está siguiendo. Entra por `?pedido=` —el enlace que
   * el cliente guarda o comparte— y también cuando acaba de confirmar uno.
   */
  const [rastreando, setRastreando] = useState<string | null>(
    () => new URLSearchParams(window.location.search).get('pedido'))
  // El último pedido de este teléfono, para ofrecerle volver a él.
  const [pedidoRecordado] = useState(() => ultimoPedidoGuardado())
  const orderRef = useRef<HTMLDivElement>(null)
  const catalogRef = useRef<HTMLDivElement>(null)

  // El título del documento es el del panel; aquí manda la marca de la tienda.
  // Depende de `rastreando` porque el seguimiento escribe el suyo: al cerrarlo
  // hay que volver a poner este, y al salir de la página, el del panel.
  const tituloDelPanel = useRef(document.title)
  useEffect(() => {
    const original = tituloDelPanel.current
    if (!rastreando) document.title = 'Encanto Pacífico · Haz tu pedido'
    return () => { document.title = original }
  }, [rastreando])

  const { data: catalog, isLoading, isError } = useQuery({
    queryKey: ['public-catalog', token],
    queryFn: () => publicOrderApi.catalog(token),
    retry: false,
  })

  /**
   * Texto configurable desde Ajustes › Página de venta. El fallback mantiene
   * la página en pie si la clave todavía no existe en la base de datos.
   */
  const sf = (key: string, fallback: string) =>
    catalog?.storefront?.[key]?.trim() || fallback

  const submitMut = useMutation({
    mutationFn: () => publicOrderApi.create(token, {
      contactName: contactName.trim() || undefined,
      contactEmail: contactEmail.trim() || undefined,
      contactPhone: contactPhone.trim() || undefined,
      notes: notes.trim() || undefined,
      deliveryMethod,
      deliveryAddress: deliveryMethod === 'DELIVERY' ? deliveryAddress.trim() : undefined,
      lines: Object.entries(quantities)
        .filter(([, q]) => q > 0)
        .map(([productId, quantity]) => ({ productId, quantity })),
    }),
    onSuccess: order => {
      setConfirmed(order)
      if (order.trackingToken) recordarPedido(order.trackingToken, order.orderNumber)
      window.scrollTo({ top: 0 })
    },
  })

  const selected = useMemo(() =>
    Object.entries(quantities)
      .filter(([, q]) => q > 0)
      .map(([id, q]) => ({ product: catalog?.products.find(p => p.id === id), qty: q }))
      .filter((s): s is { product: PublicProductDto; qty: number } => !!s.product),
    [quantities, catalog])

  const total = selected.reduce((acc, s) => acc + s.product.salePrice * s.qty, 0)

  /**
   * Validación del asistente. El nombre y el teléfono no eran obligatorios
   * antes: un pedido sin forma de llamar al cliente no se puede confirmar, y
   * la propia página promete que lo confirmamos por teléfono.
   */
  const errores: Record<string, string> = {}
  if (selected.length === 0) {
    errores.lineas = sf('error_lineas', 'Añade al menos un producto para seguir.')
  }
  if (deliveryMethod === 'DELIVERY' && !deliveryAddress.trim()) {
    errores.direccion = sf('error_direccion', 'Escribe la dirección donde te lo llevamos.')
  }
  if (!contactName.trim()) {
    errores.nombre = sf('error_nombre', 'Dinos a nombre de quién va el pedido.')
  }
  if (contactPhone.replace(/\D/g, '').length < 7) {
    errores.telefono = sf('error_telefono', 'Déjanos un teléfono para confirmarte la entrega.')
  }

  // Qué revisa cada paso. El envío final los revisa todos.
  const CAMPOS_POR_PASO: Record<number, string[]> = {
    1: ['lineas'],
    2: ['direccion'],
    3: ['nombre', 'telefono'],
  }
  const pasoValido = (n: number) => CAMPOS_POR_PASO[n].every(k => !errores[k])
  const malo = (k: string) => tocado && !!errores[k]

  const irAlPaso = (n: number) => {
    setPaso(n)
    setTocado(false)
    orderRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }
  const continuar = () => (pasoValido(paso) ? irAlPaso(paso + 1) : setTocado(true))
  const enviar = () =>
    Object.keys(errores).length === 0 ? submitMut.mutate() : setTocado(true)

  /**
   * Abre y cierra el seguimiento dejando la URL en claro. Se usa
   * `replaceState` en vez de una ruta propia porque el service worker y el
   * manifest tienen por ámbito `/pedido/`: una ruta nueva fuera de ahí dejaría
   * la pantalla fuera de lo instalado.
   */
  const abrirSeguimiento = (t: string) => {
    setRastreando(t)
    window.history.replaceState(null, '', `${window.location.pathname}?pedido=${t}`)
    window.scrollTo({ top: 0 })
  }
  const cerrarSeguimiento = () => {
    setRastreando(null)
    window.history.replaceState(null, '', window.location.pathname)
  }

  // ── Estados terminales ──────────────────────────────────────────────────────

  // El seguimiento va antes que la carga del catálogo: quien entra por el
  // enlace de su pedido no tiene por qué esperar a los productos del día.
  if (rastreando) {
    return (
      <SeguimientoPedido
        trackingToken={rastreando}
        telefono={catalog?.storefront?.footer_phone?.trim() || MARCA.telefono}
        onVolver={cerrarSeguimiento} />
    )
  }

  if (isLoading) {
    return (
      <div className="lp-page" style={{ display: 'grid', placeItems: 'center' }}>
        <style>{CSS}</style>
        <div style={{ color: '#4A6572', fontSize: 14 }}>Preparando lo de hoy…</div>
      </div>
    )
  }

  if (isError || !catalog) {
    return (
      <div className="lp-page" style={{ display: 'grid', placeItems: 'center', padding: 24 }}>
        <style>{CSS}</style>
        <div style={{ textAlign: 'center', maxWidth: 420 }}>
          <div style={{ color: '#7FB3B8', display: 'flex', justifyContent: 'center', marginBottom: 14 }}>
            <IconoBarco size={44} />
          </div>
          <div style={{ fontSize: 19, fontWeight: 800 }}>Este enlace de pedido no es válido o fue desactivado</div>
          <div style={{ fontSize: 14, color: '#4A6572', marginTop: 10, lineHeight: 1.6 }}>
            Pídenos un enlace actualizado y vuelve a intentarlo.
          </div>
        </div>
      </div>
    )
  }

  if (confirmed) {
    return (
      <div className="lp-page">
        <style>{CSS}</style>
        <div className="lp-hero" style={{ paddingBottom: 0 }}>
          <div className="lp-hero-inner" style={{ textAlign: 'center', padding: '30px 0 10px' }}>
            <div className="lp-eyebrow" style={{ color: '#BFE0E2' }}>{sf('confirm_eyebrow', 'Pedido recibido')}</div>
            <h1 style={{ margin: '18px 0 10px' }}>{sf('confirm_title', 'Gracias por tu pedido')}</h1>
            <div style={{ fontSize: 15.5, color: '#BFE0E2', lineHeight: 1.6 }}>
              Tu pedido <b style={{ color: '#fff' }}>{confirmed.orderNumber}</b> ya está en la pizarra.<br />
              {sf('confirm_message', 'Te llamamos para confirmar la entrega.')}
            </div>
          </div>
          <Waves fill="#F2F7F7" />
        </div>
        <div className="lp-section" style={{ maxWidth: 520, paddingTop: 26, paddingBottom: 60 }}>
          <div style={{ background: '#fff', border: '1px solid #DCE8E9', borderRadius: 16, padding: '20px 24px' }}>
            <div className="lp-eyebrow" style={{ color: '#0E7C86', marginBottom: 12 }}>Resumen</div>
            {confirmed.lines.map(l => (
              <div key={l.productId} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14, padding: '6px 0' }}>
                <span>{l.productName} <span className="lp-serif" style={{ color: '#4A6572' }}>× {l.quantity}</span></span>
                <span style={{ fontWeight: 700 }}>{formatCOP(l.lineTotal)}</span>
              </div>
            ))}
            <div style={{
              display: 'flex', justifyContent: 'space-between', fontSize: 16, fontWeight: 800,
              borderTop: '2px solid #0B2436', marginTop: 10, paddingTop: 12,
            }}>
              <span>{sf('order_total_label', 'Total estimado')}</span><span style={{ color: '#0E7C86' }}>{formatCOP(confirmed.total)}</span>
            </div>
            <div className="lp-serif" style={{ fontSize: 12.5, color: '#4A6572', marginTop: 10 }}>
              {sf('confirm_note', 'El valor final se ajusta al peso exacto al momento de empacar.')}
            </div>
          </div>

          {/* El pedido queda consultable sin cuenta. Si el backend no devolvió
              token —un entorno antiguo— no se ofrece un botón que no funciona. */}
          {confirmed.trackingToken && (
            <button type="button" className="lp-cta" style={{ width: '100%', marginTop: 14 }}
              onClick={() => abrirSeguimiento(confirmed.trackingToken!)}>
              {sf('confirm_track', 'Seguir mi pedido')}
            </button>
          )}
        </div>
      </div>
    )
  }

  // ── Storefront ─────────────────────────────────────────────────────────────
  const tickerItems = catalog.products.map(p =>
    `${p.name.toUpperCase()} · ${formatCOP(p.salePrice)}/${UNIT_LABELS[p.unitOfMeasure] ?? ''}`)
  const ticker = tickerItems.length > 0 ? tickerItems.join('   ✦   ') + '   ✦   ' : ''

  return (
    <div className="lp-page" style={{ paddingBottom: selected.length > 0 ? 80 : 0 }}>
      <style>{CSS}</style>

      {/* Hero: la portada de la página de venta */}
      <header className="lp-hero">
        <div className="lp-hero-inner">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
              <IconoPez size={22} />
              <span style={{ fontWeight: 800, fontSize: 15, letterSpacing: '0.12em' }}>{sf('brand_name', MARCA.nombre)}</span>
            </div>
            <span className="lp-eyebrow" style={{ color: '#BFE0E2' }}>
              {catalog.label ?? 'Pedidos en línea'}
            </span>
          </div>

          <h1>
            {sf('hero_title_1', `${MARCA.lema},`)}<br />
            <em className="lp-serif">{sf('hero_title_2', 'fresco del Pacífico.')}</em>
          </h1>
          <p style={{ fontSize: 16, color: '#BFE0E2', maxWidth: 480, lineHeight: 1.65, margin: '0 0 26px' }}>
            {sf('hero_subtitle', `${MARCA.descripcion} Pide ahora y te lo preparamos como lo quieras: limpio, en filetes o en postas.`)}
          </p>
          <button className="lp-cta" style={{ background: '#FF6B4A', marginBottom: 8 }}
            onClick={() => catalogRef.current?.scrollIntoView({ behavior: 'smooth' })}>
            {sf('hero_cta', 'Ver lo de hoy ↓')}
          </button>
        </div>
        <Waves fill="#F2F7F7" />
      </header>

      {/* Cinta con los precios de hoy */}
      {ticker && (
        <div className="lp-ticker" role="marquee" aria-label="Precios de hoy">
          <div className="lp-ticker-track">
            <span>{ticker}</span><span aria-hidden="true">{ticker}</span>
          </div>
        </div>
      )}

      {/* Propuesta de valor */}
      <div className="lp-section">
        <div className="lp-props">
          <Prop icon={<IconoBarco />} title={sf('prop1_title', 'Pesca artesanal del Pacífico')}
            text={sf('prop1_text', 'Traído por pescadores artesanales del Chocó. Lo que ves es lo que hay hoy.')} />
          <Prop icon={<IconoCuchillo />} title={sf('prop2_title', 'Preparado a tu gusto')}
            text={sf('prop2_text', 'Dinos en las notas cómo lo quieres: entero, limpio, en filetes o en postas.')} />
          <Prop icon={<IconoMoto />} title={sf('prop3_title', 'Recoges o te lo llevamos')}
            text={sf('prop3_text', 'Confirmamos tu pedido por teléfono y coordinamos la entrega contigo.')} />
        </div>
      </div>

      {/* Género del día */}
      {/* Quien ya pidió esta semana entra buscando su pedido, no el catálogo.
          Se le ofrece arriba, sin que tenga que haber guardado el enlace. */}
      {pedidoRecordado && (
        <div className="lp-section" style={{ paddingTop: 16, paddingBottom: 0 }}>
          <button type="button" onClick={() => abrirSeguimiento(pedidoRecordado.trackingToken)}
            style={{
              width: '100%', display: 'flex', alignItems: 'center', gap: 11,
              background: '#E7F3F4', border: '1.5px solid #BFE0E2', borderRadius: 12,
              padding: '13px 16px', cursor: 'pointer', fontFamily: 'inherit',
              fontSize: 13.5, color: '#0B2436', textAlign: 'left',
            }}>
            <span style={{ color: '#0E7C86', display: 'flex' }}><IconoBarco size={18} /></span>
            <span style={{ flex: 1 }}>
              Tu pedido <b>{pedidoRecordado.numero}</b> sigue en curso
            </span>
            <span style={{ color: '#0E7C86', fontWeight: 800 }}>Ver estado →</span>
          </button>
        </div>
      )}

      <div className="lp-section" ref={catalogRef} style={{ paddingTop: 6 }}>
        <div className="lp-eyebrow" style={{ color: '#FF6B4A' }}>{sf('catalog_eyebrow', 'Lo de hoy')}</div>
        <h2 style={{ fontSize: 27, fontWeight: 800, margin: '8px 0 0', letterSpacing: '-0.01em' }}>
          {sf('catalog_title', 'Elige y dinos cuánto')}
        </h2>
        <div className="lp-grid">
          {catalog.products.map(p => (
            <ProductCard key={p.id} product={p} qty={quantities[p.id] ?? 0}
              onChange={next => setQuantities(prev => ({ ...prev, [p.id]: next }))} />
          ))}
        </div>
        {catalog.products.length === 0 && (
          <div style={{ textAlign: 'center', color: '#4A6572', padding: 40 }}>
            {sf('catalog_empty', 'Hoy no hay productos publicados. Vuelve a intentarlo más tarde.')}
          </div>
        )}
      </div>

      {/*
        Tu pedido, en tres pasos. Antes era un solo bloque que pedía productos,
        método de entrega, dirección, nombre, teléfono, email y notas de golpe:
        en un teléfono eso es una pared de campos. Ahora cada paso pregunta una
        cosa y no deja pasar sin lo imprescindible de ese paso.
      */}
      <div className="lp-section" ref={orderRef} style={{ maxWidth: 620, padding: '44px 24px 30px' }}>
        <div className="lp-eyebrow" style={{ color: '#FF6B4A' }}>{sf('order_eyebrow', 'Tu pedido')}</div>
        <h2 style={{ fontSize: 27, fontWeight: 800, margin: '8px 0 16px', letterSpacing: '-0.01em' }}>
          {[
            sf('paso1_title', 'Revisa lo que llevas'),
            sf('paso2_title', '¿Cómo lo recibes?'),
            sf('paso3_title', '¿A nombre de quién va?'),
          ][paso - 1]}
        </h2>

        {/* Un paso ya recorrido se puede volver a abrir; los que faltan no, o
            se saltaría su validación. */}
        <ol className="lp-pasos">
          {[
            sf('paso1_label', 'Pedido'),
            sf('paso2_label', 'Entrega'),
            sf('paso3_label', 'Datos'),
          ].map((etiqueta, i) => {
            const n = i + 1
            const hecho = n < paso
            return (
              <li key={n} style={{ display: 'flex', flex: 1, minWidth: 0 }}>
                <button type="button" disabled={!hecho}
                  className={`lp-paso${n === paso ? ' es-actual' : ''}${hecho ? ' es-hecho' : ''}`}
                  aria-current={n === paso ? 'step' : undefined}
                  onClick={() => irAlPaso(n)}>
                  <span className="lp-paso-num" aria-hidden="true">{hecho ? <IconoCheck /> : n}</span>
                  <span className="lp-paso-txt">{etiqueta}</span>
                </button>
              </li>
            )
          })}
        </ol>

        <div style={{ background: '#fff', border: '1px solid #DCE8E9', borderRadius: 16, padding: '20px 24px' }}>

          {/* ── Paso 1 · lo que lleva ─────────────────────────────────────── */}
          {paso === 1 && (
            selected.length === 0 ? (
              <div style={{ fontSize: 14, color: '#4A6572', padding: '6px 0' }}>
                {sf('order_empty', 'Aún no has elegido nada — añade productos con los botones + de arriba.')}
              </div>
            ) : (
              <>
                {selected.map(({ product, qty }) => (
                  <div key={product.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 14, padding: '6px 0' }}>
                    <span>{product.name} <span className="lp-serif" style={{ color: '#4A6572' }}>× {qty} {UNIT_LABELS[product.unitOfMeasure] ?? ''}</span></span>
                    <span style={{ fontWeight: 700 }}>{formatCOP(product.salePrice * qty)}</span>
                  </div>
                ))}
                <div style={{
                  display: 'flex', justifyContent: 'space-between', fontSize: 16, fontWeight: 800,
                  borderTop: '2px solid #0B2436', marginTop: 10, paddingTop: 12,
                }}>
                  <span>{sf('order_total_label', 'Total estimado')}</span>
                  <span style={{ color: '#0E7C86' }}>{formatCOP(total)}</span>
                </div>
                <div style={{ fontSize: 12.5, color: '#4A6572', marginTop: 8, lineHeight: 1.6 }}>
                  {sf('order_weight_note', 'El valor final se ajusta al peso exacto al momento de empacar.')}
                </div>
              </>
            )
          )}

          {/* ── Paso 2 · cómo lo recibe ───────────────────────────────────── */}
          {paso === 2 && (
            <>
              <div style={{ display: 'flex', gap: 10 }}>
                {([
                  ['PICKUP', sf('pickup_label', 'Recojo en el local'), <IconoTienda key="t" size={17} />],
                  ['DELIVERY', sf('delivery_label', 'Envío a domicilio'), <IconoMoto key="m" size={17} />],
                ] as [DeliveryMethod, string, ReactNode][]).map(([m, label, icono]) => (
                  <button key={m} type="button" onClick={() => setDeliveryMethod(m)}
                    aria-pressed={deliveryMethod === m}
                    style={{
                      flex: 1, padding: '14px 10px', borderRadius: 10, cursor: 'pointer', fontFamily: 'inherit',
                      fontSize: 13.5, fontWeight: deliveryMethod === m ? 800 : 600,
                      border: deliveryMethod === m ? '2px solid #0E7C86' : '1.5px solid #DCE8E9',
                      background: deliveryMethod === m ? '#E7F3F4' : '#fff', color: '#0B2436',
                      display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 7,
                    }}>
                    <span style={{ color: '#0E7C86', display: 'flex' }}>{icono}</span>{label}
                  </button>
                ))}
              </div>

              {deliveryMethod === 'DELIVERY' ? (
                <div style={{ marginTop: 14 }}>
                  <label htmlFor="lp-direccion" style={{ display: 'block', fontSize: 13, fontWeight: 700, marginBottom: 7 }}>
                    {sf('address_label', 'Dirección de entrega')}
                  </label>
                  <input id="lp-direccion" className={`lp-input${malo('direccion') ? ' es-malo' : ''}`}
                    autoComplete="street-address"
                    aria-invalid={malo('direccion') || undefined}
                    placeholder={sf('address_placeholder', 'Calle, número, barrio y punto de referencia')}
                    value={deliveryAddress} onChange={e => setDeliveryAddress(e.target.value)} />
                  {malo('direccion') && <div className="lp-error">{errores.direccion}</div>}
                </div>
              ) : (
                <div style={{ fontSize: 13.5, color: '#4A6572', marginTop: 14, lineHeight: 1.6 }}>
                  {sf('pickup_note', 'Te avisamos cuando esté empacado y listo para recoger.')}
                </div>
              )}
            </>
          )}

          {/* ── Paso 3 · con quién hablamos ───────────────────────────────── */}
          {paso === 3 && (
            <>
              {/* Recuento corto antes de enviar: qué lleva, cuánto y cómo lo recibe. */}
              <div style={{
                background: '#F2F8F8', border: '1px solid #DCE8E9', borderRadius: 11,
                padding: '11px 14px', fontSize: 13, color: '#4A6572', lineHeight: 1.7, marginBottom: 16,
              }}>
                <b style={{ color: '#0B2436' }}>{selected.length}</b>
                {selected.length === 1 ? ' producto · ' : ' productos · '}
                <b style={{ color: '#0E7C86' }}>{formatCOP(total)}</b><br />
                {deliveryMethod === 'DELIVERY'
                  ? `${sf('delivery_label', 'Envío a domicilio')} · ${deliveryAddress.trim()}`
                  : sf('pickup_label', 'Recojo en el local')}
                {' · '}
                <button type="button" onClick={() => irAlPaso(deliveryMethod === 'DELIVERY' ? 2 : 1)}
                  style={{
                    background: 'none', border: 'none', padding: 0, cursor: 'pointer',
                    fontFamily: 'inherit', fontSize: 13, fontWeight: 700,
                    color: '#0E7C86', textDecoration: 'underline',
                  }}>
                  {sf('review_edit', 'cambiar')}
                </button>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div>
                  <label htmlFor="lp-nombre" style={{ display: 'block', fontSize: 13, fontWeight: 700, marginBottom: 7 }}>
                    {sf('name_label', 'Tu nombre')}
                  </label>
                  <input id="lp-nombre" className={`lp-input${malo('nombre') ? ' es-malo' : ''}`}
                    autoComplete="name" aria-invalid={malo('nombre') || undefined}
                    value={contactName} onChange={e => setContactName(e.target.value)} />
                  {malo('nombre') && <div className="lp-error">{errores.nombre}</div>}
                </div>
                <div>
                  <label htmlFor="lp-telefono" style={{ display: 'block', fontSize: 13, fontWeight: 700, marginBottom: 7 }}>
                    {sf('phone_label', 'Teléfono')}
                  </label>
                  <input id="lp-telefono" className={`lp-input${malo('telefono') ? ' es-malo' : ''}`}
                    type="tel" inputMode="tel" autoComplete="tel"
                    aria-invalid={malo('telefono') || undefined}
                    value={contactPhone} onChange={e => setContactPhone(e.target.value)} />
                  {malo('telefono') && <div className="lp-error">{errores.telefono}</div>}
                </div>
                <div style={{ gridColumn: '1 / -1' }}>
                  <label htmlFor="lp-email" style={{ display: 'block', fontSize: 13, fontWeight: 700, marginBottom: 7 }}>
                    {sf('email_label', 'Email (opcional)')}
                  </label>
                  <input id="lp-email" className="lp-input" type="email" autoComplete="email"
                    value={contactEmail} onChange={e => setContactEmail(e.target.value)} />
                </div>
                <div style={{ gridColumn: '1 / -1' }}>
                  <label htmlFor="lp-notas" style={{ display: 'block', fontSize: 13, fontWeight: 700, marginBottom: 7 }}>
                    {sf('notes_label', 'Algo que debamos saber')}
                  </label>
                  <textarea id="lp-notas" className="lp-input" style={{ minHeight: 62, resize: 'vertical' }}
                    placeholder={sf('notes_placeholder', '¿Cómo lo preparamos? ¿A qué hora pasas a recogerlo?')}
                    value={notes} onChange={e => setNotes(e.target.value)} />
                </div>
              </div>
            </>
          )}

          {/* ── Navegación ────────────────────────────────────────────────── */}
          <div style={{ display: 'flex', gap: 10, marginTop: 18 }}>
            {paso > 1 && (
              <button type="button" className="lp-volver" onClick={() => irAlPaso(paso - 1)}>
                {sf('wizard_back', 'Atrás')}
              </button>
            )}
            {paso < 3 ? (
              <button type="button" className="lp-cta" style={{ flex: 1 }} onClick={continuar}>
                {sf('wizard_next', 'Continuar')}
              </button>
            ) : (
              <button type="button" className="lp-cta" style={{ flex: 1 }}
                disabled={submitMut.isPending} onClick={enviar}>
                {submitMut.isPending
                  ? sf('submit_pending', 'Enviando…')
                  : `${sf('submit_button', 'Enviar pedido')} · ${formatCOP(total)}`}
              </button>
            )}
          </div>

          {/* Error del paso actual que no está pegado a un campo, y el del envío. */}
          {tocado && paso === 1 && errores.lineas && <div className="lp-error">{errores.lineas}</div>}
          {tocado && paso === 3 && (errores.lineas || errores.direccion) && (
            <div className="lp-error">{errores.lineas ?? errores.direccion}</div>
          )}
          {submitMut.isError && (
            <div className="lp-error" style={{ fontSize: 13, marginTop: 10 }}>
              {sf('submit_error', 'No se pudo enviar el pedido. Revisa las cantidades e inténtalo de nuevo.')}
            </div>
          )}
        </div>
      </div>

      {/*
        Pie. La dirección de calle y el horario no son datos verificados de la
        marca, así que no llevan respaldo: aparecen solo cuando el negocio los
        escribe en Ajustes. Mejor un pie corto que una dirección inventada.
      */}
      <footer style={{ background: '#0B2436', color: '#BFE0E2', marginTop: 30 }}>
        <div className="lp-section" style={{ padding: '30px 24px 34px', display: 'flex', flexWrap: 'wrap', gap: 26, justifyContent: 'space-between' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 9, color: '#fff', marginBottom: 8 }}>
              <IconoPez size={19} />
              <span style={{ fontWeight: 800, letterSpacing: '0.12em' }}>{sf('brand_name', MARCA.nombre)}</span>
            </div>
            <div className="lp-serif" style={{ fontSize: 13.5 }}>{sf('footer_tagline', MARCA.lema)}</div>
          </div>
          <div style={{ fontSize: 13, lineHeight: 1.9 }}>
            {sf('footer_address', MARCA.ciudad)}<br />
            {catalog.storefront?.footer_hours?.trim() && (
              <>{catalog.storefront.footer_hours.trim()}<br /></>
            )}
            <a href={`tel:${MARCA.telefono.replace(/\s/g, '')}`} style={{ color: 'inherit' }}>
              {sf('footer_phone', MARCA.telefono)}
            </a>
          </div>
        </div>
      </footer>

      <AvisoInstalar token={token} sobreCarrito={selected.length > 0} />

      {/* Barra de carrito fija */}
      {selected.length > 0 && (
        <div className="lp-cartbar">
          <span style={{ fontSize: 14 }}>
            <b>{selected.length}</b> producto{selected.length !== 1 ? 's' : ''} · <b style={{ color: '#BFE0E2' }}>{formatCOP(total)}</b>
          </span>
          <button className="lp-cta" style={{ background: '#FF6B4A', padding: '10px 20px', fontSize: 14 }}
            onClick={() => orderRef.current?.scrollIntoView({ behavior: 'smooth' })}>
            {sf('cart_button', 'Revisar pedido →')}
          </button>
        </div>
      )}
    </div>
  )
}
