import React, { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  purchaseReturnApi, type PurchaseReturnDto, type PurchaseReturnSettlement,
} from './api/purchaseReturnApi'
import { supplierApi } from './api/supplierApi'
import { purchaseOrderApi } from './api/purchaseOrderApi'
import { productApi } from '../catalog/api/productApi'
import { warehouseApi } from '../inventory/api/warehouseApi'
import {
  Card, CardHeader, GhostBtn, PrimaryBtn, Select, StatusChip,
  tableStyle, thStyle, tdStyle,
} from '../../shared/helpers'
import { formatCOP } from '../../shared/currency'
import { fechaLocalISO } from '../../shared/fechas'
import { toast } from '../../shared/toast'
import { mensajeDeError } from '../../api/mensajeDeError'

const ESTADO_LABEL: Record<string, string> = {
  DRAFT: 'Borrador', CONFIRMED: 'Confirmada', CANCELLED: 'Anulada',
}

const LIQUIDACION_LABEL: Record<PurchaseReturnSettlement, string> = {
  CREDIT_NOTE: 'Baja la deuda',
  REPLACEMENT: 'Reponen la mercancía',
}

const overlay: React.CSSProperties = {
  position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)',
  display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000,
}
const modal: React.CSSProperties = {
  background: 'var(--surface)', borderRadius: 16, boxShadow: 'var(--shadow)',
  width: '92vw', maxWidth: 640, maxHeight: '88vh', overflow: 'auto', padding: 22,
  display: 'flex', flexDirection: 'column', gap: 14,
}
const label: React.CSSProperties = {
  fontSize: 12.5, fontWeight: 600, color: 'var(--text-2)', marginBottom: 5, display: 'block',
}
const input: React.CSSProperties = {
  width: '100%', padding: '8px 10px', borderRadius: 8,
  border: '1px solid var(--border)', background: 'var(--surface)',
  color: 'var(--text)', fontSize: 13.5, boxSizing: 'border-box',
}
const vacio: React.CSSProperties = {
  padding: '32px 20px', textAlign: 'center', color: 'var(--muted)', fontSize: 13.5,
}

// ── Modal: armar y confirmar una devolución ──────────────────────────────────

function DevolucionModal({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient()
  const [proveedorId, setProveedorId] = useState('')
  const [ordenId, setOrdenId] = useState('')
  const [almacenId, setAlmacenId] = useState('')
  const [fecha, setFecha] = useState(() => fechaLocalISO())
  const [motivo, setMotivo] = useState('')
  const [liquidacion, setLiquidacion] = useState<PurchaseReturnSettlement>('CREDIT_NOTE')
  const [borrador, setBorrador] = useState<PurchaseReturnDto | null>(null)

  const [productoId, setProductoId] = useState('')
  const [cantidad, setCantidad] = useState('')
  const [costo, setCosto] = useState('')

  const { data: proveedores = [] } = useQuery({ queryKey: ['suppliers'], queryFn: supplierApi.listAll })
  const { data: ordenes = [] } = useQuery({ queryKey: ['purchase-orders'], queryFn: purchaseOrderApi.listAll })
  const { data: productos } = useQuery({ queryKey: ['products'], queryFn: () => productApi.listAll(0, 500) })
  const { data: almacenes = [] } = useQuery({ queryKey: ['warehouses'], queryFn: warehouseApi.listAll })

  // Solo las órdenes recibidas de ese proveedor: de una que no llegó no hay
  // nada que devolver.
  const ordenesDelProveedor = ordenes.filter(o =>
    o.supplierId === proveedorId &&
    (o.status === 'RECEIVED' || o.status === 'PARTIALLY_RECEIVED'))

  const crear = useMutation({
    mutationFn: () => purchaseReturnApi.create({
      supplierId: proveedorId,
      purchaseOrderId: ordenId || null,
      warehouseId: almacenId || null,
      returnDate: fecha,
      reason: motivo.trim(),
      settlement: liquidacion,
    }),
    onSuccess: d => setBorrador(d),
    onError: e => toast(mensajeDeError(e, 'No se pudo crear la devolución'), 'error'),
  })

  const agregar = useMutation({
    mutationFn: () => purchaseReturnApi.addLine(
      borrador!.id, productoId,
      Number(cantidad.replace(',', '.')), Number(costo.replace(',', '.'))),
    onSuccess: d => {
      setBorrador(d); setProductoId(''); setCantidad(''); setCosto('')
    },
    onError: e => toast(mensajeDeError(e, 'No se pudo agregar la línea'), 'error'),
  })

  const quitar = useMutation({
    mutationFn: (lineId: string) => purchaseReturnApi.removeLine(borrador!.id, lineId),
    onSuccess: d => setBorrador(d),
    onError: e => toast(mensajeDeError(e, 'No se pudo quitar la línea'), 'error'),
  })

  const confirmar = useMutation({
    mutationFn: () => purchaseReturnApi.confirm(borrador!.id),
    onSuccess: d => {
      qc.invalidateQueries({ queryKey: ['purchase-returns'] })
      qc.invalidateQueries({ queryKey: ['inventory-stock'] })
      qc.invalidateQueries({ queryKey: ['accounts-payable'] })
      qc.invalidateQueries({ queryKey: ['reports'] })
      toast(
        d.settlement === 'CREDIT_NOTE'
          ? `Devolución ${d.number} confirmada · la deuda bajó ${formatCOP(d.total)}`
          : `Devolución ${d.number} confirmada · el proveedor debe reponerla`,
        'success')
      onClose()
    },
    onError: e => toast(mensajeDeError(e, 'No se pudo confirmar la devolución'), 'error'),
  })

  const puedeCrear = proveedorId !== '' && motivo.trim() !== ''
    && (liquidacion === 'REPLACEMENT' || ordenId !== '')

  const puedeAgregar = productoId !== '' && Number(cantidad) > 0 && Number(costo) >= 0

  // Al elegir producto se propone su costo de compra: casi siempre es ese.
  const elegirProducto = (id: string) => {
    setProductoId(id)
    const p = productos?.content.find(x => x.id === id)
    if (p && costo === '') setCosto(String(p.purchaseCostLast ?? p.purchaseCost ?? ''))
  }

  return (
    <div style={overlay} onClick={onClose}>
      <div style={modal} onClick={e => e.stopPropagation()}>
        <h3 style={{ margin: 0, fontSize: 17, color: 'var(--text)' }}>
          {borrador ? `Devolución ${borrador.number}` : 'Devolver mercancía a un proveedor'}
        </h3>

        {!borrador && (
          <>
            <div>
              <span style={label}>Proveedor</span>
              <Select
                style={{ width: '100%' }}
                value={proveedorId}
                onChange={v => { setProveedorId(v); setOrdenId('') }}
                options={[
                  { value: '', label: 'Elegir proveedor…' },
                  ...proveedores.map(p => ({ value: p.id, label: p.name })),
                ]}
              />
            </div>

            <div>
              <span style={label}>Qué se acordó</span>
              <Select
                style={{ width: '100%' }}
                value={liquidacion}
                onChange={v => setLiquidacion(v as PurchaseReturnSettlement)}
                options={[
                  { value: 'CREDIT_NOTE', label: 'Que baje la deuda' },
                  { value: 'REPLACEMENT', label: 'Que repongan la mercancía' },
                ]}
              />
            </div>

            <div>
              <span style={label}>
                Orden de compra {liquidacion === 'CREDIT_NOTE' ? '' : '(opcional)'}
              </span>
              <Select
                style={{ width: '100%' }}
                value={ordenId}
                onChange={setOrdenId}
                options={[
                  { value: '', label: proveedorId ? 'Elegir orden…' : 'Elige primero el proveedor' },
                  ...ordenesDelProveedor.map(o => ({
                    value: o.id, label: `${o.orderNumber} · ${formatCOP(o.total)}`,
                  })),
                ]}
              />
              {liquidacion === 'CREDIT_NOTE' && (
                <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 4 }}>
                  Hace falta para saber de qué deuda descontar.
                </div>
              )}
            </div>

            <div style={{ display: 'flex', gap: 12 }}>
              <div style={{ flex: 1 }}>
                <span style={label}>Almacén de donde sale</span>
                <Select
                  style={{ width: '100%' }}
                  value={almacenId}
                  onChange={setAlmacenId}
                  options={[
                    { value: '', label: 'Principal' },
                    ...almacenes.filter(w => w.active).map(w => ({ value: w.id, label: w.name })),
                  ]}
                />
              </div>
              <div style={{ flex: 1 }}>
                <span style={label}>Fecha</span>
                <input type="date" value={fecha} style={input}
                       onChange={e => setFecha(e.target.value)} />
              </div>
            </div>

            <div>
              <span style={label}>Motivo</span>
              <textarea value={motivo} rows={2} style={{ ...input, resize: 'vertical' }}
                        onChange={e => setMotivo(e.target.value)}
                        placeholder="Llegó en mal estado" />
              <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 4 }}>
                Queda en el movimiento de inventario: así la pérdida no parece merma de la casa.
              </div>
            </div>

            <div style={{ display: 'flex', gap: 9, justifyContent: 'flex-end' }}>
              <GhostBtn onClick={onClose}>Cancelar</GhostBtn>
              <PrimaryBtn onClick={() => crear.mutate()} loading={crear.isPending} disabled={!puedeCrear}>
                Continuar
              </PrimaryBtn>
            </div>
          </>
        )}

        {borrador && (
          <>
            <div style={{ fontSize: 12.5, color: 'var(--muted)' }}>
              {borrador.supplierName}
              {borrador.purchaseOrderNumber && ` · ${borrador.purchaseOrderNumber}`}
              {' · '}{LIQUIDACION_LABEL[borrador.settlement]}
            </div>

            {borrador.lines.length > 0 && (
              <table className="erp-table" style={tableStyle}>
                <thead>
                  <tr>
                    <th style={thStyle}>Producto</th>
                    <th style={{ ...thStyle, textAlign: 'right' }}>Cantidad</th>
                    <th style={{ ...thStyle, textAlign: 'right' }}>Costo</th>
                    <th style={{ ...thStyle, textAlign: 'right' }}>Total</th>
                    <th style={{ ...thStyle, width: 40 }} />
                  </tr>
                </thead>
                <tbody>
                  {borrador.lines.map(l => (
                    <tr key={l.id}>
                      <td style={tdStyle}>{l.productName}</td>
                      <td style={{ ...tdStyle, textAlign: 'right' }}>{l.quantity}</td>
                      <td style={{ ...tdStyle, textAlign: 'right' }}>{formatCOP(l.unitCost)}</td>
                      <td style={{ ...tdStyle, textAlign: 'right', fontWeight: 600 }}>
                        {formatCOP(l.lineTotal)}
                      </td>
                      <td style={{ ...tdStyle, textAlign: 'center' }}>
                        <GhostBtn onClick={() => quitar.mutate(l.id)}
                                  style={{ padding: '3px 8px', fontSize: 12 }}>×</GhostBtn>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            <div style={{ display: 'flex', gap: 9, alignItems: 'flex-end', flexWrap: 'wrap' }}>
              <div style={{ flex: 2, minWidth: 180 }}>
                <span style={label}>Producto</span>
                <Select
                  style={{ width: '100%' }}
                  value={productoId}
                  onChange={elegirProducto}
                  options={[
                    { value: '', label: 'Elegir…' },
                    ...(productos?.content ?? []).map(p => ({ value: p.id, label: p.name })),
                  ]}
                />
              </div>
              <div style={{ flex: 1, minWidth: 90 }}>
                <span style={label}>Cantidad</span>
                <input type="number" min={0} step="0.001" value={cantidad} style={input}
                       onChange={e => setCantidad(e.target.value)} />
              </div>
              <div style={{ flex: 1, minWidth: 100 }}>
                <span style={label}>Costo unitario</span>
                <input type="number" min={0} value={costo} style={input}
                       onChange={e => setCosto(e.target.value)} />
              </div>
              <GhostBtn onClick={() => agregar.mutate()} disabled={!puedeAgregar}>
                Agregar
              </GhostBtn>
            </div>

            <div style={{
              display: 'flex', justifyContent: 'space-between', alignItems: 'center',
              paddingTop: 10, borderTop: '1px solid var(--line)',
            }}>
              <span style={{ fontSize: 13.5, color: 'var(--text-2)' }}>Total a devolver</span>
              <span style={{ fontSize: 18, fontWeight: 700, color: 'var(--text)' }}>
                {formatCOP(borrador.total)}
              </span>
            </div>

            <div style={{ display: 'flex', gap: 9, justifyContent: 'flex-end' }}>
              <GhostBtn onClick={onClose}>Dejar en borrador</GhostBtn>
              <PrimaryBtn
                onClick={() => confirmar.mutate()}
                loading={confirmar.isPending}
                disabled={borrador.lines.length === 0}
              >
                Confirmar devolución
              </PrimaryBtn>
            </div>
            <div style={{ fontSize: 12, color: 'var(--muted)', textAlign: 'right' }}>
              Confirmar saca la mercancía del inventario
              {borrador.settlement === 'CREDIT_NOTE' && ' y baja la deuda'}.
            </div>
          </>
        )}
      </div>
    </div>
  )
}

// ── Pestaña de devoluciones ──────────────────────────────────────────────────

export function PurchaseReturns() {
  const [creando, setCreando] = useState(false)
  const { data: devoluciones = [], isLoading } = useQuery({
    queryKey: ['purchase-returns'], queryFn: purchaseReturnApi.listAll,
  })

  return (
    <>
      <Card>
        <CardHeader
          title="Devoluciones a proveedores"
          action={<PrimaryBtn onClick={() => setCreando(true)}>+ Nueva devolución</PrimaryBtn>}
        />
        {isLoading && <div style={vacio}>Cargando…</div>}
        {!isLoading && devoluciones.length === 0 && (
          <div style={vacio}>
            No has devuelto mercancía a ningún proveedor.
            <div style={{ marginTop: 6, fontSize: 12.5 }}>
              Registrar la devolución en vez de una merma deja claro que la
              pérdida fue del proveedor, y baja la deuda si así se acordó.
            </div>
          </div>
        )}
        {devoluciones.length > 0 && (
          <table className="erp-table" style={tableStyle}>
            <thead>
              <tr>
                <th style={thStyle}>Número</th>
                <th style={thStyle}>Fecha</th>
                <th style={thStyle}>Proveedor</th>
                <th style={thStyle}>Orden</th>
                <th style={thStyle}>Motivo</th>
                <th style={thStyle}>Acuerdo</th>
                <th style={thStyle}>Estado</th>
                <th style={{ ...thStyle, textAlign: 'right' }}>Total</th>
              </tr>
            </thead>
            <tbody>
              {devoluciones.map(d => (
                <tr key={d.id}>
                  <td style={{ ...tdStyle, fontWeight: 600 }}>{d.number}</td>
                  <td style={tdStyle}>{d.returnDate}</td>
                  <td style={tdStyle}>{d.supplierName}</td>
                  <td style={{ ...tdStyle, color: 'var(--text-2)' }}>
                    {d.purchaseOrderNumber ?? '—'}
                  </td>
                  <td style={{ ...tdStyle, color: 'var(--text-2)', maxWidth: 220 }}>{d.reason}</td>
                  <td style={{ ...tdStyle, fontSize: 12.5, color: 'var(--text-2)' }}>
                    {LIQUIDACION_LABEL[d.settlement]}
                  </td>
                  <td style={tdStyle}>
                    <StatusChip status={d.status} label={ESTADO_LABEL[d.status]} />
                  </td>
                  <td style={{ ...tdStyle, textAlign: 'right', fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>
                    {formatCOP(d.total)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>

      {creando && <DevolucionModal onClose={() => setCreando(false)} />}
    </>
  )
}
