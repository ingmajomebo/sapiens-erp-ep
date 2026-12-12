import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Card, CardHeader, StatusChip, PrimaryBtn, Select } from '../../shared/helpers'
import { Screen, Row, Sheet, Field, EmptyState, Loading, inputStyle } from '../kit'
import {
  receivablesApi,
  type ReceivableDto,
  type ReceiptPaymentMethod,
} from '../../features/receivables/api/receivablesApi'
import { cashBanksApi } from '../../features/finance/api/cashBanksApi'
import { formatCOP } from '../../shared/currency'
import { invalidarVentas } from '../../api/invalidarVentas'
import { toast } from '../../shared/toast'

/* ============================================================================
   Cobros: quién debe y registrar un abono.

   Esta pantalla SÍ escribe en el sistema, así que el formulario pide cuenta y
   medio de pago igual que el de escritorio — un recibo sin cuenta descuadra
   la conciliación.

   LO QUE NO HACE, A PROPÓSITO
   El modal de escritorio reparte un pago entre varias facturas con una
   distribución FIFO editable. Aquí se abona a UNA factura: repartir importes
   entre cinco filas con el dedo es la clase de operación en la que uno se
   equivoca, y el error queda escrito en la cartera del cliente.
   ========================================================================== */

const MEDIOS: { value: ReceiptPaymentMethod; label: string }[] = [
  { value: 'CASH', label: 'Efectivo' },
  { value: 'TRANSFER', label: 'Transferencia' },
  { value: 'CARD', label: 'Tarjeta' },
  { value: 'OTHER', label: 'Otro' },
]

export function Collect() {
  const [abierta, setAbierta] = useState<ReceivableDto | null>(null)

  const { data, isLoading } = useQuery({
    queryKey: ['accounts-receivable', 'movil-abiertas'],
    queryFn: () => receivablesApi.list({ size: 100, openOnly: true }),
  })

  const { data: cartera } = useQuery({
    queryKey: ['receivables', 'aging'],
    queryFn: receivablesApi.aging,
  })

  // Lo más vencido arriba: es el orden en que uno llama por teléfono.
  const filas = useMemo(() => {
    const abiertas = data?.content ?? []
    return [...abiertas].sort((a, b) => b.daysOverdue - a.daysOverdue || b.pending - a.pending)
  }, [data])

  return (
    <Screen>
      <Card>
        <CardHeader
          title="Por cobrar"
          action={cartera
            ? <span style={{ fontSize: 14, fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
                {formatCOP(cartera.totalPending)}
              </span>
            : undefined}
        />
        {cartera && cartera.totalOverdue > 0 && (
          <Row
            divider={false}
            title="Vencido"
            sub="Pasó la fecha de pago"
            value={formatCOP(cartera.totalOverdue)}
            right={<StatusChip status="overdue" label="Atrasado" />}
          />
        )}
      </Card>

      <Card>
        <CardHeader title={`Facturas abiertas${filas.length ? ` · ${filas.length}` : ''}`} />
        {isLoading ? <Loading rows={5} /> : filas.length === 0 ? (
          <EmptyState text="No hay nada pendiente de cobro." />
        ) : (
          filas.map((r, i) => (
            <Row
              key={r.id}
              divider={i > 0}
              onClick={() => setAbierta(r)}
              title={r.customerName}
              sub={
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
                  {r.daysOverdue > 0
                    ? <StatusChip status="overdue" label={`${r.daysOverdue} ${r.daysOverdue === 1 ? 'día' : 'días'}`} />
                    : <StatusChip status="pending" label="Al día" />}
                  <span>{r.invoiceNumber}</span>
                </span>
              }
              value={formatCOP(r.pending)}
              valueSub={r.paid > 0 ? `de ${formatCOP(r.total)}` : undefined}
            />
          ))
        )}
      </Card>

      {abierta && <AbonoSheet receivable={abierta} onClose={() => setAbierta(null)} />}
    </Screen>
  )
}

/** Hoja de abono para una sola factura. */
function AbonoSheet({ receivable, onClose }: { receivable: ReceivableDto; onClose: () => void }) {
  const qc = useQueryClient()
  const [completo, setCompleto] = useState(true)
  const [montoTexto, setMontoTexto] = useState('')
  const [medio, setMedio] = useState<ReceiptPaymentMethod>('CASH')
  const [cuentaId, setCuentaId] = useState('')
  const [referencia, setReferencia] = useState('')

  const { data: cuentas = [] } = useQuery({
    queryKey: ['financial-accounts'],
    queryFn: cashBanksApi.listAll,
  })

  const activas = useMemo(
    () => cuentas.filter(c => c.status === 'ACTIVE').map(c => ({ value: c.id, label: c.name })),
    [cuentas])

  // Una sola cuenta activa no es una decisión: se elige sola.
  const cuentaElegida = cuentaId || (activas.length === 1 ? activas[0].value : '')

  const monto = completo ? receivable.pending : parseFloat(montoTexto.replace(',', '.')) || 0
  const excede = monto > receivable.pending + 0.009
  const valido = monto > 0 && !excede && cuentaElegida !== ''

  const registrar = useMutation({
    mutationFn: () => receivablesApi.createReceipt({
      customerId: receivable.customerId,
      amount: monto,
      paymentMethod: medio,
      financialAccountId: cuentaElegida,
      reference: referencia.trim() || undefined,
      applications: [{ accountsReceivableId: receivable.id, amount: monto }],
    }),
    onSuccess: (recibo) => {
      invalidarVentas(qc)
      void qc.invalidateQueries({ queryKey: ['receivables', 'aging'] })
      void qc.invalidateQueries({ queryKey: ['cash-kpis'] })
      void qc.invalidateQueries({ queryKey: ['financial-accounts'] })
      toast(`Recibo ${recibo.number} · ${formatCOP(recibo.amount)} de ${receivable.customerName}`)
      onClose()
    },
    onError: (e: unknown) => {
      const mensaje = e instanceof Error ? e.message : 'No se pudo registrar el abono'
      toast(mensaje, 'error')
    },
  })

  return (
    <Sheet
      title={receivable.customerName}
      onClose={onClose}
      footer={
        <PrimaryBtn
          onClick={() => registrar.mutate()}
          disabled={!valido || registrar.isPending}
          loading={registrar.isPending}
          style={{ width: '100%', height: 50, fontSize: 15 }}
        >
          {monto > 0 ? `Registrar ${formatCOP(monto)}` : 'Registrar abono'}
        </PrimaryBtn>
      }
    >
      <Card>
        <Row divider={false} title="Factura" value={receivable.invoiceNumber} />
        <Row title="Total" value={formatCOP(receivable.total)} />
        {receivable.paid > 0 && <Row title="Ya abonado" value={formatCOP(receivable.paid)} />}
        <Row
          title="Pendiente"
          value={formatCOP(receivable.pending)}
          right={receivable.daysOverdue > 0
            ? <StatusChip status="overdue" label={`${receivable.daysOverdue} d`} />
            : undefined}
        />
      </Card>

      <Field label="Cuánto abona">
        {/* Segmentado, igual que el modal de escritorio pero con alto táctil. */}
        <div style={{
          display: 'flex', border: '1.5px solid var(--border)', borderRadius: 11,
          overflow: 'hidden', marginBottom: completo ? 0 : 10,
        }}>
          {([[true, 'Todo lo pendiente'], [false, 'Otro monto']] as const).map(([valor, etiqueta]) => (
            <button
              key={etiqueta}
              type="button"
              onClick={() => setCompleto(valor)}
              style={{
                flex: 1, height: 46, fontSize: 14, cursor: 'pointer',
                fontWeight: completo === valor ? 700 : 500,
                fontFamily: 'inherit', border: 'none',
                background: completo === valor ? 'var(--accent-weak)' : 'transparent',
                color: completo === valor ? 'var(--accent-text)' : 'var(--muted)',
              }}
            >
              {etiqueta}
            </button>
          ))}
        </div>
        {!completo && (
          <input
            style={{ ...inputStyle, borderColor: excede ? 'var(--neg)' : 'var(--border)' }}
            type="number"
            inputMode="decimal"
            min={0}
            max={receivable.pending}
            autoFocus
            value={montoTexto}
            onChange={e => setMontoTexto(e.target.value)}
            placeholder={String(Math.round(receivable.pending))}
          />
        )}
        {excede && (
          <div style={{ fontSize: 12, color: 'var(--neg)', marginTop: 6, fontWeight: 600 }}>
            Supera lo pendiente ({formatCOP(receivable.pending)}).
          </div>
        )}
      </Field>

      <Field label="Medio de pago">
        <Select style={{ width: '100%' }} value={medio} onChange={v => setMedio(v as ReceiptPaymentMethod)} options={MEDIOS} />
      </Field>

      <Field
        label="Cuenta que recibe"
        note={activas.length === 0 ? 'No hay cuentas activas: créalas en Caja y bancos.' : undefined}
      >
        <Select style={{ width: '100%' }}
          value={cuentaElegida}
          onChange={setCuentaId}
          options={activas}
          placeholder="Elegir cuenta"
        />
      </Field>

      <Field label="Referencia" note="Opcional: número de transferencia o consignación.">
        <input
          style={inputStyle}
          value={referencia}
          onChange={e => setReferencia(e.target.value)}
          placeholder="—"
        />
      </Field>
    </Sheet>
  )
}
