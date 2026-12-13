import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Card, CardHeader, KpiCard, StatusChip, PrimaryBtn, Select } from '../../shared/helpers'
import { Screen, Row, Sheet, Field, EmptyState, Loading, inputStyle, textareaStyle, SectionTitle } from '../kit'
import { cashSessionApi } from '../../features/cash/cashSessionApi'
import {
  expensesApi,
  EXPENSE_CATEGORY_LABELS,
  type ExpenseCategory,
} from '../../features/finance/api/expensesApi'
import { cashBanksApi } from '../../features/finance/api/cashBanksApi'
import { formatCOP } from '../../shared/currency'
import { mensajeDeError } from '../../api/mensajeDeError'
import { toast } from '../../shared/toast'
import { fechaLocalISO, horaCorta } from '../../shared/fechas'

/* ============================================================================
   Caja del día y registro de gastos.

   Registrar un gasto desde la calle es la única escritura que el escritorio
   hace mejor en pantalla grande y que aquí hace falta de todas formas: el
   recibo de la gasolina o del hielo se pierde si hay que esperar a volver.

   LO QUE NO HACE, A PROPÓSITO
   No abre ni cierra la caja. El cierre exige contar billete por billete
   (BillCounter) y cuadrar contra el esperado; hacerlo con el teléfono en una
   mano invita a cuadrar mal, y un cierre mal hecho no se corrige, se arrastra.
   ========================================================================== */

export function Money() {
  const [gastoAbierto, setGastoAbierto] = useState(false)

  const { data: caja, isLoading: cargandoCaja } = useQuery({
    queryKey: ['cash-kpis'],
    queryFn: cashSessionApi.getCurrent,
  })

  const { data: movimientos, isLoading: cargandoMovs } = useQuery({
    queryKey: ['cash-movements', caja?.sessionId],
    queryFn: () => cashSessionApi.getMovements(caja!.sessionId, 0, 50),
    enabled: !!caja?.sessionId,
  })

  const { data: gastos = [], isLoading: cargandoGastos } = useQuery({
    queryKey: ['expenses'],
    queryFn: expensesApi.listAll,
  })

  const gastosHoy = useMemo(() => {
    const hoy = fechaLocalISO()
    // expenseDate ya viene como yyyy-mm-dd (fecha sin hora): se compara directo.
    return gastos.filter(g => g.expenseDate === hoy)
  }, [gastos])

  const totalGastosHoy = gastosHoy.reduce((s, g) => s + g.amount, 0)

  return (
    <Screen>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
        <KpiCard
          compact
          label="En caja (esperado)"
          value={cargandoCaja ? '—' : caja ? formatCOP(caja.expectedBalance) : 'Cerrada'}
          sub={caja ? `Base ${formatCOP(caja.openingAmount)}` : 'Sin sesión abierta'}
          color={caja ? undefined : 'var(--muted)'}
        />
        <KpiCard
          compact
          label="Gastos de hoy"
          value={cargandoGastos ? '—' : formatCOP(totalGastosHoy)}
          sub={`${gastosHoy.length} ${gastosHoy.length === 1 ? 'registro' : 'registros'}`}
          color={totalGastosHoy > 0 ? 'var(--neg)' : undefined}
        />
      </div>

      <PrimaryBtn
        onClick={() => setGastoAbierto(true)}
        style={{ width: '100%', height: 50, fontSize: 15 }}
      >
        Registrar un gasto
      </PrimaryBtn>

      {caja ? (
        <Card>
          <CardHeader
            title={`Caja ${caja.sessionNumber}`}
            action={<StatusChip status={caja.status === 'OPEN' ? 'ok' : 'muted'} label={caja.status === 'OPEN' ? 'Abierta' : 'Cerrada'} />}
          />
          <Row divider={false} title="Ventas de la sesión" value={formatCOP(caja.totalSales)} />
          <Row title="Pagos a proveedores" value={formatCOP(caja.totalApPayments)} />
          <Row title="Gastos de la sesión" value={formatCOP(caja.totalExpenses)} />
          <Row
            title="Abierta por"
            sub={caja.openedByName ?? '—'}
            value={horaCorta(caja.openedAt)}
          />
        </Card>
      ) : (
        <Card>
          <EmptyState text="No hay caja abierta. Se abre desde el computador, contando la base." />
        </Card>
      )}

      {caja && (
        <>
          <SectionTitle>Movimientos de la sesión</SectionTitle>
          <Card>
            {cargandoMovs ? <Loading rows={4} /> : (movimientos?.content ?? []).length === 0 ? (
              <EmptyState text="Sin movimientos todavía." />
            ) : (
              (movimientos?.content ?? []).map((m, i) => (
                <Row
                  key={m.id}
                  divider={i > 0}
                  title={m.description || m.movementType}
                  sub={`${horaCorta(m.createdAt)} · ${m.paymentMethod === 'CASH' ? 'Efectivo' : m.paymentMethod === 'CARD' ? 'Tarjeta' : 'Transferencia'}`}
                  value={
                    <span style={{ color: m.direction === 'IN' ? 'var(--pos)' : 'var(--neg)' }}>
                      {m.direction === 'IN' ? '+' : '−'}{formatCOP(m.amount)}
                    </span>
                  }
                />
              ))
            )}
          </Card>
        </>
      )}

      <SectionTitle>Gastos de hoy</SectionTitle>
      <Card>
        {cargandoGastos ? <Loading rows={3} /> : gastosHoy.length === 0 ? (
          <EmptyState text="No se ha registrado ningún gasto hoy." />
        ) : (
          gastosHoy.map((g, i) => (
            <Row
              key={g.id}
              divider={i > 0}
              title={g.description}
              sub={`${EXPENSE_CATEGORY_LABELS[g.category]} · ${g.financialAccountName}`}
              value={formatCOP(g.amount)}
            />
          ))
        )}
      </Card>

      {gastoAbierto && <GastoSheet onClose={() => setGastoAbierto(false)} />}
    </Screen>
  )
}

/** Hoja de registro de gasto. */
function GastoSheet({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient()
  const [categoria, setCategoria] = useState<ExpenseCategory>('SUPPLIES')
  const [montoTexto, setMontoTexto] = useState('')
  const [descripcion, setDescripcion] = useState('')
  const [cuentaId, setCuentaId] = useState('')
  const [fecha, setFecha] = useState(fechaLocalISO())

  const { data: cuentas = [] } = useQuery({
    queryKey: ['financial-accounts'],
    queryFn: cashBanksApi.listAll,
  })

  const activas = useMemo(
    () => cuentas.filter(c => c.status === 'ACTIVE').map(c => ({ value: c.id, label: c.name })),
    [cuentas])

  const cuentaElegida = cuentaId || (activas.length === 1 ? activas[0].value : '')
  const monto = parseFloat(montoTexto.replace(',', '.')) || 0
  const valido = monto > 0 && descripcion.trim() !== '' && cuentaElegida !== ''

  const categorias = useMemo(
    () => (Object.keys(EXPENSE_CATEGORY_LABELS) as ExpenseCategory[])
      .map(c => ({ value: c, label: EXPENSE_CATEGORY_LABELS[c] })),
    [])

  const registrar = useMutation({
    mutationFn: () => expensesApi.create({
      category: categoria,
      amount: monto,
      expenseDate: fecha,
      description: descripcion.trim(),
      financialAccountId: cuentaElegida,
    }),
    onSuccess: (gasto) => {
      void qc.invalidateQueries({ queryKey: ['expenses'] })
      void qc.invalidateQueries({ queryKey: ['financial-accounts'] })
      void qc.invalidateQueries({ queryKey: ['cash-kpis'] })
      void qc.invalidateQueries({ queryKey: ['cash-movements'] })
      toast(`Gasto de ${formatCOP(gasto.amount)} registrado`)
      onClose()
    },
    onError: (e: unknown) => toast(mensajeDeError(e, 'No se pudo registrar el gasto'), 'error'),
  })

  return (
    <Sheet
      title="Registrar gasto"
      onClose={onClose}
      footer={
        <PrimaryBtn
          onClick={() => registrar.mutate()}
          disabled={!valido || registrar.isPending}
          loading={registrar.isPending}
          style={{ width: '100%', height: 50, fontSize: 15 }}
        >
          {monto > 0 ? `Registrar ${formatCOP(monto)}` : 'Registrar gasto'}
        </PrimaryBtn>
      }
    >
      <Field label="Monto">
        <input
          style={inputStyle}
          type="number"
          inputMode="decimal"
          min={0}
          autoFocus
          value={montoTexto}
          onChange={e => setMontoTexto(e.target.value)}
          placeholder="0"
        />
      </Field>

      <Field label="Categoría">
        <Select style={{ width: '100%' }} value={categoria} onChange={v => setCategoria(v as ExpenseCategory)} options={categorias} />
      </Field>

      <Field label="En qué se gastó" note="Queda en el libro de gastos: conviene que se entienda en un mes.">
        <textarea
          style={textareaStyle}
          value={descripcion}
          onChange={e => setDescripcion(e.target.value)}
          placeholder="Hielo para la cava de la camioneta"
        />
      </Field>

      <Field
        label="Cuenta que paga"
        note={activas.length === 0 ? 'No hay cuentas activas: créalas en Caja y bancos.' : undefined}
      >
        <Select style={{ width: '100%' }} value={cuentaElegida} onChange={setCuentaId} options={activas} placeholder="Elegir cuenta" />
      </Field>

      <Field label="Fecha">
        <input
          style={inputStyle}
          type="date"
          max={fechaLocalISO()}
          value={fecha}
          onChange={e => setFecha(e.target.value)}
        />
        {fecha !== fechaLocalISO() && (
          <div style={{ fontSize: 12, color: 'var(--warn)', marginTop: 6, fontWeight: 600 }}>
            No es la fecha de hoy.
          </div>
        )}
      </Field>

    </Sheet>
  )
}
