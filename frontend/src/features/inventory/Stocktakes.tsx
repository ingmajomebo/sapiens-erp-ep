import React, { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  stocktakeApi, type StocktakeDto, type StocktakeLineDto,
} from './api/stocktakeApi'
import { productApi } from '../catalog/api/productApi'
import { warehouseApi } from './api/warehouseApi'
import {
  Card, CardHeader, KpiCard, GhostBtn, PrimaryBtn, Select, StatusChip,
  tableStyle, thStyle, tdStyle,
} from '../../shared/helpers'
import { formatCOP } from '../../shared/currency'
import { fechaLocalISO } from '../../shared/fechas'
import { toast } from '../../shared/toast'
import { mensajeDeError } from '../../api/mensajeDeError'

const UNIDAD: Record<string, string> = {
  KG: 'kg', LB: 'lb', UNIT: 'und', PACKAGE: 'paq', LITER: 'L',
}

const ESTADO_LABEL: Record<string, string> = {
  DRAFT: 'En conteo', CONFIRMED: 'Confirmado', CANCELLED: 'Anulado',
}

function unidad(u: string) { return UNIDAD[u] ?? u.toLowerCase() }

function numero(n: number) {
  return Number(n).toLocaleString('es-CO', { maximumFractionDigits: 3 })
}

/** Falta en rojo, sobra en verde, cuadra en gris. */
function colorDiferencia(d: number) {
  if (d < 0) return 'var(--neg)'
  if (d > 0) return 'var(--pos)'
  return 'var(--muted)'
}

const overlay: React.CSSProperties = {
  position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)',
  display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000,
}
const modal: React.CSSProperties = {
  background: 'var(--surface)', borderRadius: 16, boxShadow: 'var(--shadow)',
  width: '92vw', maxWidth: 480, padding: 22,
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

// ── Modal: abrir un conteo ───────────────────────────────────────────────────

function AbrirConteoModal({ onClose, onAbierto }: {
  onClose: () => void
  onAbierto: (c: StocktakeDto) => void
}) {
  const [almacenId, setAlmacenId] = useState('')
  const [fecha, setFecha] = useState(() => fechaLocalISO())
  const [notas, setNotas] = useState('')
  const [prellenar, setPrellenar] = useState(true)

  const { data: almacenes = [] } = useQuery({
    queryKey: ['warehouses'], queryFn: warehouseApi.listAll,
  })

  const abrir = useMutation({
    mutationFn: () => stocktakeApi.open({
      warehouseId: almacenId || null,
      countDate: fecha,
      notes: notas.trim() || null,
      includeProductsWithStock: prellenar,
    }),
    onSuccess: c => {
      toast(`Conteo ${c.number} abierto con ${c.lineCount} productos`, 'success')
      onAbierto(c)
      onClose()
    },
    onError: e => toast(mensajeDeError(e, 'No se pudo completar la operación'), 'error'),
  })

  return (
    <div style={overlay} onClick={onClose}>
      <div style={modal} onClick={e => e.stopPropagation()}>
        <h3 style={{ margin: 0, fontSize: 17, color: 'var(--text)' }}>Abrir un conteo</h3>

        <div>
          <span style={label}>Almacén</span>
          <Select
            style={{ width: '100%' }}
            value={almacenId}
            onChange={setAlmacenId}
            options={[
              { value: '', label: 'Todos' },
              ...almacenes.filter(w => w.active).map(w => ({ value: w.id, label: w.name })),
            ]}
          />
        </div>

        <div>
          <span style={label}>Fecha del conteo</span>
          <input type="date" value={fecha} style={input}
                 onChange={e => setFecha(e.target.value)} />
        </div>

        <label style={{ display: 'flex', gap: 9, alignItems: 'flex-start', cursor: 'pointer' }}>
          <input type="checkbox" checked={prellenar} style={{ marginTop: 3 }}
                 onChange={e => setPrellenar(e.target.checked)} />
          <span style={{ fontSize: 13, color: 'var(--text-2)' }}>
            Traer los productos que hoy tienen existencia
            <span style={{ display: 'block', color: 'var(--muted)', fontSize: 12, marginTop: 2 }}>
              Es lo normal. Si lo apagas, agregas los productos uno por uno.
            </span>
          </span>
        </label>

        <div>
          <span style={label}>Notas</span>
          <textarea value={notas} rows={2} style={{ ...input, resize: 'vertical' }}
                    onChange={e => setNotas(e.target.value)}
                    placeholder="Conteo de cierre de mes" />
        </div>

        <div style={{
          fontSize: 12.5, color: 'var(--muted)', background: 'var(--bg)',
          padding: '9px 11px', borderRadius: 8, lineHeight: 1.45,
        }}>
          Al abrirlo se guarda lo que el sistema cree que hay. Esa cifra ya no
          cambia mientras cuentas, para que la diferencia sea real.
        </div>

        <div style={{ display: 'flex', gap: 9, justifyContent: 'flex-end' }}>
          <GhostBtn onClick={onClose}>Cancelar</GhostBtn>
          <PrimaryBtn onClick={() => abrir.mutate()} loading={abrir.isPending}>
            Abrir conteo
          </PrimaryBtn>
        </div>
      </div>
    </div>
  )
}

// ── Detalle de un conteo ─────────────────────────────────────────────────────

function DetalleConteo({ id, onVolver }: { id: string; onVolver: () => void }) {
  const qc = useQueryClient()
  const [agregando, setAgregando] = useState('')

  const { data: conteo, isLoading } = useQuery({
    queryKey: ['stocktake', id], queryFn: () => stocktakeApi.get(id),
  })
  const { data: productos } = useQuery({
    queryKey: ['products'], queryFn: () => productApi.listAll(0, 500),
  })

  const refrescar = (c: StocktakeDto) => {
    qc.setQueryData(['stocktake', id], c)
    qc.invalidateQueries({ queryKey: ['stocktakes'] })
  }

  const contar = useMutation({
    mutationFn: ({ lineId, cantidad }: { lineId: string; cantidad: number }) =>
      stocktakeApi.countLine(id, lineId, cantidad),
    onSuccess: refrescar,
    onError: e => toast(mensajeDeError(e, 'No se pudo completar la operación'), 'error'),
  })

  const agregar = useMutation({
    mutationFn: (productId: string) => stocktakeApi.addLine(id, productId),
    onSuccess: c => { refrescar(c); setAgregando('') },
    onError: e => toast(mensajeDeError(e, 'No se pudo completar la operación'), 'error'),
  })

  const quitar = useMutation({
    mutationFn: (lineId: string) => stocktakeApi.removeLine(id, lineId),
    onSuccess: refrescar,
    onError: e => toast(mensajeDeError(e, 'No se pudo completar la operación'), 'error'),
  })

  const confirmar = useMutation({
    mutationFn: () => stocktakeApi.confirm(id),
    onSuccess: c => {
      refrescar(c)
      qc.invalidateQueries({ queryKey: ['inventory-stock'] })
      qc.invalidateQueries({ queryKey: ['reports'] })
      toast(`Conteo ${c.number} confirmado: los ajustes quedaron aplicados`, 'success')
    },
    onError: e => toast(mensajeDeError(e, 'No se pudo completar la operación'), 'error'),
  })

  const anular = useMutation({
    mutationFn: () => stocktakeApi.cancel(id),
    onSuccess: c => { refrescar(c); toast(`Conteo ${c.number} anulado`, 'success') },
    onError: e => toast(mensajeDeError(e, 'No se pudo completar la operación'), 'error'),
  })

  if (isLoading || !conteo) {
    return <div style={vacio}>Cargando el conteo…</div>
  }

  const editable = conteo.status === 'DRAFT'
  const conDiferencia = conteo.lines.filter(l => l.counted && l.difference !== 0)
  const yaEstan = new Set(conteo.lines.map(l => l.productId))
  const disponibles = (productos?.content ?? [])
    .filter(p => !yaEstan.has(p.id) && p.inventoryTrackingEnabled)

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <Card>
        <CardHeader
          title={`Conteo ${conteo.number}`}
          action={
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <StatusChip status={conteo.status} label={ESTADO_LABEL[conteo.status]} />
              <GhostBtn onClick={onVolver}>Volver</GhostBtn>
            </div>
          }
        />
        <div style={{ padding: '0 20px 18px', display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{
            display: 'grid', gap: 12,
            gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
          }}>
            <KpiCard label="Productos" value={`${conteo.countedCount} / ${conteo.lineCount}`}
                     sub="contados" />
            <KpiCard label="Con diferencia" value={String(conDiferencia.length)}
                     color={conDiferencia.length > 0 ? 'var(--warn)' : undefined} />
            <KpiCard label="Diferencia en plata"
                     value={formatCOP(conteo.totalDifferenceValue)}
                     color={colorDiferencia(conteo.totalDifferenceValue)} />
          </div>

          <div style={{ fontSize: 12.5, color: 'var(--muted)' }}>
            {conteo.warehouseName ?? 'Todos los almacenes'} · {conteo.countDate}
            {conteo.createdBy && ` · abierto por ${conteo.createdBy}`}
            {conteo.confirmedBy && ` · confirmado por ${conteo.confirmedBy}`}
          </div>

          {editable && (
            <div style={{ display: 'flex', gap: 9, alignItems: 'flex-end', flexWrap: 'wrap' }}>
              <div style={{ minWidth: 240, flex: 1 }}>
                <span style={label}>Agregar un producto que falte</span>
                <Select
                  style={{ width: '100%' }}
                  value={agregando}
                  onChange={v => { setAgregando(v); if (v) agregar.mutate(v) }}
                  options={[
                    { value: '', label: 'Buscar producto…' },
                    ...disponibles.map(p => ({ value: p.id, label: p.name })),
                  ]}
                />
              </div>
              <PrimaryBtn
                onClick={() => confirmar.mutate()}
                loading={confirmar.isPending}
                disabled={conteo.countedCount === 0}
              >
                Confirmar y ajustar
              </PrimaryBtn>
              <GhostBtn onClick={() => anular.mutate()}>Anular</GhostBtn>
            </div>
          )}

          {editable && conteo.countedCount === 0 && (
            <div style={{ fontSize: 12.5, color: 'var(--muted)' }}>
              Escribe lo contado en cada producto. Confirmar genera un ajuste por
              cada diferencia, con el número del conteo como motivo.
            </div>
          )}
        </div>
      </Card>

      <Card>
        <CardHeader title="Productos" />
        {conteo.lines.length === 0 && (
          <div style={vacio}>Este conteo todavía no tiene productos.</div>
        )}
        {conteo.lines.length > 0 && (
          <table className="erp-table" style={tableStyle}>
            <thead>
              <tr>
                <th style={thStyle}>Producto</th>
                <th style={{ ...thStyle, textAlign: 'right' }}>Sistema</th>
                <th style={{ ...thStyle, textAlign: 'right', width: 150 }}>Contado</th>
                <th style={{ ...thStyle, textAlign: 'right' }}>Diferencia</th>
                <th style={{ ...thStyle, textAlign: 'right' }}>En plata</th>
                {editable && <th style={{ ...thStyle, width: 40 }} />}
              </tr>
            </thead>
            <tbody>
              {conteo.lines.map(l => (
                <FilaConteo
                  key={l.id}
                  linea={l}
                  editable={editable}
                  onContar={cantidad => contar.mutate({ lineId: l.id, cantidad })}
                  onQuitar={() => quitar.mutate(l.id)}
                />
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </div>
  )
}

function FilaConteo({ linea, editable, onContar, onQuitar }: {
  linea: StocktakeLineDto
  editable: boolean
  onContar: (cantidad: number) => void
  onQuitar: () => void
}) {
  // Se guarda al salir del campo, no en cada tecla: contando 80 productos,
  // una petición por pulsación satura y pierde lo escrito.
  const [valor, setValor] = useState(
    linea.countedQuantity !== null ? String(linea.countedQuantity) : '')

  const guardar = () => {
    const n = Number(valor.replace(',', '.'))
    if (valor.trim() === '' || Number.isNaN(n) || n < 0) return
    if (linea.countedQuantity !== null && n === linea.countedQuantity) return
    onContar(n)
  }

  return (
    <tr>
      <td style={tdStyle}>
        {linea.productName}
        {linea.sku && <span style={{ color: 'var(--muted)', fontSize: 12 }}> · {linea.sku}</span>}
      </td>
      <td style={{ ...tdStyle, textAlign: 'right', color: 'var(--text-2)', fontVariantNumeric: 'tabular-nums' }}>
        {numero(linea.expectedQuantity)} {unidad(linea.unitOfMeasure)}
      </td>
      <td style={{ ...tdStyle, textAlign: 'right' }}>
        {editable ? (
          <input
            type="number"
            min={0}
            step="0.001"
            value={valor}
            onChange={e => setValor(e.target.value)}
            onBlur={guardar}
            onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }}
            placeholder="—"
            aria-label={`Cantidad contada de ${linea.productName}`}
            style={{ ...input, width: 110, textAlign: 'right', padding: '6px 8px' }}
          />
        ) : (
          <span style={{ fontVariantNumeric: 'tabular-nums' }}>
            {linea.counted ? numero(linea.countedQuantity ?? 0) : '—'}
          </span>
        )}
      </td>
      <td style={{
        ...tdStyle, textAlign: 'right', fontWeight: 600,
        fontVariantNumeric: 'tabular-nums',
        color: linea.counted ? colorDiferencia(linea.difference) : 'var(--muted)',
      }}>
        {linea.counted
          ? `${linea.difference > 0 ? '+' : ''}${numero(linea.difference)}`
          : '—'}
      </td>
      <td style={{
        ...tdStyle, textAlign: 'right', fontVariantNumeric: 'tabular-nums',
        color: linea.counted ? colorDiferencia(linea.difference) : 'var(--muted)',
      }}>
        {linea.counted ? formatCOP(linea.differenceValue) : '—'}
      </td>
      {editable && (
        <td style={{ ...tdStyle, textAlign: 'center' }}>
          <GhostBtn onClick={onQuitar} title="Quitar del conteo"
                    style={{ padding: '3px 8px', fontSize: 12 }}>×</GhostBtn>
        </td>
      )}
    </tr>
  )
}

// ── Pantalla ─────────────────────────────────────────────────────────────────

export default function Stocktakes() {
  const [abriendo, setAbriendo] = useState(false)
  const [abierto, setAbierto] = useState<string | null>(null)

  const { data: conteos = [], isLoading } = useQuery({
    queryKey: ['stocktakes'], queryFn: stocktakeApi.listAll,
  })

  return (
    <div style={{
      padding: '24px 26px 40px', display: 'flex', flexDirection: 'column',
      gap: 20, animation: 'fadeUp 0.25s ease',
    }}>
      {abierto ? (
        <DetalleConteo id={abierto} onVolver={() => setAbierto(null)} />
      ) : (
        <Card>
          <CardHeader
            title="Conteos"
            action={<PrimaryBtn onClick={() => setAbriendo(true)}>+ Abrir conteo</PrimaryBtn>}
          />
          {isLoading && <div style={vacio}>Cargando…</div>}
          {!isLoading && conteos.length === 0 && (
            <div style={vacio}>
              Todavía no has hecho ningún conteo.
              <div style={{ marginTop: 6, fontSize: 12.5 }}>
                Un conteo compara lo que hay en la cámara con lo que dice el
                sistema y deja el ajuste con su explicación.
              </div>
            </div>
          )}
          {conteos.length > 0 && (
            <table className="erp-table" style={tableStyle}>
              <thead>
                <tr>
                  <th style={thStyle}>Número</th>
                  <th style={thStyle}>Fecha</th>
                  <th style={thStyle}>Almacén</th>
                  <th style={thStyle}>Estado</th>
                  <th style={{ ...thStyle, textAlign: 'right' }}>Contados</th>
                  <th style={{ ...thStyle, textAlign: 'right' }}>Diferencia</th>
                  <th style={thStyle}>Responsable</th>
                </tr>
              </thead>
              <tbody>
                {conteos.map(c => (
                  <tr key={c.id} onClick={() => setAbierto(c.id)} style={{ cursor: 'pointer' }}>
                    <td style={{ ...tdStyle, fontWeight: 600 }}>{c.number}</td>
                    <td style={tdStyle}>{c.countDate}</td>
                    <td style={{ ...tdStyle, color: 'var(--text-2)' }}>
                      {c.warehouseName ?? 'Todos'}
                    </td>
                    <td style={tdStyle}>
                      <StatusChip status={c.status} label={ESTADO_LABEL[c.status]} />
                    </td>
                    <td style={{ ...tdStyle, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>
                      {c.countedCount} / {c.lineCount}
                    </td>
                    <td style={{
                      ...tdStyle, textAlign: 'right', fontWeight: 600,
                      fontVariantNumeric: 'tabular-nums',
                      color: colorDiferencia(c.totalDifferenceValue),
                    }}>
                      {formatCOP(c.totalDifferenceValue)}
                    </td>
                    <td style={{ ...tdStyle, color: 'var(--text-2)', fontSize: 12.5 }}>
                      {c.confirmedBy ?? c.createdBy ?? '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      )}

      {abriendo && (
        <AbrirConteoModal
          onClose={() => setAbriendo(false)}
          onAbierto={c => setAbierto(c.id)}
        />
      )}
    </div>
  )
}
