import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { invalidarVentas } from '../../api/invalidarVentas'
import { useAppStore } from '../../store/useAppStore'
import { translations } from '../../i18n/translations'
import {
  Card, KpiCard, CardHeader, StatusChip, Avatar,
  PrimaryBtn, GhostBtn, FilterSelect, Select, PaginationFooter,
  TableToolbar, CountPill, EmptyState, SortableTh,
  tableStyle, thStyle, tdStyle,
} from '../../shared/helpers'
import { pageStyle, useSort, compareBy } from '../../shared/kit'
import { toast } from '../../shared/toast'
import { formatCOP } from '../../shared/currency'
import { productApi } from '../catalog/api/productApi'
import { CustomerFormModal } from '../customers/Customers'
import {
  salesOrderApi, customerApi, salesLinkApi,
  type SalesOrderDto, type SalesOrderStatus, type DeliveryMethod,
} from './api/salesApi'

export const ORDER_STATUS_LABELS: Record<SalesOrderStatus, string> = {
  PENDING: 'Pendiente', PREPARING: 'En preparación', DISPATCHED: 'En despacho',
  DELIVERED: 'Entregado', CANCELLED: 'Cancelado',
}
/** Mapea al vocabulario de StatusChip para heredar sus colores (warn/pos/neg). */
const STATUS_TO_CHIP: Record<SalesOrderStatus, string> = {
  PENDING: 'pending', PREPARING: 'partial', DISPATCHED: 'ordered',
  DELIVERED: 'delivered', CANCELLED: 'critical',
}

const DELIVERY_LABELS: Record<DeliveryMethod, string> = {
  PICKUP: 'Recogida en local', DELIVERY: 'Domicilio',
}

// Iconos de celda. Un emoji cambia de dibujo en cada sistema operativo y
// arrastra su propio color; estos heredan el del texto y se alinean con los
// del menú lateral.
const IconoTienda = () => (
  <svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <path d="M2 6.5h12v7a1 1 0 01-1 1H3a1 1 0 01-1-1v-7z" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round"/>
    <path d="M1.5 6.5l1-4h11l1 4" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round"/>
  </svg>
)
const IconoGlobo = () => (
  <svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <circle cx="8" cy="8" r="6.3" stroke="currentColor" strokeWidth="1.3"/>
    <path d="M1.7 8h12.6M8 1.7c1.7 1.8 2.6 3.9 2.6 6.3S9.7 12.5 8 14.3C6.3 12.5 5.4 10.4 5.4 8S6.3 3.5 8 1.7z" stroke="currentColor" strokeWidth="1.3"/>
  </svg>
)
const IconoMoto = () => (
  <svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <circle cx="3.3" cy="11.5" r="2.2" stroke="currentColor" strokeWidth="1.3"/>
    <circle cx="12.7" cy="11.5" r="2.2" stroke="currentColor" strokeWidth="1.3"/>
    <path d="M5.5 11.5h5M3.3 11.5L6 5.5h2.5M12.7 11.5L10.5 6h-2M9.5 3h2.2" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round"/>
  </svg>
)

/** Icono + texto en una celda, con la separación y el gris del resto. */
function CeldaIcono({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
      <span style={{ color: 'var(--faint)', display: 'flex' }}>{icon}</span>
      {children}
    </span>
  )
}

/** Campo numérico del formulario: vacío o ilegible cuenta como cero. */
const num = (v: string) => {
  const n = parseFloat(v)
  return Number.isFinite(n) ? n : 0
}

/** Transiciones del ciclo operativo (espejo del backend). */
const NEXT_ACTIONS: Partial<Record<SalesOrderStatus, { status: SalesOrderStatus; label: string }>> = {
  PENDING: { status: 'PREPARING', label: 'Preparar' },
  PREPARING: { status: 'DISPATCHED', label: 'Despachar' },
  DISPATCHED: { status: 'DELIVERED', label: 'Entregar' },
}

const inputStyle: React.CSSProperties = {
  width: '100%', padding: '8px 11px', borderRadius: 8,
  border: '1px solid var(--border)', background: 'var(--bg)',
  color: 'var(--text)', fontSize: 13, fontFamily: 'inherit', boxSizing: 'border-box',
}
const labelSm: React.CSSProperties = {
  fontSize: 11.5, fontWeight: 600, color: 'var(--muted)', display: 'block', marginBottom: 4,
}
const overlay: React.CSSProperties = {
  position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', zIndex: 1000,
  display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20,
}
const modal: React.CSSProperties = {
  background: 'var(--surface)', borderRadius: 14, padding: '22px 26px', width: '100%',
  maxWidth: 560, maxHeight: '88vh', overflowY: 'auto', boxShadow: '0 20px 60px rgba(0,0,0,0.25)',
}

// ─── Modal: detalle del pedido (qué empacar + acciones) ───────────────────────

function OrderDetailModal({ order, onClose }: { order: SalesOrderDto; onClose: () => void }) {
  const qc = useQueryClient()
  const [showCancel, setShowCancel] = useState(false)
  const [cancelReason, setCancelReason] = useState('')

  const invalidate = () => invalidarVentas(qc)

  const statusMut = useMutation({
    mutationFn: (status: SalesOrderStatus) => salesOrderApi.updateStatus(order.id, status),
    onSuccess: o => { invalidate(); toast(`${o.orderNumber} → ${ORDER_STATUS_LABELS[o.status]}`, 'success'); onClose() },
    onError: (e: unknown) => toast((e as { response?: { data?: { message?: string } } })?.response?.data?.message ?? 'Error al cambiar el estado', 'error'),
  })
  const cancelMut = useMutation({
    mutationFn: () => salesOrderApi.cancel(order.id, cancelReason),
    onSuccess: o => { invalidate(); toast(`${o.orderNumber} cancelado`, 'info'); onClose() },
    onError: (e: unknown) => toast((e as { response?: { data?: { message?: string } } })?.response?.data?.message ?? 'Error al cancelar', 'error'),
  })
  const invoiceMut = useMutation({
    mutationFn: () => salesOrderApi.issueInvoice(order.id),
    onSuccess: () => { invalidate(); toast('Borrador de factura generado', 'success'); onClose() },
    onError: (e: unknown) => toast((e as { response?: { data?: { message?: string } } })?.response?.data?.message ?? 'Error al generar la factura', 'error'),
  })
  const next = NEXT_ACTIONS[order.status]
  const cancellable = ['PENDING', 'PREPARING', 'DISPATCHED'].includes(order.status)

  return (
    <div style={overlay} onClick={onClose}>
      <div style={modal} onClick={e => e.stopPropagation()}>
        {/* Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 14 }}>
          <div>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 6 }}>
              <span style={{ fontWeight: 700, fontSize: 16, color: 'var(--accent-text)' }}>{order.orderNumber}</span>
              <StatusChip status={STATUS_TO_CHIP[order.status]} label={ORDER_STATUS_LABELS[order.status]} />
            </div>
            <div style={{ fontSize: 13, color: 'var(--muted)' }}>
              {order.customerName}{order.customerAnonymous ? ' (anónimo)' : ''} · {order.channel === 'PUBLIC' ? 'Canal público' : 'Panel'} · {new Date(order.createdAt).toLocaleString('es-CO', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}
            </div>
          </div>
          <button onClick={onClose} style={{ background: 'none', border: 'none', fontSize: 20, cursor: 'pointer', color: 'var(--muted)' }}>×</button>
        </div>

        {/* Entrega */}
        <div style={{
          background: 'var(--surface-2)', borderRadius: 10, padding: '11px 14px', marginBottom: 14,
          fontSize: 13.5, display: 'flex', flexDirection: 'column', gap: 4,
        }}>
          <div><b>{DELIVERY_LABELS[order.deliveryMethod]}</b></div>
          {order.deliveryMethod === 'DELIVERY' && (
            <div style={{ color: 'var(--muted)' }}>{order.deliveryAddress ?? 'Sin dirección registrada'}</div>
          )}
          {order.notes && <div style={{ color: 'var(--muted)' }}>Nota: {order.notes}</div>}
        </div>

        {/* Qué empacar */}
        <div style={{ ...labelSm, marginBottom: 8 }}>QUÉ EMPACAR ({order.lines.length} líneas)</div>
        <div style={{ border: '1px solid var(--border)', borderRadius: 10, overflow: 'hidden', marginBottom: 14 }}>
          {order.lines.map((l, i) => (
            <div key={l.productId} style={{
              display: 'flex', justifyContent: 'space-between', alignItems: 'center',
              padding: '9px 14px', fontSize: 13.5,
              borderBottom: i < order.lines.length - 1 ? '1px solid var(--border)' : 'none',
            }}>
              <span>
                <b>{l.quantity}</b> × {l.productName}
                {l.discountPct > 0 && (
                  <span style={{ color: 'var(--pos)', fontWeight: 600, marginLeft: 6 }}>
                    −{l.discountPct}%
                  </span>
                )}
                {/* Cómo lo quiere el cliente: sale de la ficha de la página de
                    venta y es justo lo que hay que mirar al empacar. */}
                {l.notes && (
                  <div style={{ color: 'var(--accent)', fontSize: 12.5, marginTop: 3 }}>
                    {l.notes}
                  </div>
                )}
              </span>
              <span style={{ fontWeight: 600, flexShrink: 0, paddingLeft: 12 }}>{formatCOP(l.lineTotal)}</span>
            </div>
          ))}
          {(order.totalDiscounts > 0 || order.shippingCost > 0) && (
            <div style={{ padding: '8px 14px', fontSize: 12.5, color: 'var(--text-2)', borderTop: '1px solid var(--border)' }}>
              {order.totalDiscounts > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>Descuento concedido</span>
                  <span style={{ color: 'var(--pos)' }}>−{formatCOP(order.totalDiscounts)}</span>
                </div>
              )}
              {order.shippingCost > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>Domicilio</span><span>{formatCOP(order.shippingCost)}</span>
                </div>
              )}
            </div>
          )}
          <div style={{
            display: 'flex', justifyContent: 'space-between', padding: '10px 14px',
            fontWeight: 800, fontSize: 14, background: 'var(--surface-2)',
          }}>
            <span>Total</span><span>{formatCOP(order.total)}</span>
          </div>
        </div>

        {/* Novedad de cancelación */}
        {order.status === 'CANCELLED' && order.cancelReason && (
          <div style={{ background: 'var(--neg-bg)', color: 'var(--neg)', borderRadius: 10, padding: '10px 14px', fontSize: 13, marginBottom: 14 }}>
            <b>Novedad:</b> {order.cancelReason}
          </div>
        )}

        {/* Factura */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16, fontSize: 13 }}>
          {order.invoiceId ? (
            <>
              <span style={{ color: 'var(--muted)' }}>Factura:</span>
              <b>{order.invoiceNumber ?? '—'}</b>
              <StatusChip
                status={order.invoiceStatus === 'PAID' ? 'paid' : order.invoiceStatus === 'CANCELLED' ? 'critical' : order.invoiceStatus === 'DRAFT' ? 'draft' : order.invoiceStatus === 'PARTIALLY_PAID' ? 'partial' : 'issued'}
                label={order.invoiceStatus === 'PAID' ? 'Pagada' : order.invoiceStatus === 'CANCELLED' ? 'Cancelada' : order.invoiceStatus === 'DRAFT' ? 'Borrador' : order.invoiceStatus === 'PARTIALLY_PAID' ? 'Pago parcial' : 'Emitida'}
              />
            </>
          ) : (
            <span style={{ color: 'var(--muted)' }}>Sin factura generada.</span>
          )}
        </div>

        {/* Acciones */}
        {!showCancel ? (
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
            {cancellable && (
              <GhostBtn style={{ color: 'var(--neg)' }} onClick={() => setShowCancel(true)}>✕ Cancelar pedido</GhostBtn>
            )}
            {!order.invoiceId && (order.status === 'DISPATCHED' || order.status === 'DELIVERED') && (
              <GhostBtn onClick={() => invoiceMut.mutate()} disabled={invoiceMut.isPending}>
                🧾 Generar factura
              </GhostBtn>
            )}
            {next && (
              <PrimaryBtn onClick={() => statusMut.mutate(next.status)} disabled={statusMut.isPending}>
                {next.label}
              </PrimaryBtn>
            )}
          </div>
        ) : (
          <div>
            <label style={labelSm}>NOVEDAD DE CANCELACIÓN (OBLIGATORIA)</label>
            <textarea style={{ ...inputStyle, minHeight: 56, resize: 'vertical' }}
              placeholder="ej. El cliente no contestó / producto agotado…"
              value={cancelReason} onChange={e => setCancelReason(e.target.value)} autoFocus />
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 10 }}>
              <GhostBtn onClick={() => setShowCancel(false)}>Volver</GhostBtn>
              <PrimaryBtn style={{ background: 'var(--neg)' }} disabled={!cancelReason.trim() || cancelMut.isPending}
                onClick={() => cancelMut.mutate()}>
                Confirmar cancelación
              </PrimaryBtn>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

// ─── Modal: nuevo pedido (canal administrativo) ───────────────────────────────

function NewOrderModal({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient()
  const [customerId, setCustomerId] = useState('')
  const [creatingCustomer, setCreatingCustomer] = useState(false)
  const [contactName, setContactName] = useState('')
  const [notes, setNotes] = useState('')
  const [deliveryMethod, setDeliveryMethod] = useState<DeliveryMethod>('PICKUP')
  const [deliveryAddress, setDeliveryAddress] = useState('')
  const [shippingCost, setShippingCost] = useState('')
  const [lines, setLines] = useState<{ productId: string; quantity: string; discountPct: string }[]>(
    [{ productId: '', quantity: '', discountPct: '' }])

  const { data: productsPage } = useQuery({ queryKey: ['products'], queryFn: () => productApi.listAll() })
  const { data: customers = [] } = useQuery({ queryKey: ['customers'], queryFn: customerApi.listAll })
  const products = (productsPage?.content ?? []).filter(p => p.active && p.salePrice != null)

  const createMut = useMutation({
    mutationFn: () => salesOrderApi.create({
      customerId: customerId || null,
      contactName: !customerId && contactName.trim() ? contactName.trim() : undefined,
      notes: notes.trim() || undefined,
      deliveryMethod,
      deliveryAddress: deliveryMethod === 'DELIVERY' ? deliveryAddress.trim() : undefined,
      shippingCost: deliveryMethod === 'DELIVERY' ? num(shippingCost) : 0,
      lines: lines
        .filter(l => l.productId && parseFloat(l.quantity) > 0)
        .map(l => ({
          productId: l.productId,
          quantity: parseFloat(l.quantity),
          discountPct: num(l.discountPct),
        })),
    }),
    onSuccess: order => {
      invalidarVentas(qc)
      qc.invalidateQueries({ queryKey: ['customers'] })
      toast(`Pedido ${order.orderNumber} creado`, 'success')
      onClose()
    },
    onError: (e: unknown) => {
      const msg = (e as { response?: { data?: { message?: string } } })?.response?.data?.message
      toast(msg ?? 'Error al crear el pedido', 'error')
    },
  })

  const validLines = lines.filter(l => l.productId && parseFloat(l.quantity) > 0)
  const bruto = validLines.reduce((acc, l) => {
    const p = products.find(pr => pr.id === l.productId)
    return acc + (p?.salePrice ?? 0) * parseFloat(l.quantity)
  }, 0)
  const descuento = validLines.reduce((acc, l) => {
    const p = products.find(pr => pr.id === l.productId)
    return acc + (p?.salePrice ?? 0) * parseFloat(l.quantity) * (num(l.discountPct) / 100)
  }, 0)
  const domicilio = deliveryMethod === 'DELIVERY' ? num(shippingCost) : 0
  const total = bruto - descuento + domicilio
  const descuentoFueraDeRango = lines.some(l => num(l.discountPct) < 0 || num(l.discountPct) > 100)
  const deliveryOk = deliveryMethod === 'PICKUP' || deliveryAddress.trim() !== ''

  return (
    <div style={overlay} onClick={onClose}>
      <div style={modal} onClick={e => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18 }}>
          <div style={{ fontSize: 16, fontWeight: 700 }}>Nuevo pedido</div>
          <button onClick={onClose} style={{ background: 'none', border: 'none', fontSize: 20, cursor: 'pointer', color: 'var(--muted)' }}>×</button>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 14 }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <label style={labelSm}>CLIENTE</label>
              <button type="button" onClick={() => setCreatingCustomer(true)}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--accent-text)', fontSize: 11.5, fontWeight: 600, fontFamily: 'inherit', padding: 0 }}>
                + Nuevo
              </button>
            </div>
            <Select
              style={{ width: '100%' }}
              value={customerId}
              onChange={v => setCustomerId(v)}
              options={[
                { value: '', label: 'Cliente anónimo' },
                ...customers.filter(c => !c.anonymous).map(c => ({ value: c.id, label: c.name })),
              ]}
            />
          </div>
          {!customerId && (
            <div>
              <label style={labelSm}>NOMBRE DE CONTACTO (OPCIONAL)</label>
              <input style={inputStyle} placeholder="ej. Restaurante El Puerto" value={contactName} onChange={e => setContactName(e.target.value)} />
            </div>
          )}
        </div>

        {/* Entrega */}
        <label style={labelSm}>ENTREGA</label>
        <div style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
          {(['PICKUP', 'DELIVERY'] as DeliveryMethod[]).map(m => (
            <button key={m} type="button" onClick={() => setDeliveryMethod(m)}
              style={{
                ...inputStyle, width: 'auto', cursor: 'pointer', fontWeight: deliveryMethod === m ? 700 : 500,
                borderColor: deliveryMethod === m ? 'var(--accent)' : 'var(--border)',
                background: deliveryMethod === m ? 'color-mix(in srgb, var(--accent) 10%, transparent)' : 'var(--bg)',
              }}>
              {DELIVERY_LABELS[m]}
            </button>
          ))}
        </div>
        {deliveryMethod === 'DELIVERY' && (
          <div style={{ display: 'flex', gap: 8, marginBottom: 14 }}>
            <input style={{ ...inputStyle, flex: 1 }} placeholder="Dirección de entrega *" value={deliveryAddress}
              onChange={e => setDeliveryAddress(e.target.value)} />
            <input style={{ ...inputStyle, width: 130 }} type="number" min="0" step="500"
              placeholder="Domicilio $" value={shippingCost}
              onChange={e => setShippingCost(e.target.value)} />
          </div>
        )}

        {/* Líneas */}
        <label style={labelSm}>LÍNEAS DEL PEDIDO</label>
        {lines.map((line, i) => (
          <div key={i} style={{ display: 'flex', gap: 8, marginBottom: 8, alignItems: 'center' }}>
            <Select
              style={{ flex: 1 }}
              value={line.productId}
              onChange={v => setLines(ls => ls.map((l, j) => j === i ? { ...l, productId: v } : l))}
              options={[
                { value: '', label: 'Selecciona producto…' },
                ...products.map(p => ({ value: p.id, label: `${p.name} — ${formatCOP(p.salePrice ?? 0)}` })),
              ]}
            />
            <input style={{ ...inputStyle, width: 82 }} type="number" min="0" step="0.5" placeholder="Cant."
              value={line.quantity}
              onChange={e => setLines(ls => ls.map((l, j) => j === i ? { ...l, quantity: e.target.value } : l))} />
            <input style={{ ...inputStyle, width: 78 }} type="number" min="0" max="100" step="5" placeholder="% dto"
              value={line.discountPct}
              onChange={e => setLines(ls => ls.map((l, j) => j === i ? { ...l, discountPct: e.target.value } : l))} />
            {lines.length > 1 && (
              <button onClick={() => setLines(ls => ls.filter((_, j) => j !== i))}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--muted)' }}>🗑️</button>
            )}
          </div>
        ))}
        <GhostBtn style={{ fontSize: 12, padding: '5px 10px', marginBottom: 14 }}
          onClick={() => setLines(ls => [...ls, { productId: '', quantity: '', discountPct: '' }])}>
          + Añadir línea
        </GhostBtn>

        <div style={{ marginBottom: 16 }}>
          <label style={labelSm}>NOTAS</label>
          <textarea style={{ ...inputStyle, minHeight: 52, resize: 'vertical' }} value={notes} onChange={e => setNotes(e.target.value)} />
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 16 }}>
          <div style={{ fontSize: 12.5, color: 'var(--text-2)', lineHeight: 1.7 }}>
            {(descuento > 0 || domicilio > 0) && (
              <>
                <div>Subtotal <b style={{ color: 'var(--text)' }}>{formatCOP(bruto)}</b></div>
                {descuento > 0 && (
                  <div style={{ color: 'var(--pos)' }}>Descuento − {formatCOP(descuento)}</div>
                )}
                {domicilio > 0 && <div>Domicilio {formatCOP(domicilio)}</div>}
              </>
            )}
            <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--text)' }}>
              Total: {formatCOP(total)}
            </div>
          </div>
          <PrimaryBtn
            disabled={validLines.length === 0 || !deliveryOk || descuentoFueraDeRango || createMut.isPending}
            onClick={() => createMut.mutate()}
          >
            {createMut.isPending ? 'Creando…' : 'Crear pedido'}
          </PrimaryBtn>
        </div>
      </div>
      {creatingCustomer && (
        <CustomerFormModal
          onClose={() => setCreatingCustomer(false)}
          onSaved={c => setCustomerId(c.id)}
        />
      )}
    </div>
  )
}

/** Columnas por las que se puede ordenar la tabla de pedidos. */
type CampoOrden = 'pedido' | 'cliente' | 'fecha' | 'total' | 'estado'

const valorOrden = (o: SalesOrderDto, campo: CampoOrden): string | number => {
  switch (campo) {
    case 'pedido':  return o.orderNumber
    case 'cliente': return o.customerName
    case 'fecha':   return o.createdAt
    case 'total':   return o.total
    case 'estado':  return ORDER_STATUS_LABELS[o.status]
  }
}

// ─── Página de Ventas ─────────────────────────────────────────────────────────

export function Sales() {
  const { lang } = useAppStore()
  const t = translations[lang]
  const qc = useQueryClient()
  const [statusFilter, setStatusFilter] = useState('all')
  const [orderSearch, setOrderSearch] = useState('')
  const [orderPage, setOrderPage] = useState(0)
  const [showNewOrder, setShowNewOrder] = useState(false)
  const [detail, setDetail] = useState<SalesOrderDto | null>(null)
  // El pedido más reciente primero: es el que se está atendiendo.
  const { sort, onSort } = useSort<CampoOrden>('fecha', 'desc')

  const { data: orders = [] } = useQuery({ queryKey: ['sales-orders'], queryFn: () => salesOrderApi.list() })
  const { data: links = [] } = useQuery({ queryKey: ['sales-order-links'], queryFn: salesLinkApi.listAll })

  const createLinkMut = useMutation({
    mutationFn: () => salesLinkApi.create('Enlace de pedidos'),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['sales-order-links'] }); toast('Enlace público creado', 'success') },
    onError: () => toast('Error al crear el enlace (requiere rol SUPERVISOR o ADMIN)', 'error'),
  })
  const toggleLinkMut = useMutation({
    mutationFn: (id: string) => salesLinkApi.toggle(id),
    onSuccess: l => { qc.invalidateQueries({ queryKey: ['sales-order-links'] }); toast(l.active ? 'Enlace activado' : 'Enlace desactivado', 'success') },
  })

  const PAGE_SIZE = 12
  const oq = orderSearch.trim().toLowerCase()
  const filtered = orders.filter(o =>
    (statusFilter === 'all' || o.status === statusFilter) &&
    (!oq || o.orderNumber.toLowerCase().includes(oq)
      || o.customerName.toLowerCase().includes(oq)
      || (o.invoiceNumber ?? '').toLowerCase().includes(oq)))
  const ordenados = [...filtered].sort(
    (a, b) => compareBy(valorOrden(a, sort.field), valorOrden(b, sort.field), sort.dir))
  const paged = ordenados.slice(orderPage * PAGE_SIZE, (orderPage + 1) * PAGE_SIZE)
  const count = (s: SalesOrderStatus) => orders.filter(o => o.status === s).length
  const revenue = orders.filter(o => ['PREPARING', 'DISPATCHED', 'DELIVERED'].includes(o.status))
    .reduce((acc, o) => acc + o.total, 0)

  function publicUrl(token: string) {
    return `${window.location.origin}/pedido/${token}`
  }

  return (
    <div style={pageStyle}>
      {showNewOrder && <NewOrderModal onClose={() => setShowNewOrder(false)} />}
      {detail && <OrderDetailModal order={detail} onClose={() => setDetail(null)} />}

      {/* KPIs */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 14 }}>
        <KpiCard label="Pendientes" value={String(count('PENDING'))} sub="por preparar" />
        <KpiCard label="En preparación" value={String(count('PREPARING'))} sub="empacando" />
        <KpiCard label="En despacho" value={String(count('DISPATCHED'))} sub="listos o en camino" />
        <KpiCard label={t.sa_revenue} value={formatCOP(revenue)} sub="en curso + entregado" />
      </div>

      {/* Enlace público */}
      <Card>
        <CardHeader title="Enlace público de pedidos" action={
          links.length === 0
            ? <PrimaryBtn onClick={() => createLinkMut.mutate()}>+ Generar enlace</PrimaryBtn>
            : <GhostBtn style={{ fontSize: 12, padding: '6px 11px' }} onClick={() => createLinkMut.mutate()}>+ Otro enlace</GhostBtn>
        } />
        <div style={{ padding: '4px 18px 14px' }}>
          {links.length === 0 && (
            <span style={{ fontSize: 13, color: 'var(--muted)' }}>
              Genera un enlace y compártelo: tus clientes podrán hacer pedidos sin necesidad de cuenta.
            </span>
          )}
          {links.map(l => (
            <div key={l.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '7px 0', flexWrap: 'wrap' }}>
              <StatusChip status={l.active ? 'confirmed' : 'critical'} label={l.active ? 'Activo' : 'Inactivo'} />
              <code style={{ fontSize: 12.5, color: 'var(--text)', background: 'var(--surface-2)', padding: '4px 10px', borderRadius: 6, overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: 380 }}>
                {publicUrl(l.token)}
              </code>
              <GhostBtn style={{ fontSize: 12, padding: '4px 10px' }} onClick={() => {
                navigator.clipboard.writeText(publicUrl(l.token))
                toast('Enlace copiado al portapapeles', 'success')
              }}>Copiar</GhostBtn>
              <GhostBtn style={{ fontSize: 12, padding: '4px 10px' }} onClick={() => toggleLinkMut.mutate(l.id)}>
                {l.active ? 'Desactivar' : 'Activar'}
              </GhostBtn>
            </div>
          ))}
        </div>
      </Card>

      {/* Pedidos — crece para llenar la ventana: sin `flex: 1` la tarjeta
          termina a media pantalla cuando hay pocos pedidos. */}
      <Card style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0 }}>
        <CardHeader title="Pedidos" subtitle="Clic en una fila para ver el detalle y avanzar el estado" action={
          <PrimaryBtn onClick={() => setShowNewOrder(true)}>+ Nuevo pedido</PrimaryBtn>
        } />

        <TableToolbar right={<CountPill>{filtered.length} de {orders.length}</CountPill>}>
          <input
            value={orderSearch}
            onChange={e => { setOrderSearch(e.target.value); setOrderPage(0) }}
            placeholder="Buscar por pedido, cliente o factura…"
            style={{
              width: 260, padding: '7px 11px', borderRadius: 8, border: '1px solid var(--border)',
              background: 'var(--surface)', color: 'var(--text)', fontSize: 12.5, fontFamily: 'inherit',
            }}
          />
          <FilterSelect value={statusFilter} onChange={v => { setStatusFilter(v); setOrderPage(0) }} options={[
            { value: 'all', label: 'Todos los estados' },
            { value: 'PENDING', label: 'Pendientes' },
            { value: 'PREPARING', label: 'En preparación' },
            { value: 'DISPATCHED', label: 'En despacho' },
            { value: 'DELIVERED', label: 'Entregados' },
            { value: 'CANCELLED', label: 'Cancelados' },
          ]} />
        </TableToolbar>

        {filtered.length === 0 ? (
          <EmptyState
            title={orders.length === 0 ? 'Todavía no hay pedidos' : 'Ningún pedido con estos filtros'}
            hint={orders.length === 0
              ? 'Crea el primero con «Nuevo pedido», o comparte el enlace público para que tus clientes pidan solos.'
              : 'Prueba con otro estado o borra lo que escribiste en el buscador.'}
            action={orders.length === 0
              ? <PrimaryBtn onClick={() => setShowNewOrder(true)}>+ Nuevo pedido</PrimaryBtn>
              : <GhostBtn onClick={() => { setStatusFilter('all'); setOrderSearch(''); setOrderPage(0) }}>Quitar filtros</GhostBtn>}
          />
        ) : (
          <>
            <div style={{ overflowX: 'auto', flex: 1 }}>
              <table className="erp-table" style={tableStyle}>
                <thead>
                  <tr>
                    <SortableTh field="pedido"  label="Pedido"  sort={sort} onSort={onSort} />
                    <SortableTh field="cliente" label="Cliente" sort={sort} onSort={onSort} />
                    <th style={thStyle}>Canal</th>
                    <th style={thStyle}>Entrega</th>
                    <SortableTh field="fecha"   label="Fecha"   sort={sort} onSort={onSort} />
                    <SortableTh field="total"   label="Total"   sort={sort} onSort={onSort} align="right" />
                    <th style={thStyle}>Factura</th>
                    <SortableTh field="estado"  label="Estado"  sort={sort} onSort={onSort} />
                  </tr>
                </thead>
                <tbody>
                  {paged.map(o => (
                    <tr key={o.id} className="is-clickable" onClick={() => setDetail(o)}>
                      <td style={tdStyle}>
                        <span style={{ fontWeight: 600, color: 'var(--accent-text)', fontSize: 12.5 }}>{o.orderNumber}</span>
                      </td>
                      <td style={{ ...tdStyle, fontWeight: 500, color: 'var(--text)' }}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 9 }}>
                          <Avatar name={o.customerName} size={26} />
                          <span>
                            {o.customerName}
                            {o.customerAnonymous && <span style={{ color: 'var(--muted)', fontSize: 11 }}> (anónimo)</span>}
                          </span>
                        </span>
                      </td>
                      <td style={tdStyle}>
                        {o.channel === 'PUBLIC'
                          ? <CeldaIcono icon={<IconoGlobo />}>Público</CeldaIcono>
                          : <CeldaIcono icon={<IconoTienda />}>Panel</CeldaIcono>}
                      </td>
                      <td style={tdStyle}>
                        {o.deliveryMethod === 'DELIVERY'
                          ? <CeldaIcono icon={<IconoMoto />}>Domicilio</CeldaIcono>
                          : <CeldaIcono icon={<IconoTienda />}>Recogida</CeldaIcono>}
                      </td>
                      <td style={tdStyle}>{new Date(o.createdAt).toLocaleDateString('es-CO', { day: '2-digit', month: 'short' })}</td>
                      <td className="num" style={{ ...tdStyle, fontWeight: 600, color: 'var(--text)' }}>{formatCOP(o.total)}</td>
                      <td style={tdStyle}>
                        {o.invoiceNumber
                          ? <span style={{ fontSize: 12 }}>{o.invoiceNumber}</span>
                          : <span style={{ color: 'var(--muted)', fontSize: 12 }}>—</span>}
                      </td>
                      <td style={tdStyle}><StatusChip status={STATUS_TO_CHIP[o.status]} label={ORDER_STATUS_LABELS[o.status]} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <PaginationFooter total={filtered.length} page={orderPage} pageSize={PAGE_SIZE}
              onPage={setOrderPage} unit="pedidos" />
          </>
        )}
      </Card>
    </div>
  )
}
