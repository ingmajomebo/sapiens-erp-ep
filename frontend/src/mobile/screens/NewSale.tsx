import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { PrimaryBtn, Select } from '../../shared/helpers'
import { Sheet, Field, Segmented, inputStyle, textareaStyle } from '../kit'
import { LineasDeProductos, type Linea } from '../LineasDeProductos'
import { productApi } from '../../features/catalog/api/productApi'
import { customerApi, salesOrderApi, type DeliveryMethod } from '../../features/sales/api/salesApi'
import { formatCOP } from '../../shared/currency'
import { invalidarVentas } from '../../api/invalidarVentas'
import { mensajeDeError } from '../../api/mensajeDeError'
import { toast } from '../../shared/toast'

/* ============================================================================
   Registrar una venta desde el teléfono.

   HASTA DÓNDE LLEGA
   Crea el PEDIDO y nada más. El pedido no mueve inventario ni abre cartera:
   eso ocurre al emitir la factura, que se sigue haciendo en el escritorio.
   Es deliberado. Emitir descuenta stock y, a crédito, le abre una deuda al
   cliente; son dos cosas que no conviene disparar desde la calle sin ver el
   detalle completo. Aquí se deja el pedido anotado y se factura después.

   El precio lo pone el producto: el backend lo toma del catálogo y el DTO de
   creación solo acepta producto y cantidad. Por eso el precio no se teclea.
   ========================================================================== */

export function NewSale({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient()

  const [clienteId, setClienteId] = useState('')
  const [nombreMostrador, setNombreMostrador] = useState('')
  const [telefono, setTelefono] = useState('')
  const [entrega, setEntrega] = useState<DeliveryMethod>('PICKUP')
  const [direccion, setDireccion] = useState('')
  const [notas, setNotas] = useState('')
  const [lineas, setLineas] = useState<Linea[]>([])

  const { data: productos } = useQuery({
    queryKey: ['products'],
    queryFn: () => productApi.listAll(0, 500),
  })

  const { data: clientes } = useQuery({
    queryKey: ['customers'],
    queryFn: () => customerApi.listAll(),
  })

  const opcionesCliente = useMemo(() => [
    { value: '', label: 'Mostrador (sin registrar)' },
    ...(clientes ?? [])
      .filter(c => !c.anonymous)
      .map(c => ({ value: c.id, label: c.name, hint: c.phone ?? undefined })),
  ], [clientes])

  const total = lineas.reduce((s, l) => s + l.cantidad * l.precio, 0)

  const valido =
    lineas.length > 0 &&
    lineas.every(l => l.cantidad > 0) &&
    (entrega === 'PICKUP' || direccion.trim() !== '')

  const crear = useMutation({
    mutationFn: () => salesOrderApi.create({
      customerId: clienteId !== '' ? clienteId : null,
      contactName: clienteId === '' && nombreMostrador.trim() !== '' ? nombreMostrador.trim() : undefined,
      contactPhone: clienteId === '' && telefono.trim() !== '' ? telefono.trim() : undefined,
      deliveryMethod: entrega,
      deliveryAddress: entrega === 'DELIVERY' ? direccion.trim() : undefined,
      notes: notas.trim() !== '' ? notas.trim() : undefined,
      lines: lineas.map(l => ({ productId: l.productId, quantity: l.cantidad })),
    }),
    onSuccess: pedido => {
      invalidarVentas(qc)
      toast(`Pedido ${pedido.orderNumber} creado · factúralo en el escritorio`, 'success')
      onClose()
    },
    onError: (e: unknown) => toast(mensajeDeError(e, 'No se pudo crear el pedido'), 'error'),
  })

  return (
    <Sheet
      title="Nueva venta"
      onClose={onClose}
      footer={
        <PrimaryBtn
          onClick={() => crear.mutate()}
          disabled={!valido || crear.isPending}
          loading={crear.isPending}
          style={{ width: '100%', height: 50, fontSize: 15 }}
        >
          {total > 0 ? `Crear pedido · ${formatCOP(total)}` : 'Crear pedido'}
        </PrimaryBtn>
      }
    >
      <Field label="Cliente">
        <Select
          style={{ width: '100%' }}
          value={clienteId}
          onChange={setClienteId}
          options={opcionesCliente}
        />
      </Field>

      <LineasDeProductos
        lineas={lineas}
        onChange={setLineas}
        // Sin precio de venta el backend rechazaría la línea: no se ofrece.
        productos={(productos?.content ?? []).filter(p => (p.salePrice ?? 0) > 0)}
        precioDe={p => p.salePrice ?? 0}
        mostrarExistencia
      />

      <Field label="Entrega">
        <Segmented
          value={entrega}
          onChange={setEntrega}
          options={[
            { value: 'PICKUP', label: 'Recoge en tienda' },
            { value: 'DELIVERY', label: 'Domicilio' },
          ]}
        />
      </Field>

      {entrega === 'DELIVERY' && (
        <Field label="Dirección de entrega">
          <textarea
            style={textareaStyle}
            value={direccion}
            onChange={e => setDireccion(e.target.value)}
            placeholder="Calle, número, barrio, indicaciones"
          />
        </Field>
      )}

      {clienteId === '' && (
        <>
          <Field label="Nombre de quien compra" note="Opcional. Sin nombre queda como venta de mostrador.">
            <input
              style={inputStyle}
              value={nombreMostrador}
              onChange={e => setNombreMostrador(e.target.value)}
              placeholder="—"
            />
          </Field>
          <Field label="Teléfono" note="Opcional.">
            <input
              style={inputStyle}
              type="tel"
              inputMode="tel"
              value={telefono}
              onChange={e => setTelefono(e.target.value)}
              placeholder="—"
            />
          </Field>
        </>
      )}

      <Field label="Notas" note="Opcional: cortes, limpieza, hora de entrega.">
        <textarea
          style={textareaStyle}
          value={notas}
          onChange={e => setNotas(e.target.value)}
          placeholder="—"
        />
      </Field>
    </Sheet>
  )
}
