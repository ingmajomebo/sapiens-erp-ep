import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { PrimaryBtn, Select } from '../../shared/helpers'
import { Sheet, Field, inputStyle, textareaStyle } from '../kit'
import { LineasDeProductos, type Linea } from '../LineasDeProductos'
import { productApi } from '../../features/catalog/api/productApi'
import { supplierApi } from '../../features/procurement/api/supplierApi'
import { warehouseApi } from '../../features/inventory/api/warehouseApi'
import { purchaseOrderApi } from '../../features/procurement/api/purchaseOrderApi'
import { formatCOP } from '../../shared/currency'
import { fechaLocalISO } from '../../shared/fechas'
import { mensajeDeError } from '../../api/mensajeDeError'
import { toast } from '../../shared/toast'

/* ============================================================================
   Orden de pedido a un proveedor, desde el teléfono.

   HASTA DÓNDE LLEGA
   La deja en BORRADOR. Confirmar es el paso que la vuelve un compromiso con
   el proveedor, y se sigue haciendo en el escritorio: así la orden se revisa
   una vez más antes de enviarla. Recibir mercancía tampoco está aquí, porque
   es lo que mueve el inventario.

   POR QUÉ EL COSTO SE TECLEA
   El pescado cambia de precio cada semana. La línea entra con el último costo
   conocido del producto, pero se puede corregir: es el dato que se acaba de
   acordar por teléfono con el proveedor.

   IVA Y DESCUENTO
   El formulario de escritorio los pide por línea. Aquí van en cero: en una
   orden escrita de pie no son el dato que se recuerda, y se ajustan al
   confirmar. El total que se muestra es, por tanto, sin impuestos.
   ========================================================================== */

export function NewPurchase({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient()

  const [proveedorId, setProveedorId] = useState('')
  const [almacenElegido, setAlmacenId] = useState('')
  const [entrega, setEntrega] = useState('')
  const [condiciones, setCondiciones] = useState('')
  const [notas, setNotas] = useState('')
  const [lineas, setLineas] = useState<Linea[]>([])

  const { data: productos } = useQuery({
    queryKey: ['products'],
    queryFn: () => productApi.listAll(0, 500),
  })

  const { data: proveedores } = useQuery({
    queryKey: ['suppliers'],
    queryFn: () => supplierApi.listAll(),
  })

  const { data: almacenes } = useQuery({
    queryKey: ['warehouses'],
    queryFn: () => warehouseApi.listAll(),
  })

  const opcionesProveedor = useMemo(() => (proveedores ?? [])
    .filter(s => s.active)
    .map(s => ({ value: s.id, label: s.name, hint: s.phone ?? undefined })), [proveedores])

  const opcionesAlmacen = useMemo(() => (almacenes ?? [])
    .filter(w => w.active)
    .map(w => ({ value: w.id, label: w.name, hint: w.isDefault ? 'Principal' : undefined })), [almacenes])

  // El almacén casi siempre es el principal, así que el valor efectivo se
  // deriva en vez de escribirse en un efecto: así no hay un render extra ni
  // un instante en que el campo aparece vacío.
  const almacenId = almacenElegido !== ''
    ? almacenElegido
    : (almacenes?.find(w => w.active && w.isDefault)?.id
      ?? almacenes?.find(w => w.active)?.id
      ?? '')

  const total = lineas.reduce((s, l) => s + l.cantidad * l.precio, 0)

  const valido =
    proveedorId !== '' &&
    almacenId !== '' &&
    lineas.length > 0 &&
    lineas.every(l => l.cantidad > 0 && l.precio >= 0)

  const crear = useMutation({
    mutationFn: () => purchaseOrderApi.create({
      supplierId: proveedorId,
      expectedDelivery: entrega !== '' ? entrega : null,
      warehouse: null,
      warehouseId: almacenId,
      paymentTerms: condiciones.trim() !== '' ? condiciones.trim() : null,
      notes: notas.trim() !== '' ? notas.trim() : null,
      lines: lineas.map(l => ({
        productId: l.productId,
        quantity: l.cantidad,
        unitCost: l.precio,
        taxRate: 0,
        discount: 0,
      })),
    }),
    onSuccess: async orden => {
      await qc.invalidateQueries({ queryKey: ['purchase-orders'] })
      toast(`Orden ${orden.orderNumber} en borrador · confírmala en el escritorio`, 'success')
      onClose()
    },
    onError: (e: unknown) => toast(mensajeDeError(e, 'No se pudo crear la orden'), 'error'),
  })

  return (
    <Sheet
      title="Nueva orden de compra"
      onClose={onClose}
      footer={
        <PrimaryBtn
          onClick={() => crear.mutate()}
          disabled={!valido || crear.isPending}
          loading={crear.isPending}
          style={{ width: '100%', height: 50, fontSize: 15 }}
        >
          {total > 0 ? `Guardar borrador · ${formatCOP(total)}` : 'Guardar borrador'}
        </PrimaryBtn>
      }
    >
      <Field
        label="Proveedor"
        note={opcionesProveedor.length === 0 ? 'No hay proveedores activos: créalos en Compras.' : undefined}
      >
        <Select
          style={{ width: '100%' }}
          value={proveedorId}
          onChange={setProveedorId}
          options={opcionesProveedor}
          placeholder="Elegir proveedor"
        />
      </Field>

      <Field label="Almacén que recibe">
        <Select
          style={{ width: '100%' }}
          value={almacenId}
          onChange={setAlmacenId}
          options={opcionesAlmacen}
          placeholder="Elegir almacén"
        />
      </Field>

      <LineasDeProductos
        lineas={lineas}
        onChange={setLineas}
        productos={productos?.content ?? []}
        precioDe={p => p.purchaseCostLast ?? p.purchaseCost ?? 0}
        precioEditable
      />

      <Field label="Entrega esperada" note="Opcional.">
        <input
          style={inputStyle}
          type="date"
          min={fechaLocalISO()}
          value={entrega}
          onChange={e => setEntrega(e.target.value)}
        />
      </Field>

      <Field label="Condiciones de pago" note="Opcional: contado, 15 días, etc.">
        <input
          style={inputStyle}
          value={condiciones}
          onChange={e => setCondiciones(e.target.value)}
          placeholder="—"
        />
      </Field>

      <Field label="Notas" note="Opcional.">
        <textarea
          style={textareaStyle}
          value={notas}
          onChange={e => setNotas(e.target.value)}
          placeholder="—"
        />
      </Field>

      <div style={{ fontSize: 12.5, lineHeight: 1.5, color: 'var(--muted)' }}>
        La orden queda en <strong style={{ color: 'var(--text-2)' }}>borrador</strong> y sin IVA.
        Confirmarla ante el proveedor y recibir la mercancía se hace en el escritorio.
      </div>
    </Sheet>
  )
}
