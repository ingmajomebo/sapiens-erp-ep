import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Card, CardHeader, KpiCard, StatusChip } from '../../shared/helpers'
import { Screen, Row, EmptyState, Loading } from '../kit'
import { salesInvoiceApi } from '../../features/sales/api/salesApi'
import { cashSessionApi } from '../../features/cash/cashSessionApi'
import { receivablesApi } from '../../features/receivables/api/receivablesApi'
import { formatCOP } from '../../shared/currency'
import { esDelDia } from '../../shared/fechas'

/* ============================================================================
   Resumen del día.

   Es la primera pantalla porque responde lo que se mira desde un teléfono:
   cuánto se vendió, si la caja está abierta y cuánto deben. No escribe nada.

   POR QUÉ NO SE USA EL FILTRO DE FECHA DEL SERVIDOR
   `/sales-invoices/search` acepta `from` y `to`, pero los interpreta con la
   zona del servidor, que corre en UTC. Pedir «hoy» traería desde las 7 de la
   noche de ayer hasta las 7 de la noche de hoy, hora de Colombia: las ventas
   del final de la jornada caerían en el día siguiente. Se traen las últimas
   facturas y se agrupan por fecha local del teléfono.
   ========================================================================== */

/** Facturas recientes que se traen para recortar el día en el cliente. */
const VENTANA_FACTURAS = 150

export function Today() {
  const { data: facturas, isLoading: cargandoVentas } = useQuery({
    queryKey: ['sales-invoices-search', 'movil-resumen'],
    queryFn: () => salesInvoiceApi.search({
      size: VENTANA_FACTURAS, sortField: 'createdAt', sortDir: 'desc',
    }),
  })

  const { data: caja, isLoading: cargandoCaja } = useQuery({
    queryKey: ['cash-kpis'],
    queryFn: cashSessionApi.getCurrent,
  })

  const { data: cartera, isLoading: cargandoCartera } = useQuery({
    queryKey: ['receivables', 'aging'],
    queryFn: receivablesApi.aging,
  })

  const hoy = useMemo(() => {
    const todas = facturas?.content ?? []
    // Un borrador todavía no es una venta y una anulada dejó de serlo.
    const delDia = todas.filter(f =>
      f.status !== 'DRAFT' && f.status !== 'CANCELLED' &&
      esDelDia(f.issuedAt ?? f.createdAt))
    return {
      monto: delDia.reduce((s, f) => s + f.total, 0),
      cantidad: delDia.length,
      porCobrar: delDia.reduce((s, f) => s + f.balance, 0),
    }
  }, [facturas])

  /** Los cuatro clientes que más deben, el vencido primero. */
  const deudores = useMemo(() => {
    const filas = [...(cartera?.rows ?? [])]
    filas.sort((a, b) => {
      const vencidoA = a.d1To30 + a.d31To60 + a.d60Plus
      const vencidoB = b.d1To30 + b.d31To60 + b.d60Plus
      return vencidoB - vencidoA || b.total - a.total
    })
    return filas.slice(0, 4)
  }, [cartera])

  return (
    <Screen>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
        <KpiCard
          compact
          label="Facturado hoy"
          value={cargandoVentas ? '—' : formatCOP(hoy.monto)}
          sub={cargandoVentas ? undefined : `${hoy.cantidad} ${hoy.cantidad === 1 ? 'factura' : 'facturas'}`}
        />
        <KpiCard
          compact
          label="Caja"
          value={cargandoCaja ? '—' : caja ? formatCOP(caja.expectedBalance) : 'Cerrada'}
          sub={caja ? `Base ${formatCOP(caja.openingAmount)}` : 'Sin sesión abierta'}
          color={caja ? undefined : 'var(--muted)'}
        />
      </div>

      <Card>
        <CardHeader
          title="Cartera"
          action={cartera && cartera.totalOverdue > 0
            ? <StatusChip status="overdue" label={`${formatCOP(cartera.totalOverdue)} vencido`} />
            : undefined}
        />
        {cargandoCartera ? <Loading rows={2} /> : (
          <>
            <Row
              divider={false}
              title="Por cobrar"
              sub={`${cartera?.openCount ?? 0} ${cartera?.openCount === 1 ? 'factura abierta' : 'facturas abiertas'}`}
              value={formatCOP(cartera?.totalPending ?? 0)}
            />
            <Row
              title="Pendiente de lo de hoy"
              sub="Facturado hoy y aún sin pagar"
              value={formatCOP(hoy.porCobrar)}
            />
          </>
        )}
      </Card>

      <Card>
        <CardHeader title="Quién debe más" />
        {cargandoCartera ? <Loading rows={3} /> : deudores.length === 0 ? (
          <EmptyState text="Nadie tiene saldo pendiente." />
        ) : (
          deudores.map((fila, i) => {
            const vencido = fila.d1To30 + fila.d31To60 + fila.d60Plus
            return (
              <Row
                key={fila.customerId}
                divider={i > 0}
                title={fila.customerName}
                sub={vencido > 0 ? `${formatCOP(vencido)} vencido` : 'Al día'}
                value={formatCOP(fila.total)}
              />
            )
          })
        )}
      </Card>

      {caja && (
        <Card>
          <CardHeader
            title={`Caja ${caja.sessionNumber}`}
            action={<StatusChip status={caja.status === 'OPEN' ? 'ok' : 'muted'} label={caja.status === 'OPEN' ? 'Abierta' : 'Cerrada'} />}
          />
          <Row divider={false} title="Efectivo" value={formatCOP(caja.pmCash)} />
          <Row title="Tarjeta" value={formatCOP(caja.pmCard)} />
          <Row title="Transferencia" value={formatCOP(caja.pmTransfer)} />
          <Row
            title="Gastos de la sesión"
            value={formatCOP(caja.totalExpenses)}
            valueSub={`${caja.movementCount} ${caja.movementCount === 1 ? 'movimiento' : 'movimientos'}`}
          />
        </Card>
      )}
    </Screen>
  )
}
