import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useQuery, useMutation } from '@tanstack/react-query'
import { publicOrderApi, type PublicProductDto, type SalesOrderDto, type DeliveryMethod } from './api/salesApi'
import { productImageSrc, CONSERVATION_LABELS, type Conservation } from '../catalog/api/productApi'
import { formatCOP } from '../../shared/currency'
import { usePaginaInstalable, recordarPedido, ultimoPedidoGuardado } from './usePaginaInstalable'
import { useCarrito } from './useCarrito'
import { SeguimientoPedido } from './SeguimientoPedido'
import { useFuentesDeLaMarca } from './fuentesDeLaMarca'
import { UNIT_LABELS, MARCA, CSS } from './pedidoKit'
import {
  IconoPez, IconoBarco, IconoCuchillo, IconoMoto, IconoTienda,
  IconoCompartir, IconoAnadir, IconoCheck, IconoCerrar, IconoCarrito, IconoBasura,
  IconoEnlaceRoto, IconoPedido, Logotipo,
} from './pedidoIconos'
import {
  GRAMAJES, PRESENTACIONES, SIN_OPCIONES, admiteOpciones, kilosDe, piezasDe,
  textoDeLasOpciones, type OpcionesDelProducto,
} from './opcionesDelProducto'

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
        style={{ borderRadius: 2, flexShrink: 0 }} />
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--ep-white)' }}>Pide con un solo toque</div>
        <div style={{ fontSize: 12.5, color: 'var(--ep-on-aqua-muted)', lineHeight: 1.45, marginTop: 2 }}>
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
        <button className="lp-cta" style={{ background: 'var(--ep-pacific-sunset)', padding: '10px 18px', fontSize: 13, flexShrink: 0 }}
          onClick={() => void instalar()}>
          Instalar
        </button>
      )}
      <button type="button" onClick={descartar} aria-label="Ahora no"
        style={{
          flexShrink: 0, width: 30, height: 30, display: 'grid', placeItems: 'center',
          border: 0, borderRadius: '50%', background: 'transparent', color: 'var(--ep-text-soft)', cursor: 'pointer',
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
    <div style={{ background: 'var(--ep-white)', border: '1px solid var(--ep-hairline)', borderRadius: 4, padding: '20px 20px 18px' }}>
      <div style={{
        width: 42, height: 42, borderRadius: '50%', background: 'var(--ep-tint)', display: 'flex',
        alignItems: 'center', justifyContent: 'center', marginBottom: 12, color: 'var(--ep-lake-sea)',
      }}>{icon}</div>
      <div style={{ fontSize: 14.5, fontWeight: 700, marginBottom: 5 }}>{title}</div>
      <div style={{ fontSize: 13, color: 'var(--ep-text-muted)', lineHeight: 1.55 }}>{text}</div>
    </div>
  )
}

function ProductCard({ product, qty, detalle, onChange, onAbrirFicha }: {
  product: PublicProductDto
  qty: number
  /** Lo que eligió en la ficha, ya escrito. Null si no eligió nada. */
  detalle: string | null
  onChange: (next: number) => void
  onAbrirFicha: () => void
}) {
  const img = productImageSrc(product.imageUrl)
  const unit = UNIT_LABELS[product.unitOfMeasure] ?? product.unitOfMeasure
  return (
    <div className={`lp-card${qty > 0 ? ' lp-in-cart' : ''}`}>
      {/* La foto y el nombre abren la ficha; los pasos de cantidad, no: quien
          ya sabe que quiere dos kilos no tiene por qué abrir una ventana. */}
      <button type="button" className="lp-card-abrir" onClick={onAbrirFicha}
        aria-label={`Ver ${product.name}`}>
      <div style={{
        height: 128, background: 'linear-gradient(150deg, rgba(233,216,165,0.45) 0%, rgba(146,209,187,0.35) 100%)',
        display: 'flex', alignItems: 'center', justifyContent: 'center', position: 'relative',
      }}>
        {img
          ? <img src={img} alt={product.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
          : <span style={{ color: 'var(--ep-text-soft)' }}><IconoPez size={46} /></span>}
        {/* Antes decía «FRESCO HOY» en todas las tarjetas, también en la del
            congelado y en la del aceite de coco. Ahora lo dice la ficha, y lo
            que no es pescado tal cual sale sin distintivo. */}
        {product.conservation && (
          <span style={{
            position: 'absolute', top: 10, left: 10,
            background: product.conservation === 'FRESH'
              ? 'var(--ep-pacific-sunset)' : 'var(--ep-lake-sea)',
            color: 'var(--ep-white)',
            fontSize: 10, fontWeight: 700, letterSpacing: '0.1em', padding: '3px 8px', borderRadius: 4,
          }}>
            {CONSERVATION_LABELS[product.conservation].toUpperCase()}
          </span>
        )}
      </div>
      <div style={{ padding: '13px 15px 10px' }}>
        <div style={{ fontSize: 15, fontWeight: 700, lineHeight: 1.25 }}>{product.name}</div>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 4, marginTop: 5 }}>
          <span style={{ fontSize: 17, fontWeight: 700, color: 'var(--ep-lake-sea)' }}>{formatCOP(product.salePrice)}</span>
          <span style={{ fontSize: 12.5, color: 'var(--ep-text-muted)' }}>el {unit}</span>
        </div>
        {detalle && (
          <div style={{ fontSize: 12, color: 'var(--ep-lake-sea)', marginTop: 5, lineHeight: 1.4 }}>
            {detalle}
          </div>
        )}
      </div>
      </button>
      <div style={{ padding: '0 15px 15px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button className="lp-step-btn" aria-label={`Quitar ${product.name}`}
            onClick={() => onChange(Math.max(0, qty - 0.5))}>−</button>
          <div style={{
            flex: 1, textAlign: 'center', fontSize: 14.5, fontWeight: 700,
            color: qty > 0 ? 'var(--ep-deep-aqua)' : 'var(--ep-text-soft)',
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

/** Lo que el cliente lleva de un producto. */
type Elegido = { product: PublicProductDto; qty: number; opciones: OpcionesDelProducto }

/** Texto configurable de la página, con su respaldo. */
type TextoDeLaPagina = (key: string, fallback: string) => string

/**
 * Una línea del pedido. Lleva sus propios botones de cantidad y el de sacarla:
 * antes, para corregir medio kilo había que volver a buscar el producto en la
 * rejilla, que es lo que convierte una lista en un carrito.
 *
 * La usan el carrito y el paso 1 del pedido, que son la misma lista mirada
 * desde dos sitios.
 */
function LineaDelPedido({ product, qty, detalle, onChange }: {
  product: PublicProductDto
  qty: number
  /** Lo que eligió en la ficha, ya escrito. Null si no eligió nada. */
  detalle: string | null
  onChange: (next: number) => void
}) {
  const unit = UNIT_LABELS[product.unitOfMeasure] ?? product.unitOfMeasure
  const img = productImageSrc(product.imageUrl)
  return (
    <div className="lp-linea">
      {img
        ? <img className="lp-linea-foto" src={img} alt="" />
        : <div className="lp-linea-foto"><IconoPez size={24} /></div>}

      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 14, fontWeight: 700, lineHeight: 1.3 }}>{product.name}</div>
        <div style={{ fontSize: 12.5, color: 'var(--ep-text-muted)', marginTop: 2 }}>
          {formatCOP(product.salePrice)} el {unit}
        </div>
        {detalle && (
          <div style={{ fontSize: 12, color: 'var(--ep-lake-sea)', marginTop: 3, lineHeight: 1.4 }}>
            {detalle}
          </div>
        )}
        <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginTop: 9 }}>
          <button type="button" className="lp-step-mini"
            aria-label={`Quitar media ${unit} de ${product.name}`}
            onClick={() => onChange(qty - 0.5)}>−</button>
          <span style={{
            minWidth: 54, textAlign: 'center', fontSize: 13.5, fontWeight: 700,
            color: 'var(--ep-deep-aqua)',
          }}>{qty} {unit}</span>
          <button type="button" className="lp-step-mini"
            aria-label={`Añadir media ${unit} de ${product.name}`}
            onClick={() => onChange(qty + 0.5)}>+</button>
        </div>
      </div>

      <div style={{ textAlign: 'right', flexShrink: 0 }}>
        <div style={{ fontSize: 14.5, fontWeight: 700 }}>{formatCOP(product.salePrice * qty)}</div>
        <button type="button" className="lp-quitar" style={{ marginTop: 7, marginLeft: 'auto' }}
          aria-label={`Sacar ${product.name} del pedido`}
          onClick={() => onChange(0)}>
          <IconoBasura />
        </button>
      </div>
    </div>
  )
}

/**
 * El carrito abierto: cajón lateral en pantalla ancha, hoja inferior en el
 * teléfono. Es un mismo nodo con dos presentaciones y no dos componentes,
 * porque es un solo carrito y dos listas acabarían diciendo cosas distintas.
 */
/**
 * La ficha de un producto. Foto grande, lo que es, y sobre todo cómo lo quiere:
 * el género se vende porcionado y empacado a elección, y hasta ahora eso se
 * pedía —o no— en la nota única del final.
 *
 * Lo elegido aquí viaja pegado a su línea del pedido, para que se lea al
 * empacar y no haya que adivinar a cuál de los tres pescados se refería.
 */
function FichaDelProducto({ product, enElCarrito, sf, onGuardar, onQuitar, onCerrar }: {
  product: PublicProductDto
  /** Lo que ya lleva de este producto, o null si todavía no lo ha añadido. */
  enElCarrito: { qty: number; opciones: OpcionesDelProducto } | null
  sf: TextoDeLaPagina
  onGuardar: (qty: number, opciones: OpcionesDelProducto) => void
  onQuitar: () => void
  onCerrar: () => void
}) {
  const cerrarRef = useRef<HTMLButtonElement>(null)
  const porciona = admiteOpciones(product)
  const unit = UNIT_LABELS[product.unitOfMeasure] ?? product.unitOfMeasure
  const img = productImageSrc(product.imageUrl)

  const [opciones, setOpciones] = useState<OpcionesDelProducto>(
    enElCarrito?.opciones ?? SIN_OPCIONES)
  const [qty, setQty] = useState(enElCarrito?.qty ?? (porciona ? 0.5 : 1))

  useEffect(() => {
    cerrarRef.current?.focus()
    const alTeclear = (e: KeyboardEvent) => { if (e.key === 'Escape') onCerrar() }
    document.addEventListener('keydown', alTeclear)
    const desbordeAnterior = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', alTeclear)
      document.body.style.overflow = desbordeAnterior
    }
  }, [onCerrar])

  const piezas = opciones.gramosPorPieza !== null ? piezasDe(qty, opciones.gramosPorPieza) : null

  /*
   * Cambiar de gramaje conserva lo que pesa el pedido, no el número de piezas:
   * quien lleva kilo y medio en porciones de 500 g y se pasa a 250 g quiere
   * seis porciones, no kilo y medio convertido en tres.
   */
  const elegirGramaje = (gramos: number | null) => {
    setOpciones(o => ({ ...o, gramosPorPieza: gramos }))
    if (gramos !== null) setQty(kilosDe(piezasDe(qty, gramos), gramos))
  }

  const cambiarCantidad = (delta: number) => {
    if (opciones.gramosPorPieza !== null) {
      const g = opciones.gramosPorPieza
      setQty(kilosDe(Math.max(1, piezasDe(qty, g) + delta), g))
    } else {
      setQty(q => Math.max(0.5, Math.round((q + delta * 0.5) * 100) / 100))
    }
  }

  const total = product.salePrice * qty
  const elegido = textoDeLasOpciones(opciones, sf)

  return (
    <>
      <button type="button" className="lp-cart-fondo" aria-label={sf('sheet_close', 'Cerrar la ficha')}
        onClick={onCerrar} tabIndex={-1} />

      <aside className="lp-ficha" role="dialog" aria-modal="true" aria-label={product.name}>
        <div className="lp-ficha-foto">
          {img
            ? <img src={img} alt={product.name} />
            : <IconoPez size={58} />}
          {product.conservation && (
            <span style={{
              position: 'absolute', top: 11, left: 11,
              background: product.conservation === 'FRESH'
                ? 'var(--ep-pacific-sunset)' : 'var(--ep-lake-sea)',
              color: 'var(--ep-white)', fontSize: 10, fontWeight: 700,
              letterSpacing: '0.1em', padding: '3px 8px', borderRadius: 4,
            }}>
              {CONSERVATION_LABELS[product.conservation].toUpperCase()}
            </span>
          )}
          <button type="button" className="lp-ficha-cerrar" ref={cerrarRef}
            onClick={onCerrar} aria-label={sf('sheet_close', 'Cerrar la ficha')}>
            <IconoCerrar size={16} />
          </button>
        </div>

        <div className="lp-ficha-cuerpo">
          <h2 style={{ margin: 0, fontSize: 19, fontWeight: 700, lineHeight: 1.25 }}>{product.name}</h2>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 5, marginTop: 6 }}>
            <span style={{ fontSize: 19, fontWeight: 700, color: 'var(--ep-lake-sea)' }}>
              {formatCOP(product.salePrice)}
            </span>
            <span style={{ fontSize: 13, color: 'var(--ep-text-muted)' }}>el {unit}</span>
          </div>

          {product.description && (
            <p style={{
              margin: '11px 0 0', fontSize: 13.5, lineHeight: 1.6, color: 'var(--ep-text-muted)',
            }}>{product.description}</p>
          )}

          {porciona && (
            <>
              <div className="lp-grupo">
                <div className="lp-grupo-nombre">{sf('opt_size_title', 'Tamaño de la pieza')}</div>
                <div className="lp-opciones">
                  {GRAMAJES.map(g => (
                    <label key={g.gramos} className="lp-opcion">
                      <input type="radio" name="gramaje"
                        checked={opciones.gramosPorPieza === g.gramos}
                        onChange={() => elegirGramaje(g.gramos)} />
                      <span>{sf(g.clave, g.respaldo)}</span>
                    </label>
                  ))}
                  <label className="lp-opcion">
                    <input type="radio" name="gramaje"
                      checked={opciones.gramosPorPieza === null}
                      onChange={() => elegirGramaje(null)} />
                    <span>{sf('opt_size_free', 'Peso libre')}</span>
                  </label>
                </div>
              </div>

              <div className="lp-grupo">
                <div className="lp-grupo-nombre">{sf('opt_pack_title', 'Presentación')}</div>
                <div className="lp-opciones">
                  {PRESENTACIONES.map(pr => (
                    <label key={pr.id} className="lp-opcion">
                      <input type="radio" name="presentacion"
                        checked={opciones.presentacion === pr.id}
                        onChange={() => setOpciones(o => ({ ...o, presentacion: pr.id }))} />
                      <span>{sf(pr.clave, pr.respaldo)}</span>
                    </label>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>

        <div className="lp-ficha-pie">
          <div className="lp-ficha-cantidad">
            <button type="button" className="lp-step-mini" onClick={() => cambiarCantidad(-1)}
              aria-label={sf('sheet_less', 'Quitar')}>−</button>
            <div style={{ minWidth: 86, textAlign: 'center', fontSize: 15, fontWeight: 700 }}>
              {piezas !== null
                ? `${piezas} ${piezas === 1
                    ? sf('opt_piece_one', 'pieza')
                    : sf('opt_piece_many', 'piezas')}`
                : `${qty} ${unit}`}
            </div>
            <button type="button" className="lp-step-mini" onClick={() => cambiarCantidad(1)}
              aria-label={sf('sheet_more', 'Añadir')}>+</button>
          </div>

          {/* En qué se traduce lo elegido. En su propio renglón: al lado de los
              pasos se partía en dos líneas en cuanto había dos opciones. */}
          {(piezas !== null || elegido) && (
            <div className="lp-ficha-equivale">
              {piezas !== null && `${qty} ${unit}`}
              {elegido && (piezas !== null ? ' · ' : '')}
              {elegido}
            </div>
          )}

          <button type="button" className="lp-cta" style={{ width: '100%', marginTop: 12 }}
            onClick={() => onGuardar(qty, opciones)}>
            {enElCarrito ? sf('sheet_update', 'Actualizar') : sf('sheet_add', 'Añadir')} · {formatCOP(total)}
          </button>

          {enElCarrito && (
            <button type="button" onClick={onQuitar}
              style={{
                width: '100%', marginTop: 9, background: 'none', border: 'none',
                color: 'var(--ep-scarlet-red)', fontFamily: 'inherit', fontSize: 13.5,
                fontWeight: 600, cursor: 'pointer', padding: 6,
              }}>
              {sf('sheet_remove', 'Sacar del pedido')}
            </button>
          )}
        </div>
      </aside>
    </>
  )
}

function CarritoPanel({ elegidos, total, sf, onCambiar, onCerrar, onContinuar, onVerCatalogo }: {
  elegidos: Elegido[]
  total: number
  sf: TextoDeLaPagina
  onCambiar: (productId: string, cantidad: number) => void
  onCerrar: () => void
  onContinuar: () => void
  onVerCatalogo: () => void
}) {
  const cerrarRef = useRef<HTMLButtonElement>(null)

  /*
   * Escape cierra, el foco entra en el panel y la página de atrás deja de
   * arrastrarse: sin esto, el dedo que recorre el carrito mueve el catálogo.
   */
  useEffect(() => {
    cerrarRef.current?.focus()
    const alTeclear = (e: KeyboardEvent) => { if (e.key === 'Escape') onCerrar() }
    document.addEventListener('keydown', alTeclear)
    const desbordeAnterior = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', alTeclear)
      document.body.style.overflow = desbordeAnterior
    }
  }, [onCerrar])

  const vacio = elegidos.length === 0

  return (
    <>
      <button type="button" className="lp-cart-fondo" tabIndex={-1}
        aria-label={sf('cart_close', 'Cerrar el carrito')} onClick={onCerrar} />

      <aside className="lp-cart-panel" role="dialog" aria-modal="true"
        aria-label={sf('cart_title', 'Tu carrito')}>

        <div className="lp-cart-cab">
          <span style={{ color: 'var(--ep-lake-sea)', display: 'flex' }}><IconoCarrito size={21} /></span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 16, fontWeight: 700 }}>{sf('cart_title', 'Tu carrito')}</div>
            <div style={{ fontSize: 12.5, color: 'var(--ep-text-muted)', marginTop: 1 }}>
              {vacio
                ? sf('cart_empty_sub', 'Todavía no lleva nada')
                : `${elegidos.length} producto${elegidos.length !== 1 ? 's' : ''}`}
            </div>
          </div>
          <button ref={cerrarRef} type="button" className="lp-quitar"
            aria-label={sf('cart_close', 'Cerrar el carrito')} onClick={onCerrar}>
            <IconoCerrar />
          </button>
        </div>

        <div className="lp-cart-lineas">
          {vacio ? (
            <div style={{
              padding: '36px 6px', textAlign: 'center',
              color: 'var(--ep-text-muted)', fontSize: 13.5, lineHeight: 1.65,
            }}>
              {sf('cart_empty', 'Aún no has elegido nada. Añade productos con los botones + del catálogo.')}
            </div>
          ) : elegidos.map(({ product, qty, opciones }) => (
            <LineaDelPedido key={product.id} product={product} qty={qty}
              detalle={textoDeLasOpciones(opciones, sf) ?? null}
              onChange={next => onCambiar(product.id, next)} />
          ))}
        </div>

        <div className="lp-cart-pie">
          {!vacio && (
            <>
              <div style={{
                display: 'flex', justifyContent: 'space-between', alignItems: 'baseline',
                fontSize: 15.5, fontWeight: 700,
              }}>
                <span>{sf('order_total_label', 'Total estimado')}</span>
                <span style={{ color: 'var(--ep-lake-sea)', fontSize: 19 }}>{formatCOP(total)}</span>
              </div>
              <div style={{ fontSize: 12, color: 'var(--ep-text-muted)', margin: '6px 0 13px', lineHeight: 1.55 }}>
                {sf('order_weight_note', 'El valor final se ajusta al peso exacto al momento de empacar.')}
              </div>
            </>
          )}

          <button type="button" className="lp-cta" style={{ width: '100%' }}
            onClick={vacio ? onVerCatalogo : onContinuar}>
            {vacio
              ? sf('cart_browse', 'Ver el catálogo')
              : sf('cart_continue', 'Continuar con el pedido →')}
          </button>

          {!vacio && (
            <button type="button" onClick={onCerrar} style={{
              width: '100%', marginTop: 9, padding: '10px 0', background: 'none', border: 'none',
              fontFamily: 'inherit', fontSize: 13.5, fontWeight: 700,
              color: 'var(--ep-lake-sea)', cursor: 'pointer',
            }}>
              {sf('cart_keep', 'Seguir eligiendo')}
            </button>
          )}
        </div>
      </aside>
    </>
  )
}

// ─── Página ───────────────────────────────────────────────────────────────────

export function PublicOrderPage({ token }: { token: string }) {
  /*
   * El carrito sale de su propio hook porque sobrevive al refresco: guardarlo
   * en un `useState` suelto era perderlo cada vez que el teléfono descargaba
   * la pestaña.
   */
  const { cantidades: quantities, poner, vaciar, ajustarAlCatalogo } = useCarrito(token)
  const [carritoAbierto, setCarritoAbierto] = useState(false)
  /** El producto cuya ficha está abierta, o null si no hay ninguna. */
  const [fichaDe, setFichaDe] = useState<PublicProductDto | null>(null)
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
  // Filtro del catálogo. 'TODO' no es un valor de Conservation a propósito:
  // también deja ver lo que no lleva etiqueta.
  const [filtro, setFiltro] = useState<Conservation | 'TODO'>('TODO')
  const orderRef = useRef<HTMLDivElement>(null)
  const catalogRef = useRef<HTMLDivElement>(null)

  useFuentesDeLaMarca()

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
        .filter(([, linea]) => linea.qty > 0)
        .map(([productId, linea]) => ({
          productId,
          quantity: linea.qty,
          notes: textoDeLasOpciones(linea.opciones, sf),
        })),
    }),
    onSuccess: order => {
      setConfirmed(order)
      // El carrito se guarda; sin esto, el pedido ya enviado reaparecería mañana.
      vaciar()
      setCarritoAbierto(false)
      setFichaDe(null)
      if (order.trackingToken) recordarPedido(order.trackingToken, order.orderNumber)
      window.scrollTo({ top: 0 })
    },
  })

  // Un carrito guardado puede nombrar algo que hoy ya no se vende.
  useEffect(() => {
    if (catalog) ajustarAlCatalogo(catalog.products.map(p => p.id))
  }, [catalog, ajustarAlCatalogo])

  const selected = useMemo(() =>
    Object.entries(quantities)
      .filter(([, linea]) => linea.qty > 0)
      .map(([id, linea]) => ({
        product: catalog?.products.find(p => p.id === id),
        qty: linea.qty,
        opciones: linea.opciones,
      }))
      .filter((s): s is Elegido => !!s.product),
    [quantities, catalog])

  const total = selected.reduce((acc, s) => acc + s.product.salePrice * s.qty, 0)

  // Qué ve el cliente en la rejilla, según el filtro que haya elegido.
  const todosLosProductos = catalog?.products ?? []
  const hayFresco = todosLosProductos.some(p => p.conservation === 'FRESH')
  const hayCongelado = todosLosProductos.some(p => p.conservation === 'FROZEN')
  const productosVisibles = filtro === 'TODO'
    ? todosLosProductos
    : todosLosProductos.filter(p => p.conservation === filtro)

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

  const verCatalogo = () => {
    setCarritoAbierto(false)
    catalogRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }
  /*
   * El carrito ya es el paso 1 —ahí se revisa y se corrige lo que lleva—, así
   * que de él se sale al 2 y no a una segunda lista que diría lo mismo.
   */
  const continuarDesdeCarrito = () => {
    setCarritoAbierto(false)
    irAlPaso(2)
  }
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
        <div style={{ color: 'var(--ep-text-muted)', fontSize: 14 }}>Preparando lo de hoy…</div>
      </div>
    )
  }

  if (isError || !catalog) {
    return (
      <div className="lp-page" style={{ display: 'grid', placeItems: 'center', padding: 24 }}>
        <style>{CSS}</style>
        <div style={{ textAlign: 'center', maxWidth: 420 }}>
          <div style={{ color: 'var(--ep-text-soft)', display: 'flex', justifyContent: 'center', marginBottom: 14 }}>
            <IconoEnlaceRoto />
          </div>
          <div style={{ fontSize: 19, fontWeight: 700 }}>Este enlace de pedido no es válido o fue desactivado</div>
          <div style={{ fontSize: 14, color: 'var(--ep-text-muted)', marginTop: 10, lineHeight: 1.6 }}>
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
            <div className="lp-eyebrow" style={{ color: 'var(--ep-on-aqua-muted)' }}>{sf('confirm_eyebrow', 'Pedido recibido')}</div>
            <h1 style={{ margin: '18px 0 10px' }}>{sf('confirm_title', 'Gracias por tu pedido')}</h1>
            <div style={{ fontSize: 15.5, color: 'var(--ep-on-aqua-muted)', lineHeight: 1.6 }}>
              Tu pedido <b style={{ color: 'var(--ep-white)' }}>{confirmed.orderNumber}</b> ya está en la pizarra.<br />
              {sf('confirm_message', 'Te llamamos para confirmar la entrega.')}
            </div>
          </div>
          <Waves fill="var(--ep-cream)" />
        </div>
        <div className="lp-section" style={{ maxWidth: 520, paddingTop: 26, paddingBottom: 60 }}>
          <div style={{ background: 'var(--ep-white)', border: '1px solid var(--ep-hairline)', borderRadius: 4, padding: '20px 24px' }}>
            <div className="lp-eyebrow" style={{ color: 'var(--ep-lake-sea)', marginBottom: 12 }}>Resumen</div>
            {confirmed.lines.map(l => (
              <div key={l.productId} style={{ display: 'flex', justifyContent: 'space-between', gap: 12, fontSize: 14, padding: '6px 0' }}>
                <span>
                  {l.productName} <span style={{ color: 'var(--ep-text-muted)' }}>× {l.quantity}</span>
                  {/* Lo que pidió, tal como quedó guardado: es aquí donde
                      comprueba que le entendimos antes de colgar. */}
                  {l.notes && (
                    <span style={{ display: 'block', fontSize: 12.5, color: 'var(--ep-lake-sea)', marginTop: 2 }}>
                      {l.notes}
                    </span>
                  )}
                </span>
                <span style={{ fontWeight: 700, flexShrink: 0 }}>{formatCOP(l.lineTotal)}</span>
              </div>
            ))}
            <div style={{
              display: 'flex', justifyContent: 'space-between', fontSize: 16, fontWeight: 700,
              borderTop: '2px solid var(--ep-deep-aqua)', marginTop: 10, paddingTop: 12,
            }}>
              <span>{sf('order_total_label', 'Total estimado')}</span><span style={{ color: 'var(--ep-lake-sea)' }}>{formatCOP(confirmed.total)}</span>
            </div>
            <div style={{ fontSize: 12.5, color: 'var(--ep-text-muted)', marginTop: 10 }}>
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
            <Logotipo alto={58} />
            <span className="lp-eyebrow" style={{ color: 'var(--ep-on-aqua-muted)' }}>
              {catalog.label ?? 'Pedidos en línea'}
            </span>
          </div>

          <h1>
            {sf('hero_title_1', `${MARCA.lema},`)}<br />
            <em className="lp-serif">{sf('hero_title_2', 'fresco del Pacífico.')}</em>
          </h1>
          <p style={{ fontSize: 16, color: 'var(--ep-on-aqua-muted)', maxWidth: 480, lineHeight: 1.65, margin: '0 0 26px' }}>
            {sf('hero_subtitle', `${MARCA.descripcion} Fresco y congelado, y te lo preparamos como lo quieras: limpio, en filetes o en postas.`)}
          </p>
          <button className="lp-cta" style={{ background: 'var(--ep-pacific-sunset)', marginBottom: 8 }}
            onClick={() => catalogRef.current?.scrollIntoView({ behavior: 'smooth' })}>
            {sf('hero_cta', 'Ver lo de hoy ↓')}
          </button>
        </div>
        <Waves fill="var(--ep-cream)" />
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
          <Prop icon={<IconoBarco />} title={sf('prop1_title', 'Fresco y congelado')}
            text={sf('prop1_text', 'Pesca artesanal del Chocó. Cada producto dice cómo viene, y puedes ver solo lo uno o lo otro.')} />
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
              background: 'var(--ep-tint)', border: '1.5px solid var(--ep-on-aqua-muted)', borderRadius: 4,
              padding: '13px 16px', cursor: 'pointer', fontFamily: 'inherit',
              fontSize: 13.5, color: 'var(--ep-deep-aqua)', textAlign: 'left',
            }}>
            <span style={{ color: 'var(--ep-lake-sea)', display: 'flex' }}><IconoPedido /></span>
            <span style={{ flex: 1 }}>
              Tu pedido <b>{pedidoRecordado.numero}</b> sigue en curso
            </span>
            <span style={{ color: 'var(--ep-lake-sea)', fontWeight: 700 }}>Ver estado →</span>
          </button>
        </div>
      )}

      <div className="lp-section" ref={catalogRef} style={{ paddingTop: 6 }}>
        <div className="lp-eyebrow" style={{ color: 'var(--ep-pacific-sunset)' }}>{sf('catalog_eyebrow', 'Lo de hoy')}</div>
        <h2 style={{ fontSize: 27, fontWeight: 700, margin: '8px 0 0', letterSpacing: '-0.01em' }}>
          {sf('catalog_title', 'Elige y dinos cuánto')}
        </h2>

        {/* El filtro solo aparece si hay de los dos tipos: con un catálogo de
            puro fresco, unos botones que no descartan nada son estorbo. */}
        {hayFresco && hayCongelado && (
          <div style={{ display: 'flex', gap: 8, marginTop: 16, flexWrap: 'wrap' }}>
            {([
              ['TODO', sf('filter_all', 'Todo')],
              ['FRESH', CONSERVATION_LABELS.FRESH],
              ['FROZEN', CONSERVATION_LABELS.FROZEN],
            ] as [Conservation | 'TODO', string][]).map(([valor, etiqueta]) => (
              <button key={valor} type="button" onClick={() => setFiltro(valor)}
                aria-pressed={filtro === valor}
                style={{
                  padding: '8px 16px', borderRadius: 2, cursor: 'pointer', fontFamily: 'inherit',
                  fontSize: 13, fontWeight: 700,
                  border: filtro === valor ? '1px solid var(--ep-lake-sea)' : '1px solid var(--ep-hairline)',
                  background: filtro === valor ? 'var(--ep-tint)' : 'var(--ep-white)',
                  color: 'var(--ep-deep-aqua)',
                }}>
                {etiqueta}
              </button>
            ))}
          </div>
        )}

        <div className="lp-grid">
          {productosVisibles.map(p => (
            <ProductCard key={p.id} product={p} qty={quantities[p.id]?.qty ?? 0}
              detalle={quantities[p.id]
                ? textoDeLasOpciones(quantities[p.id].opciones, sf) ?? null
                : null}
              onChange={next => poner(p.id, next)}
              onAbrirFicha={() => setFichaDe(p)} />
          ))}
        </div>
        {productosVisibles.length === 0 && (
          <div style={{ textAlign: 'center', color: 'var(--ep-text-muted)', padding: 40 }}>
            {catalog.products.length === 0
              ? sf('catalog_empty', 'Hoy no hay productos publicados. Vuelve a intentarlo más tarde.')
              : sf('catalog_empty_filter', 'Hoy no tenemos nada de ese tipo. Prueba con «Todo».')}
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
        <div className="lp-eyebrow" style={{ color: 'var(--ep-pacific-sunset)' }}>{sf('order_eyebrow', 'Tu pedido')}</div>
        <h2 style={{ fontSize: 27, fontWeight: 700, margin: '8px 0 16px', letterSpacing: '-0.01em' }}>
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

        <div style={{ background: 'var(--ep-white)', border: '1px solid var(--ep-hairline)', borderRadius: 4, padding: '20px 24px' }}>

          {/* ── Paso 1 · lo que lleva ─────────────────────────────────────── */}
          {paso === 1 && (
            selected.length === 0 ? (
              <div style={{ padding: '6px 0' }}>
                <div style={{ fontSize: 14, color: 'var(--ep-text-muted)', lineHeight: 1.6 }}>
                  {sf('order_empty', 'Aún no has elegido nada — añade productos con los botones + de arriba.')}
                </div>
                <button type="button" className="lp-cta" style={{ marginTop: 14 }} onClick={verCatalogo}>
                  {sf('cart_browse', 'Ver el catálogo')}
                </button>
              </div>
            ) : (
              <>
                {selected.map(({ product, qty, opciones }) => (
                  <LineaDelPedido key={product.id} product={product} qty={qty}
                    detalle={textoDeLasOpciones(opciones, sf) ?? null}
                    onChange={next => poner(product.id, next)} />
                ))}
                <div style={{
                  display: 'flex', justifyContent: 'space-between', fontSize: 16, fontWeight: 700,
                  borderTop: '2px solid var(--ep-deep-aqua)', marginTop: 10, paddingTop: 12,
                }}>
                  <span>{sf('order_total_label', 'Total estimado')}</span>
                  <span style={{ color: 'var(--ep-lake-sea)' }}>{formatCOP(total)}</span>
                </div>
                <div style={{ fontSize: 12.5, color: 'var(--ep-text-muted)', marginTop: 8, lineHeight: 1.6 }}>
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
                      flex: 1, padding: '14px 10px', borderRadius: 2, cursor: 'pointer', fontFamily: 'inherit',
                      fontSize: 13.5, fontWeight: deliveryMethod === m ? 800 : 600,
                      border: deliveryMethod === m ? '2px solid var(--ep-lake-sea)' : '1.5px solid var(--ep-hairline)',
                      background: deliveryMethod === m ? 'var(--ep-tint)' : 'var(--ep-white)', color: 'var(--ep-deep-aqua)',
                      display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 7,
                    }}>
                    <span style={{ color: 'var(--ep-lake-sea)', display: 'flex' }}>{icono}</span>{label}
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
                <div style={{ fontSize: 13.5, color: 'var(--ep-text-muted)', marginTop: 14, lineHeight: 1.6 }}>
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
                background: 'var(--ep-tint)', border: '1px solid var(--ep-hairline)', borderRadius: 4,
                padding: '11px 14px', fontSize: 13, color: 'var(--ep-text-muted)', lineHeight: 1.7, marginBottom: 16,
              }}>
                <b style={{ color: 'var(--ep-deep-aqua)' }}>{selected.length}</b>
                {selected.length === 1 ? ' producto · ' : ' productos · '}
                <b style={{ color: 'var(--ep-lake-sea)' }}>{formatCOP(total)}</b><br />
                {deliveryMethod === 'DELIVERY'
                  ? `${sf('delivery_label', 'Envío a domicilio')} · ${deliveryAddress.trim()}`
                  : sf('pickup_label', 'Recojo en el local')}
                {' · '}
                <button type="button" onClick={() => irAlPaso(deliveryMethod === 'DELIVERY' ? 2 : 1)}
                  style={{
                    background: 'none', border: 'none', padding: 0, cursor: 'pointer',
                    fontFamily: 'inherit', fontSize: 13, fontWeight: 700,
                    color: 'var(--ep-lake-sea)', textDecoration: 'underline',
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
      <footer style={{ background: 'var(--ep-deep-aqua)', color: 'var(--ep-on-aqua-muted)', marginTop: 30 }}>
        <div className="lp-section" style={{ padding: '30px 24px 34px', display: 'flex', flexWrap: 'wrap', gap: 26, justifyContent: 'space-between' }}>
          <div>
            <div style={{ marginBottom: 12 }}><Logotipo alto={48} /></div>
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

      {/* Tirador del carrito: fijo abajo mientras lleve algo. */}
      {selected.length > 0 && !carritoAbierto && (
        <button type="button" className="lp-cartbar"
          aria-label={`${sf('cart_title', 'Tu carrito')}: ${selected.length} producto${selected.length !== 1 ? 's' : ''}, ${formatCOP(total)}`}
          onClick={() => setCarritoAbierto(true)}>
          <span style={{ position: 'relative', display: 'flex', flexShrink: 0 }} aria-hidden="true">
            <IconoCarrito size={21} />
            <span className="lp-cart-cuenta">{selected.length}</span>
          </span>
          <span style={{ fontSize: 14 }} aria-hidden="true">
            <b>{selected.length}</b> producto{selected.length !== 1 ? 's' : ''} · <b style={{ color: 'var(--ep-on-aqua-muted)' }}>{formatCOP(total)}</b>
          </span>
          <span className="lp-cta" aria-hidden="true"
            style={{ display: 'inline-block', padding: '10px 20px', fontSize: 14 }}>
            {sf('cart_button', 'Ver el carrito →')}
          </span>
        </button>
      )}

      {fichaDe && (
        <FichaDelProducto
          product={fichaDe}
          enElCarrito={quantities[fichaDe.id] ?? null}
          sf={sf}
          onGuardar={(qty, opciones) => {
            poner(fichaDe.id, qty, opciones)
            setFichaDe(null)
          }}
          onQuitar={() => {
            poner(fichaDe.id, 0)
            setFichaDe(null)
          }}
          onCerrar={() => setFichaDe(null)} />
      )}

      {carritoAbierto && (
        <CarritoPanel
          elegidos={selected} total={total} sf={sf}
          onCambiar={poner}
          onCerrar={() => setCarritoAbierto(false)}
          onContinuar={continuarDesdeCarrito}
          onVerCatalogo={verCatalogo} />
      )}
    </div>
  )
}
