import { useMemo, useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  Card, CardHeader, KpiCard, StatusChip, PrimaryBtn, GhostBtn, Select,
  TableToolbar, CountPill, EmptyState, SortableTh,
  tableStyle, thStyle, tdStyle,
} from '../../shared/helpers'
import { pageStyle, useSort, compareBy } from '../../shared/kit'
import { formatCOP } from '../../shared/currency'
import { mensajeDeError } from '../../api/mensajeDeError'
import { productApi, type ProductDto } from '../catalog/api/productApi'
import {
  marketplaceApi,
  PLATFORM_LABELS, ORDER_STATUS_LABELS,
  type MarketplaceOrderDto, type MarketplaceOrderStatus, type MarketplacePlatform,
} from './api/marketplaceApi'

/** El chip de estado del kit solo entiende unas pocas palabras; se traduce. */
const STATUS_TO_CHIP: Record<MarketplaceOrderStatus, string> = {
  RECEIVED: 'pending',
  ACCEPTED: 'ok',
  REJECTED: 'critical',
  CANCELLED: 'critical',
  FAILED: 'critical',
}

const fmtHora = (v: string | null) =>
  v ? new Date(v).toLocaleString('es-CO', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—'

type Campo = 'platform' | 'externalCode' | 'status' | 'reportedTotal' | 'createdAt'

export function Marketplace() {
  const qc = useQueryClient()
  const [pestana, setPestana] = useState<'pedidos' | 'equivalencias'>('pedidos')

  const { data: estado } = useQuery({
    queryKey: ['marketplace', 'status'],
    queryFn: marketplaceApi.status,
    refetchInterval: 60_000,
  })

  const ningunaActiva = estado && !estado.rappiEnabled && !estado.didiEnabled

  return (
    <div style={pageStyle}>
      {ningunaActiva && <AvisoSinConfigurar />}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 14 }}>
        <KpiCard
          label="Sin responder"
          value={String(estado?.awaitingAnswer ?? 0)}
          sub="la plataforma los cancela sola si nadie contesta"
          trendPositive={false}
        />
        <KpiCard label="Rappi" value={estado?.rappiEnabled ? 'Conectado' : 'Apagado'} />
        <KpiCard label="DiDi Food" value={estado?.didiEnabled ? 'Conectado' : 'Apagado'} />
      </div>

      <div style={{ display: 'flex', gap: 8 }}>
        <Pestana activa={pestana === 'pedidos'} onClick={() => setPestana('pedidos')}>Pedidos</Pestana>
        <Pestana activa={pestana === 'equivalencias'} onClick={() => setPestana('equivalencias')}>
          Equivalencias de producto
        </Pestana>
      </div>

      {pestana === 'pedidos'
        ? <TablaPedidos onCambio={() => qc.invalidateQueries({ queryKey: ['marketplace'] })} />
        : <TablaEquivalencias />}
    </div>
  )
}

function Pestana({ activa, onClick, children }: {
  activa: boolean; onClick: () => void; children: React.ReactNode
}) {
  return (
    <button
      onClick={onClick}
      style={{
        padding: '7px 14px',
        borderRadius: 6,
        border: '1px solid ' + (activa ? 'var(--accent)' : 'var(--border)'),
        background: activa ? 'var(--accent)' : 'transparent',
        color: activa ? '#fff' : 'var(--text-2)',
        fontSize: 13,
        fontWeight: 600,
        cursor: 'pointer',
      }}
    >
      {children}
    </button>
  )
}

/**
 * Aviso cuando no hay ninguna plataforma encendida.
 *
 * <p>Una pantalla vacía sin explicación hace pensar que no hay pedidos, cuando
 * lo que pasa es que nadie puso las credenciales.
 */
function AvisoSinConfigurar() {
  return (
    <Card>
      <div style={{ padding: '16px 18px', display: 'flex', gap: 12, alignItems: 'flex-start' }}>
        <span style={{ color: 'var(--warn)', flexShrink: 0, marginTop: 1 }}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
            strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
            <circle cx="12" cy="12" r="9" /><path d="M12 8v5" /><path d="M12 16h.01" />
          </svg>
        </span>
        <div style={{ fontSize: 13, color: 'var(--text-2)', lineHeight: 1.65 }}>
          <strong style={{ color: 'var(--text)' }}>Ninguna plataforma está conectada todavía.</strong><br />
          Los pedidos de Rappi y DiDi entrarán aquí en cuanto se carguen las credenciales de aliado
          en el servidor. No se piden por esta pantalla a propósito: una credencial escrita en la
          base de datos queda en los respaldos y en los registros de cambios.
        </div>
      </div>
    </Card>
  )
}

// ─── Pedidos ──────────────────────────────────────────────────────────────────

function TablaPedidos({ onCambio }: { onCambio: () => void }) {
  const qc = useQueryClient()
  const [plataforma, setPlataforma] = useState<'' | MarketplacePlatform>('')
  const [estado, setEstado] = useState<'' | MarketplaceOrderStatus>('')
  const [error, setError] = useState<string | null>(null)
  const [rechazando, setRechazando] = useState<MarketplaceOrderDto | null>(null)
  const { sort, onSort } = useSort<Campo>('createdAt', 'desc')

  const { data: pedidos = [], isLoading, error: fallaConsulta } = useQuery({
    queryKey: ['marketplace', 'orders', plataforma, estado],
    queryFn: () => marketplaceApi.orders({
      platform: plataforma || undefined,
      status: estado || undefined,
    }),
    // Los pedidos llegan solos por detrás; sin esto habría que recargar a mano.
    refetchInterval: 30_000,
  })

  const refrescar = () => {
    qc.invalidateQueries({ queryKey: ['marketplace'] })
    onCambio()
  }

  const accion = useMutation({
    mutationFn: ({ id, que, motivo }: { id: string; que: 'accept' | 'ready' | 'retry' | 'reject'; motivo?: string }) =>
      que === 'accept' ? marketplaceApi.accept(id)
        : que === 'ready' ? marketplaceApi.ready(id)
          : que === 'retry' ? marketplaceApi.retry(id)
            : marketplaceApi.reject(id, motivo ?? ''),
    onSuccess: () => { setError(null); setRechazando(null); refrescar() },
    onError: (e) => setError(mensajeDeError(e, 'No se pudo completar la acción')),
  })

  const ordenados = useMemo(
    () => [...pedidos].sort((a, b) => compareBy(a[sort.field], b[sort.field], sort.dir)),
    [pedidos, sort],
  )

  return (
    <Card>
      <CardHeader
        title="Pedidos de plataformas"
        subtitle="Rappi y DiDi cancelan solos si nadie responde a tiempo"
      />

      <TableToolbar right={<CountPill>{pedidos.length} pedidos</CountPill>}>
        <Select
          value={plataforma}
          onChange={(v) => setPlataforma(v as '' | MarketplacePlatform)}
          options={[
            { value: '', label: 'Todas las plataformas' },
            { value: 'RAPPI', label: 'Rappi' },
            { value: 'DIDI', label: 'DiDi Food' },
          ]}
          style={{ minWidth: 190 }}
        />
        <Select
          value={estado}
          onChange={(v) => setEstado(v as '' | MarketplaceOrderStatus)}
          options={[
            { value: '', label: 'Todos los estados' },
            ...Object.entries(ORDER_STATUS_LABELS).map(([value, label]) => ({ value, label })),
          ]}
          style={{ minWidth: 190 }}
        />
      </TableToolbar>

      {error && <Banda tono="neg">{error}</Banda>}
      {/* Sin esto una consulta que falla se ve igual que «no hay pedidos»: una
          tabla vacía. Y aquí una tabla vacía significa que nadie está esperando. */}
      {fallaConsulta && (
        <Banda tono="neg">{mensajeDeError(fallaConsulta, 'No se pudieron cargar los pedidos')}</Banda>
      )}

      <table className="erp-table" style={tableStyle}>
        <thead>
          <tr>
            <SortableTh field="platform" label="Plataforma" sort={sort} onSort={onSort} />
            <SortableTh field="externalCode" label="Código" sort={sort} onSort={onSort} />
            <th style={thStyle}>Cliente</th>
            <th style={thStyle}>Pedido ERP</th>
            <SortableTh field="reportedTotal" label="Cobró la app" sort={sort} onSort={onSort} align="right" />
            <th style={{ ...thStyle, textAlign: 'right' }}>Diferencia</th>
            <SortableTh field="status" label="Estado" sort={sort} onSort={onSort} />
            <SortableTh field="createdAt" label="Entró" sort={sort} onSort={onSort} />
            <th style={{ ...thStyle, textAlign: 'right' }}>Acciones</th>
          </tr>
        </thead>
        <tbody>
          {ordenados.map((p) => (
            <tr key={p.id}>
              <td style={tdStyle}>{PLATFORM_LABELS[p.platform]}</td>
              <td style={tdStyle}>{p.externalCode ?? p.externalId}</td>
              <td style={tdStyle}>
                {p.customerName ?? '—'}
                {p.deliveryAddress && (
                  <div style={{ fontSize: 12, color: 'var(--muted)' }}>{p.deliveryAddress}</div>
                )}
              </td>
              <td style={tdStyle}>
                {p.salesOrderNumber ?? (
                  <span style={{ color: 'var(--neg)', fontSize: 12 }}>{p.failureReason ?? 'sin crear'}</span>
                )}
              </td>
              <td style={tdStyle} className="num">
                {p.reportedTotal != null ? formatCOP(p.reportedTotal) : '—'}
              </td>
              <td style={tdStyle} className="num">
                <Diferencia valor={p.totalGap} />
              </td>
              <td style={tdStyle}>
                <StatusChip status={STATUS_TO_CHIP[p.status]} label={ORDER_STATUS_LABELS[p.status]} />
              </td>
              <td style={tdStyle}>{fmtHora(p.createdAt)}</td>
              <td style={{ ...tdStyle, textAlign: 'right', whiteSpace: 'nowrap' }}>
                {p.status === 'RECEIVED' && (
                  <>
                    <PrimaryBtn onClick={() => accion.mutate({ id: p.id, que: 'accept' })}>Aceptar</PrimaryBtn>
                    <span style={{ display: 'inline-block', width: 6 }} />
                    <GhostBtn onClick={() => setRechazando(p)}>Rechazar</GhostBtn>
                  </>
                )}
                {p.status === 'FAILED' && (
                  <GhostBtn
                    onClick={() => accion.mutate({ id: p.id, que: 'retry' })}
                    title="Vuelve a intentarlo con el mismo cuerpo que llegó"
                  >
                    Reintentar
                  </GhostBtn>
                )}
                {p.status === 'ACCEPTED' && p.salesOrderStatus === 'PREPARING' && (
                  <GhostBtn onClick={() => accion.mutate({ id: p.id, que: 'ready' })}>Listo para recoger</GhostBtn>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {!isLoading && pedidos.length === 0 && (
        <EmptyState
          title="Todavía no ha entrado ningún pedido"
          hint="Los de Rappi se consultan solos cada minuto; los de DiDi llegan al webhook en cuanto el cliente paga."
        />
      )}

      {rechazando && (
        <ModalRechazo
          pedido={rechazando}
          onCerrar={() => setRechazando(null)}
          onConfirmar={(motivo) => accion.mutate({ id: rechazando.id, que: 'reject', motivo })}
          enviando={accion.isPending}
        />
      )}
    </Card>
  )
}

/**
 * Diferencia entre lo que cobró la plataforma y lo que suma el pedido del ERP.
 *
 * <p>Una diferencia pequeña es normal: la plataforma suma su domicilio y su
 * comisión. Una grande suele ser una equivalencia apuntando al producto
 * equivocado, y por eso se destaca en vez de esconderla.
 */
function Diferencia({ valor }: { valor: number | null }) {
  if (valor == null) return <span style={{ color: 'var(--faint)' }}>—</span>
  if (valor === 0) return <span style={{ color: 'var(--muted)' }}>igual</span>
  const grande = Math.abs(valor) > 20000
  return (
    <span style={{ color: grande ? 'var(--warn)' : 'var(--muted)', fontWeight: grande ? 600 : 400 }}>
      {valor > 0 ? '+' : ''}{formatCOP(valor)}
    </span>
  )
}

function ModalRechazo({ pedido, onCerrar, onConfirmar, enviando }: {
  pedido: MarketplaceOrderDto
  onCerrar: () => void
  onConfirmar: (motivo: string) => void
  enviando: boolean
}) {
  const [motivo, setMotivo] = useState('')
  return (
    <div
      style={{
        position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)',
        display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 60,
      }}
      onClick={onCerrar}
    >
      <div onClick={(e) => e.stopPropagation()} style={{ width: 420, maxWidth: '92vw' }}>
        <Card>
          <CardHeader
            title={`Rechazar el pedido ${pedido.externalCode ?? pedido.externalId}`}
            subtitle={`Se le avisa a ${PLATFORM_LABELS[pedido.platform]} y la venta queda cancelada`}
          />
          <div style={{ padding: '14px 18px', display: 'flex', flexDirection: 'column', gap: 10 }}>
            <label style={{ fontSize: 12, color: 'var(--text-2)', fontWeight: 600 }}>
              Por qué se rechaza
            </label>
            <textarea
              value={motivo}
              onChange={(e) => setMotivo(e.target.value)}
              rows={3}
              placeholder="Se acabó el pargo"
              style={{
                width: '100%', padding: '8px 10px', borderRadius: 6,
                border: '1px solid var(--border)', background: 'var(--bg)',
                color: 'var(--text)', fontSize: 13, resize: 'vertical', fontFamily: 'inherit',
              }}
            />
            <div style={{ fontSize: 12, color: 'var(--muted)' }}>
              El motivo queda en el pedido y es lo que se le responde a la plataforma.
            </div>
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 4 }}>
              <GhostBtn onClick={onCerrar}>Cancelar</GhostBtn>
              <PrimaryBtn
                onClick={() => onConfirmar(motivo.trim())}
                disabled={motivo.trim() === '' || enviando}
                loading={enviando}
              >
                Rechazar pedido
              </PrimaryBtn>
            </div>
          </div>
        </Card>
      </div>
    </div>
  )
}

// ─── Equivalencias ────────────────────────────────────────────────────────────

function TablaEquivalencias() {
  const qc = useQueryClient()
  const [plataforma, setPlataforma] = useState<MarketplacePlatform>('RAPPI')
  const [sku, setSku] = useState('')
  const [productId, setProductId] = useState('')
  const [error, setError] = useState<string | null>(null)

  const { data: equivalencias = [], error: fallaConsulta } = useQuery({
    queryKey: ['marketplace', 'mappings'],
    queryFn: marketplaceApi.mappings,
  })
  const { data: productos } = useQuery({
    queryKey: ['products', 'para-equivalencias'],
    queryFn: () => productApi.listAll(0, 500),
  })

  const opcionesProducto = useMemo(() => {
    const lista = productos?.content ?? []
    return lista.map((p: ProductDto) => ({
      value: p.id,
      label: p.name,
      hint: p.sku ?? undefined,
    }))
  }, [productos])

  const guardar = useMutation({
    mutationFn: () => marketplaceApi.saveMapping({ platform: plataforma, externalSku: sku.trim(), productId }),
    onSuccess: () => {
      setSku(''); setProductId(''); setError(null)
      qc.invalidateQueries({ queryKey: ['marketplace'] })
    },
    onError: (e) => setError(mensajeDeError(e, 'No se pudo guardar la equivalencia')),
  })

  const borrar = useMutation({
    mutationFn: (id: string) => marketplaceApi.deleteMapping(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['marketplace', 'mappings'] }),
  })

  return (
    <Card>
      <CardHeader
        title="Equivalencias de producto"
        subtitle="Qué producto del catálogo es cada código de la plataforma"
      />

      <div style={{ padding: '14px 18px', fontSize: 13, color: 'var(--text-2)', lineHeight: 1.65 }}>
        Sin esta tabla no entra ningún pedido. La plataforma manda su propio código y el ERP no
        tiene por qué usar el mismo; un pedido con un código sin equivalencia queda parado y
        visible, que es preferible a vender en silencio el producto equivocado.
      </div>

      <div style={{
        display: 'flex', gap: 8, alignItems: 'flex-end', flexWrap: 'wrap',
        padding: '0 18px 14px', borderBottom: '1px solid var(--border)',
      }}>
        <Campo label="Plataforma">
          <Select
            value={plataforma}
            onChange={(v) => setPlataforma(v as MarketplacePlatform)}
            options={[{ value: 'RAPPI', label: 'Rappi' }, { value: 'DIDI', label: 'DiDi Food' }]}
            style={{ minWidth: 150 }}
          />
        </Campo>
        <Campo label="Código en la plataforma">
          <input
            value={sku}
            onChange={(e) => setSku(e.target.value)}
            placeholder="RAPPI-PARGO-KG"
            style={{
              padding: '7px 10px', borderRadius: 6, border: '1px solid var(--border)',
              background: 'var(--bg)', color: 'var(--text)', fontSize: 13, minWidth: 210,
            }}
          />
        </Campo>
        <Campo label="Producto del catálogo">
          <Select
            value={productId}
            onChange={setProductId}
            options={opcionesProducto}
            placeholder="Elegir producto…"
            style={{ minWidth: 260 }}
          />
        </Campo>
        <PrimaryBtn
          onClick={() => guardar.mutate()}
          disabled={sku.trim() === '' || productId === '' || guardar.isPending}
          loading={guardar.isPending}
        >
          Guardar
        </PrimaryBtn>
      </div>

      {error && <Banda tono="neg">{error}</Banda>}
      {fallaConsulta && (
        <Banda tono="neg">
          {mensajeDeError(fallaConsulta, 'No se pudieron cargar las equivalencias')}
        </Banda>
      )}

      <table className="erp-table" style={tableStyle}>
        <thead>
          <tr>
            <th style={thStyle}>Plataforma</th>
            <th style={thStyle}>Código en la plataforma</th>
            <th style={thStyle}>Producto del catálogo</th>
            <th style={thStyle}>SKU interno</th>
            <th style={{ ...thStyle, textAlign: 'right' }}></th>
          </tr>
        </thead>
        <tbody>
          {equivalencias.map((m) => (
            <tr key={m.id}>
              <td style={tdStyle}>{PLATFORM_LABELS[m.platform]}</td>
              <td style={tdStyle}>{m.externalSku}</td>
              <td style={tdStyle}>{m.productName}</td>
              <td style={tdStyle}>{m.productSku ?? '—'}</td>
              <td style={{ ...tdStyle, textAlign: 'right' }}>
                <GhostBtn onClick={() => borrar.mutate(m.id)}>Quitar</GhostBtn>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {equivalencias.length === 0 && (
        <EmptyState
          title="Sin equivalencias"
          hint="Crea una por cada producto que vendas en Rappi o en DiDi."
        />
      )}
    </Card>
  )
}

function Campo({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
      <label style={{ fontSize: 12, color: 'var(--text-2)', fontWeight: 600 }}>{label}</label>
      {children}
    </div>
  )
}

function Banda({ tono, children }: { tono: 'neg' | 'warn'; children: React.ReactNode }) {
  return (
    <div style={{
      margin: '0 18px 12px',
      padding: '9px 12px',
      borderRadius: 6,
      background: tono === 'neg' ? 'var(--neg-bg)' : 'var(--warn-bg)',
      color: tono === 'neg' ? 'var(--neg)' : 'var(--warn)',
      fontSize: 13,
    }}>
      {children}
    </div>
  )
}
