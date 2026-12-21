import { useEffect, useRef, useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { cashSessionApi } from '../features/cash/cashSessionApi'
import { useAppStore } from '../store/useAppStore'
import { translations } from '../i18n/translations'
import { Button } from './Button'
import { toast } from './toast'
import { fechaLocalISO } from './fechas'
import { formatCOP } from './currency'
import { productApi, categoryApi, subcategoryApi, CONSERVATION_LABELS } from '../features/catalog/api/productApi'
import { supplierApi } from '../features/procurement/api/supplierApi'
import { purchaseOrderApi } from '../features/procurement/api/purchaseOrderApi'
import { warehouseApi } from '../features/inventory/api/warehouseApi'
import { inventoryApi } from '../features/inventory/api/inventoryApi'
import { Select } from './Select'
import type { UnitOfMeasure, ProductType, ProductStatus } from './types'
import type { Conservation } from '../features/catalog/api/productApi'

const XIcon = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
    <line x1="3" y1="3" x2="13" y2="13"/>
    <line x1="13" y1="3" x2="3" y2="13"/>
  </svg>
)

const LockIcon = () => (
  <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8">
    <rect x="3" y="7" width="10" height="8" rx="1.5"/>
    <path d="M5.5 7V5a2.5 2.5 0 015 0v2"/>
  </svg>
)

function FormSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div style={{ marginBottom: 24 }}>
      <div style={{
        fontSize: 11,
        fontWeight: 700,
        letterSpacing: '0.07em',
        textTransform: 'uppercase',
        color: 'var(--muted)',
        marginBottom: 12,
        paddingBottom: 8,
        borderBottom: '1px solid var(--border)',
      }}>{title}</div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        {children}
      </div>
    </div>
  )
}

function Field({ label, children, note, hint, required, error }: { label: string; children: React.ReactNode; note?: string; hint?: string; required?: boolean; error?: string }) {
  return (
    <div>
      <label style={{ display: 'block', fontSize: 12.5, fontWeight: 500, color: 'var(--text-2)', marginBottom: 5 }}>
        {label}{required && <span style={{ color: 'var(--neg)', marginLeft: 2 }}>*</span>}
      </label>
      {children}
      {error && (
        <div style={{ fontSize: 11, color: 'var(--neg)', marginTop: 3, fontWeight: 500 }}>{error}</div>
      )}
      {note && !error && (
        <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 4, display: 'flex', alignItems: 'center', gap: 4 }}>
          <LockIcon />{note}
        </div>
      )}
      {/* Igual que note, pero sin candado: el candado significa "no editable" */}
      {hint && !error && (
        <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 4 }}>{hint}</div>
      )}
    </div>
  )
}

const inputStyle: React.CSSProperties = {
  width: '100%',
  padding: '8px 11px',
  borderRadius: 8,
  border: '1px solid var(--border)',
  background: 'var(--surface-2)',
  color: 'var(--text)',
  fontSize: 13,
  fontFamily: 'inherit',
  outline: 'none',
  boxSizing: 'border-box',
}

const selectStyle: React.CSSProperties = {
  ...inputStyle,
  cursor: 'pointer',
}

/** Interruptor de la ficha de producto. Se repite en tres campos booleanos. */
function ToggleSwitch({ checked, onChange, onLabel, offLabel }: {
  checked: boolean
  onChange: (v: boolean) => void
  onLabel?: string
  offLabel?: string
}) {
  return (
    <label style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', userSelect: 'none' }}>
      <div style={{ position: 'relative', width: 36, height: 20 }}>
        <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)}
          style={{ opacity: 0, width: 0, height: 0, position: 'absolute' }} />
        <div style={{
          width: 36, height: 20, borderRadius: 10,
          background: checked ? 'var(--accent)' : 'var(--border)',
          transition: 'background 200ms ease', cursor: 'pointer',
        }} onClick={() => onChange(!checked)} />
        <div style={{
          position: 'absolute', top: 2, left: checked ? 18 : 2, width: 16, height: 16,
          borderRadius: 8, background: '#fff',
          boxShadow: '0 1px 3px rgba(0,0,0,0.3)',
          transition: 'left 200ms ease',
        }} />
      </div>
      <span style={{ fontSize: 13, color: 'var(--text-2)' }}>
        {checked ? (onLabel ?? 'Activado') : (offLabel ?? 'Desactivado')}
      </span>
    </label>
  )
}

// ── Product Form ────────────────────────────────────────────────────────────

const PRODUCT_TYPE_LABELS: Record<string, string> = {
  CONSUMER_GOOD: 'Producto de consumo',
  RAW_MATERIAL: 'Materia prima',
  INTERNAL_SUPPLY: 'Insumo de uso interno',
  SERVICE_ASSOCIATED: 'Asociado a servicio',
}

const UNIT_LABELS: Record<string, string> = {
  KG: 'Kilogramo (kg)',
  LB: 'Libra (lb)',
  UNIT: 'Unidad (ud)',
  PACKAGE: 'Paquete (pkg)',
  LITER: 'Litro (L)',
}

function ProductForm() {
  const { lang, closeDrawer } = useAppStore()
  const t = translations[lang]
  const qc = useQueryClient()
  const fileInputRef = useRef<HTMLInputElement>(null)

  // Section 1: General
  const [name, setName] = useState('')
  const [imageUrl, setImageUrl] = useState('')
  const [imageFile, setImageFile] = useState<File | null>(null)
  const [imagePreview, setImagePreview] = useState<string | null>(null)
  const [barcode, setBarcode] = useState('')
  const [productType, setProductType] = useState<ProductType | ''>('')

  // Section 2: Prices
  const [purchaseCost, setPurchaseCost] = useState('')
  const [salePrice, setSalePrice] = useState('')

  // Section 3: Inventory config
  const [categoryId, setCategoryId] = useState('')
  const [subcategoryId, setSubcategoryId] = useState('')
  const [unitOfMeasure, setUnitOfMeasure] = useState<UnitOfMeasure>('KG')
  const [inventoryTracking, setInventoryTracking] = useState(true)
  const [defaultWarehouse, setDefaultWarehouse] = useState('')
  const [minimumStock, setMinimumStock] = useState('')

  // Section 4: Transformaciones
  const [transfInput, setTransfInput] = useState(false)
  const [transfOutput, setTransfOutput] = useState(false)
  // '' es «sin especificar»: un aceite o un extracto no es ni fresco ni congelado.
  const [conservation, setConservation] = useState<Conservation | ''>('')

  // Section 5: Status
  const [status, setStatus] = useState<ProductStatus>('ACTIVE')

  const [showNewCat, setShowNewCat] = useState(false)
  const [newCatName, setNewCatName] = useState('')
  const [showNewSubcat, setShowNewSubcat] = useState(false)
  const [newSubcatName, setNewSubcatName] = useState('')
  const [savingSubcat, setSavingSubcat] = useState(false)
  const [subcatError, setSubcatError] = useState('')
  const [savingCat, setSavingCat] = useState(false)
  const [catError, setCatError] = useState('')
  const [formErrors, setFormErrors] = useState<Record<string, string>>({})

  function clearError(field: string) {
    setFormErrors((prev) => ({ ...prev, [field]: '' }))
  }

  const { data: categories = [] } = useQuery({
    queryKey: ['categories'],
    queryFn: categoryApi.listAll,
  })

  const { data: subcategories = [] } = useQuery({
    queryKey: ['subcategories', categoryId],
    queryFn: () => subcategoryApi.listAll(categoryId),
    enabled: !!categoryId,
  })

  const { data: warehouses = [] } = useQuery({
    queryKey: ['warehouses'],
    queryFn: warehouseApi.listAll,
  })

  const createProduct = useMutation({
    mutationFn: productApi.create,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['products'] })
      qc.invalidateQueries({ queryKey: ['stock'] })
    },
  })

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      toast('Formato no permitido: solo JPG, JPEG, PNG o WEBP', 'error')
      return
    }
    if (file.size > 5 * 1024 * 1024) {
      toast('La imagen supera el máximo de 5MB', 'error')
      return
    }
    setImageFile(file)
    setImagePreview(URL.createObjectURL(file))
    setImageUrl('')
  }

  function handleImageUrlChange(url: string) {
    setImageUrl(url)
    setImageFile(null)
    setImagePreview(url || null)
  }

  async function handleCreateSubcategory() {
    if (!categoryId) { setSubcatError('Elige primero una categoría'); return }
    if (!newSubcatName.trim()) { setSubcatError('Nombre requerido'); return }
    setSavingSubcat(true)
    setSubcatError('')
    try {
      const created = await subcategoryApi.create(categoryId, newSubcatName.trim())
      await qc.invalidateQueries({ queryKey: ['subcategories', categoryId] })
      setSubcategoryId(created.id)
      setNewSubcatName('')
      setShowNewSubcat(false)
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message ?? 'No se pudo crear la subcategoría'
      setSubcatError(msg)
    } finally {
      setSavingSubcat(false)
    }
  }

  async function handleCreateCategory() {
    if (!newCatName.trim()) { setCatError('Nombre requerido'); return }
    setSavingCat(true)
    setCatError('')
    try {
      const created = await categoryApi.create(newCatName.trim())
      await qc.invalidateQueries({ queryKey: ['categories'] })
      setCategoryId(created.id)
      setSubcategoryId('')
      setNewCatName('')
      setShowNewCat(false)
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message ?? 'No se pudo crear la categoría'
      setCatError(msg)
    } finally {
      setSavingCat(false)
    }
  }

  async function handleSave() {
    const errors: Record<string, string> = {}
    if (!name.trim()) errors.name = 'El nombre del producto es requerido'
    if (!categoryId) errors.categoryId = 'La categoría es requerida'
    if (!productType) errors.productType = 'El tipo de producto es requerido'
    if (purchaseCost && !(Number(purchaseCost) >= 0)) errors.purchaseCost = 'Ingresa un costo mayor o igual a cero'
    if (!salePrice) errors.salePrice = 'El precio de venta es requerido'
    if (!defaultWarehouse) errors.defaultWarehouse = 'El almacén de almacenamiento es requerido'

    if (Object.keys(errors).filter((k) => errors[k]).length > 0) {
      setFormErrors(errors)
      throw new Error(Object.values(errors).find(Boolean) ?? 'Completa los campos requeridos')
    }

    setFormErrors({})
    const selectedWarehouse = warehouses.find(w => w.id === defaultWarehouse)
    const created = await createProduct.mutateAsync({
      name: name.trim(),
      categoryId,
      subcategoryId: subcategoryId || null,
      unitOfMeasure,
      productType: productType as ProductType,
      purchaseCost: purchaseCost === '' ? null : Number(purchaseCost),
      salePrice: parseFloat(salePrice),
      warehouseId: selectedWarehouse?.id ?? null,
      defaultWarehouse: selectedWarehouse?.name ?? defaultWarehouse.trim(),
      minimumStock: minimumStock ? parseFloat(minimumStock) : null,
      description: null,
      sku: null,
      barcode: barcode.trim() || null,
      inventoryTrackingEnabled: inventoryTracking,
      transformationInputEnabled: transfInput,
      transformationOutputEnabled: transfOutput,
      conservation: conservation || null,
      status,
      imageUrl: imageUrl.trim() || null,
    })

    // La carga de imagen es posterior e independiente: si falla, el producto queda
    // guardado sin imagen (regla de consistencia de REQ-INV-08)
    if (imageFile) {
      try {
        await productApi.uploadImage(created.id, imageFile)
        qc.invalidateQueries({ queryKey: ['products'] })
      } catch {
        toast('El producto se guardó, pero la imagen no pudo subirse. Inténtalo de nuevo desde el producto.', 'error')
      }
    }
  }

  return (
    <>
      {/* Stock info banner */}
      <div style={{
        background: 'color-mix(in srgb, var(--accent) 8%, transparent)',
        border: '1px solid color-mix(in srgb, var(--accent) 25%, transparent)',
        borderRadius: 8,
        padding: '10px 14px',
        fontSize: 12.5,
        color: 'var(--accent-text)',
        marginBottom: 20,
        display: 'flex',
        gap: 8,
        alignItems: 'flex-start',
      }}>
        <LockIcon />
        <span>El stock se calcula a partir de los movimientos de inventario y no puede editarse directamente. Se modifica mediante: <b>compra, venta, merma, ajuste o traspaso.</b></span>
      </div>

      {/* Section 1: General Info */}
      <FormSection title="Información general">
        <Field label="Nombre del producto" required error={formErrors.name}>
          <input
            style={{ ...inputStyle, ...(formErrors.name ? { borderColor: 'var(--neg)' } : {}) }}
            type="text"
            placeholder="ej. Salmón del Atlántico"
            value={name}
            onChange={(e) => { setName(e.target.value); clearError('name') }}
          />
        </Field>

        {/* Image */}
        <Field label="Foto del producto">
          <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
            <div style={{ flex: 1 }}>
              <input
                style={inputStyle}
                type="url"
                placeholder="https://... (URL de la imagen)"
                value={imageUrl}
                onChange={(e) => handleImageUrlChange(e.target.value)}
              />
              <div style={{ marginTop: 6, display: 'flex', gap: 6, alignItems: 'center' }}>
                <span style={{ fontSize: 11.5, color: 'var(--muted)' }}>o</span>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  style={{ fontSize: 11.5, color: 'var(--accent-text)', background: 'none', border: 'none', cursor: 'pointer', padding: 0, fontFamily: 'inherit', textDecoration: 'underline' }}
                >
                  seleccionar archivo (JPG, PNG o WEBP · máx 5MB)
                </button>
                <input ref={fileInputRef} type="file" accept="image/jpeg,image/png,image/webp" style={{ display: 'none' }} onChange={handleFileChange} />
              </div>
            </div>
            {imagePreview && (
              <div style={{
                width: 64, height: 64, borderRadius: 8, overflow: 'hidden',
                border: '1px solid var(--border)', flexShrink: 0,
                background: 'var(--surface-2)',
              }}>
                <img src={imagePreview} alt="preview" style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                  onError={() => setImagePreview(null)} />
              </div>
            )}
          </div>
        </Field>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          <Field label="Código interno / SKU" note="Se genera automáticamente al guardar (ej. PRO-000001)">
            <input
              style={{ ...inputStyle, background: 'var(--bg)', color: 'var(--muted)', cursor: 'not-allowed' }}
              type="text"
              value="Auto-generado"
              readOnly
            />
          </Field>
          <Field label="Código de barras">
            <input style={inputStyle} type="text" placeholder="7700000000000" value={barcode} onChange={(e) => setBarcode(e.target.value)} />
          </Field>
        </div>

        <Field label="Tipo de producto" required error={formErrors.productType}>
          <select
            style={{ ...selectStyle, ...(formErrors.productType ? { borderColor: 'var(--neg)' } : {}) }}
            value={productType}
            onChange={(e) => { setProductType(e.target.value as ProductType); clearError('productType') }}
          >
            <option value="">— Seleccionar tipo *</option>
            {Object.entries(PRODUCT_TYPE_LABELS).map(([v, l]) => (
              <option key={v} value={v}>{l}</option>
            ))}
          </select>
        </Field>

        <Field label="Conservación" note="Lo ve el cliente en la página de venta. Déjalo sin especificar en lo que no es pescado tal cual.">
          <Select
            style={{ width: '100%' }}
            value={conservation}
            onChange={(v) => setConservation(v as Conservation | '')}
            options={[
              { value: '', label: 'Sin especificar' },
              ...Object.entries(CONSERVATION_LABELS).map(([v, l]) => ({ value: v, label: l })),
            ]}
          />
        </Field>
      </FormSection>

      {/* Section 2: Prices */}
      <FormSection title="Precios">
        <Field label="Precio de venta" required error={formErrors.salePrice}>
          <input
            style={{ ...inputStyle, ...(formErrors.salePrice ? { borderColor: 'var(--neg)' } : {}) }}
            type="number"
            placeholder="0"
            min="0"
            value={salePrice}
            onChange={(e) => { setSalePrice(e.target.value); clearError('salePrice') }}
          />
        </Field>
        <Field label="Costo de compra de referencia" error={formErrors.purchaseCost}>
          <input style={inputStyle} aria-label="Costo de compra de referencia" type="number" min="0" step="any"
            placeholder="Opcional" value={purchaseCost}
            onChange={e => { setPurchaseCost(e.target.value); clearError('purchaseCost') }} />
        </Field>
        <Field label="Categoría fiscal">
          <select style={selectStyle} disabled>
            <option value="">— Opcional (próximamente)</option>
          </select>
        </Field>
      </FormSection>

      {/* Section 3: Inventory config */}
      <FormSection title="Configuración de inventario">
        <Field label="Categoría" required error={formErrors.categoryId}>
          <div style={{ display: 'flex', gap: 6 }}>
            <select
              style={{ ...selectStyle, flex: 1, ...(formErrors.categoryId ? { borderColor: 'var(--neg)' } : {}) }}
              value={categoryId}
              onChange={(e) => {
                setCategoryId(e.target.value)
                // La subcategoría cuelga de la categoría: al cambiarla deja de ser válida
                setSubcategoryId('')
                setShowNewSubcat(false)
                setSubcatError('')
                clearError('categoryId')
              }}
            >
              <option value="">— Seleccionar categoría *</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <button
              type="button"
              onClick={() => { setShowNewCat((v) => !v); setCatError('') }}
              style={{
                flexShrink: 0, width: 34, height: 34, borderRadius: 8,
                border: '1px solid var(--border)',
                background: showNewCat ? 'var(--accent)' : 'var(--surface-2)',
                color: showNewCat ? '#fff' : 'var(--text-2)',
                fontSize: 18, lineHeight: 1, cursor: 'pointer',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                transition: 'background 140ms ease, color 140ms ease',
              }}
            >
              {showNewCat ? '×' : '+'}
            </button>
          </div>
          {showNewCat && (
            <div style={{ marginTop: 8 }}>
              <div style={{ display: 'flex', gap: 6 }}>
                <input autoFocus style={{ ...inputStyle, flex: 1 }} placeholder="Nombre de categoría..."
                  value={newCatName}
                  onChange={(e) => { setNewCatName(e.target.value); setCatError('') }}
                  onKeyDown={(e) => { if (e.key === 'Enter') handleCreateCategory() }} />
                <Button variant="primary" size="sm" loading={savingCat} onClick={handleCreateCategory}>Agregar</Button>
              </div>
              {catError && <div style={{ marginTop: 4, fontSize: 11.5, color: 'var(--neg)' }}>{catError}</div>}
            </div>
          )}
        </Field>

        <Field label="Subcategoría">
          <div style={{ display: 'flex', gap: 6 }}>
            <select
              style={{ ...selectStyle, flex: 1, ...(categoryId ? {} : { opacity: 0.55, cursor: 'not-allowed' }) }}
              value={subcategoryId}
              disabled={!categoryId}
              onChange={(e) => setSubcategoryId(e.target.value)}
            >
              <option value="">
                {categoryId ? '— Sin subcategoría (opcional)' : '— Elige una categoría primero'}
              </option>
              {subcategories.map((sc) => <option key={sc.id} value={sc.id}>{sc.name}</option>)}
            </select>
            <button
              type="button"
              disabled={!categoryId}
              onClick={() => { setShowNewSubcat((v) => !v); setSubcatError('') }}
              style={{
                flexShrink: 0, width: 34, height: 34, borderRadius: 8,
                border: '1px solid var(--border)',
                background: showNewSubcat ? 'var(--accent)' : 'var(--surface-2)',
                color: showNewSubcat ? '#fff' : 'var(--text-2)',
                fontSize: 18, lineHeight: 1,
                cursor: categoryId ? 'pointer' : 'not-allowed',
                opacity: categoryId ? 1 : 0.55,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                transition: 'background 140ms ease, color 140ms ease',
              }}
            >
              {showNewSubcat ? '×' : '+'}
            </button>
          </div>
          {categoryId && subcategories.length === 0 && !showNewSubcat && (
            <div style={{ marginTop: 4, fontSize: 11.5, color: 'var(--muted)' }}>
              Esta categoría aún no tiene subcategorías. Usa + para crear una.
            </div>
          )}
          {showNewSubcat && (
            <div style={{ marginTop: 8 }}>
              <div style={{ display: 'flex', gap: 6 }}>
                <input autoFocus style={{ ...inputStyle, flex: 1 }} placeholder="Nombre de subcategoría..."
                  value={newSubcatName}
                  onChange={(e) => { setNewSubcatName(e.target.value); setSubcatError('') }}
                  onKeyDown={(e) => { if (e.key === 'Enter') handleCreateSubcategory() }} />
                <Button variant="primary" size="sm" loading={savingSubcat} onClick={handleCreateSubcategory}>Agregar</Button>
              </div>
              {subcatError && <div style={{ marginTop: 4, fontSize: 11.5, color: 'var(--neg)' }}>{subcatError}</div>}
            </div>
          )}
        </Field>

        <Field label="Tipo de unidad">
          <select style={selectStyle} value={unitOfMeasure} onChange={(e) => setUnitOfMeasure(e.target.value as UnitOfMeasure)}>
            {Object.entries(UNIT_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </Field>

        <Field label="Control de inventario">
          <ToggleSwitch checked={inventoryTracking} onChange={setInventoryTracking} />
        </Field>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          <Field label="Almacén de almacenamiento" required error={formErrors.defaultWarehouse}>
            <select
              style={{ ...selectStyle, ...(formErrors.defaultWarehouse ? { borderColor: 'var(--neg)' } : {}) }}
              value={defaultWarehouse}
              onChange={(e) => { setDefaultWarehouse(e.target.value); clearError('defaultWarehouse') }}
            >
              <option value="">— Seleccionar almacén *</option>
              {warehouses.map(w => (
                <option key={w.id} value={w.id}>
                  {w.name}{w.capacity ? ` (${w.capacity} ${w.capacityUnit})` : ''}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Stock mínimo">
            <input style={inputStyle} type="number" placeholder="0" min="0" step="0.001"
              value={minimumStock} onChange={(e) => setMinimumStock(e.target.value)} />
          </Field>
        </div>

        <Field label="Stock actual" note="El stock no puede editarse directamente — se actualiza mediante movimientos">
          <input style={{ ...inputStyle, background: 'var(--bg)', color: 'var(--muted)', cursor: 'not-allowed' }}
            type="text" value="0" readOnly />
        </Field>
      </FormSection>

      {/* Section 4: Transformaciones */}
      <FormSection title="Transformaciones">
        <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: -4 }}>
          Marca solo lo que aplique: estas casillas deciden en qué lista aparece el
          producto dentro de Transformaciones. Un producto puede ser las dos cosas —
          un filete se obtiene del pescado entero y además se consume para hacer
          hamburguesas.
        </div>

        <Field label="Se puede transformar" hint="Materia prima: sale del inventario al confirmar la transformación">
          <ToggleSwitch checked={transfInput} onChange={setTransfInput} onLabel="Sí" offLabel="No" />
        </Field>

        <Field label="Se obtiene de una transformación" hint="Producto terminado: entra al inventario al confirmar la transformación">
          <ToggleSwitch checked={transfOutput} onChange={setTransfOutput} onLabel="Sí" offLabel="No" />
        </Field>
      </FormSection>

      {/* Section 5: Status */}
      <FormSection title="Estado del producto">
        <Field label="Estado">
          <div style={{ display: 'flex', gap: 8 }}>
            {(['DRAFT', 'ACTIVE', 'INACTIVE'] as ProductStatus[]).map((s) => {
              const label = s === 'DRAFT' ? 'Borrador' : s === 'ACTIVE' ? 'Activo' : 'Inactivo'
              const color = s === 'ACTIVE' ? 'var(--pos)' : s === 'DRAFT' ? 'var(--warn)' : 'var(--muted)'
              const bg = s === 'ACTIVE' ? 'var(--pos-bg)' : s === 'DRAFT' ? 'var(--warn-bg)' : 'var(--bg)'
              const active = status === s
              return (
                <button
                  key={s}
                  type="button"
                  onClick={() => setStatus(s)}
                  style={{
                    padding: '6px 14px', borderRadius: 7, cursor: 'pointer',
                    border: active ? `1.5px solid ${color}` : '1.5px solid var(--border)',
                    background: active ? bg : 'var(--surface-2)',
                    color: active ? color : 'var(--muted)',
                    fontSize: 12.5, fontWeight: 600, fontFamily: 'inherit',
                    transition: 'all 140ms ease',
                  }}
                >
                  {label}
                </button>
              )
            })}
          </div>
        </Field>
      </FormSection>

      <DrawerFooter
        onClose={closeDrawer}
        saveLabel={t.btn_save}
        cancelLabel={t.btn_cancel}
        drawerType="product"
        onSave={handleSave}
      />
    </>
  )
}

// ── Supplier Form ────────────────────────────────────────────────────────────

function SupplierForm() {
  const { lang, closeDrawer } = useAppStore()
  const t = translations[lang]
  const qc = useQueryClient()

  const [name, setName] = useState('')
  const [contactName, setContactName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [address, setAddress] = useState('')
  const [taxId, setTaxId] = useState('')
  const [notes, setNotes] = useState('')
  const [taxIdError, setTaxIdError] = useState('')

  const createSupplier = useMutation({
    mutationFn: supplierApi.create,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['suppliers'] }),
  })

  async function handleSave() {
    if (!name.trim()) throw new Error('Nombre del proveedor requerido')
    if (!taxId.trim()) {
      setTaxIdError('El NIF es obligatorio')
      throw new Error('El NIF es obligatorio')
    }
    setTaxIdError('')
    await createSupplier.mutateAsync({
      name: name.trim(),
      contactName: contactName.trim() || null,
      email: email.trim() || null,
      phone: phone.trim() || null,
      address: address.trim() || null,
      taxId: taxId.trim(),
      notes: notes.trim() || null,
    })
  }

  return (
    <>
      <FormSection title={t.sec_general}>
        <Field label={`${t.th_supplier} *`}>
          <input style={inputStyle} type="text" placeholder="ej. Costera Seafood S.A."
            value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label={`${t.f_tax_id} *`} required error={taxIdError}>
          <input style={inputStyle} type="text" placeholder="900-123456-7"
            value={taxId} onChange={(e) => { setTaxId(e.target.value); if (e.target.value.trim()) setTaxIdError('') }} />
        </Field>
      </FormSection>
      <FormSection title={t.sec_contact}>
        <Field label={t.f_contact_name}>
          <input style={inputStyle} type="text" placeholder="María López"
            value={contactName} onChange={(e) => setContactName(e.target.value)} />
        </Field>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          <Field label={t.f_email}>
            <input style={inputStyle} type="email" placeholder="contact@proveedor.com"
              value={email} onChange={(e) => setEmail(e.target.value)} />
          </Field>
          <Field label={t.f_phone}>
            <input style={inputStyle} type="tel" placeholder="+57 300 000 0000"
              value={phone} onChange={(e) => setPhone(e.target.value)} />
          </Field>
        </div>
        <Field label={t.f_address}>
          <textarea style={{ ...inputStyle, minHeight: 60, resize: 'vertical' }}
            placeholder="Carrera 10 # 20-30, Bogotá"
            value={address} onChange={(e) => setAddress(e.target.value)} />
        </Field>
      </FormSection>
      <FormSection title={t.sec_extra}>
        <Field label={t.f_notes}>
          <textarea style={{ ...inputStyle, minHeight: 60, resize: 'vertical' }}
            placeholder="Notas opcionales..."
            value={notes} onChange={(e) => setNotes(e.target.value)} />
        </Field>
      </FormSection>
      <DrawerFooter onClose={closeDrawer} saveLabel={t.btn_save} cancelLabel={t.btn_cancel}
        drawerType="supplier" onSave={handleSave} />
    </>
  )
}

// ── Entrada de inventario ──────────────────────────────────────────────────

interface EntryLine {
  id: number
  productId: string
  quantity: string
  unitCost: string
}

/**
 * Carga stock sin orden de compra ni proveedor.
 *
 * PARA QUÉ EXISTE
 * El inventario con el que se arranca ya está en el local: nadie se lo compró
 * a nadie dentro del sistema. Meterlo con una orden de compra obligaría a
 * inventar un proveedor y, peor, dejaría abierta una cuenta por pagar por el
 * valor de todo el conteo, porque recibir una orden siempre genera una.
 *
 * Llama a POST /inventory/entries, que no pide proveedor: crea el lote y el
 * movimiento ENTRY. El stock se sigue calculando sumando movimientos, nunca
 * se escribe directo.
 *
 * POR QUÉ VARIAS LÍNEAS Y NO UNA
 * Un conteo inicial son treinta o cuarenta productos. De a uno serían treinta
 * aperturas del cajón.
 *
 * QUÉ PASA SI UNA LÍNEA FALLA
 * El endpoint recibe una entrada por llamada, así que se envían en orden. Los
 * movimientos de inventario son inmutables: lo que ya entró no se puede
 * deshacer. Por eso las líneas que pasaron se borran del formulario y las que
 * fallaron se quedan, con el aviso de cuántas fueron — en vez de fingir que
 * la carga entera se revirtió.
 */
/**
 * Borrador de la carga inicial, guardado en el navegador.
 *
 * Cargar el inventario de apertura es escribir decenas de líneas de una
 * sentada. Cualquier cosa que recargue la página —una sesión vencida, un
 * cierre por error, el navegador— se llevaba todo el trabajo. Ahora se guarda
 * a cada tecla y se recupera al volver a abrir.
 *
 * Vive en el navegador a propósito: es un papel de trabajo, no un documento
 * del negocio. Nada entra al inventario hasta pulsar «Cargar inventario».
 */
const BORRADOR_CARGA = 'erp-borrador-carga-inicial'

interface BorradorCarga {
  warehouseId: string
  receivedAt: string
  notes: string
  lines: EntryLine[]
}

function leerBorradorCarga(): BorradorCarga | null {
  try {
    const crudo = localStorage.getItem(BORRADOR_CARGA)
    if (!crudo) return null
    const b = JSON.parse(crudo) as BorradorCarga
    return Array.isArray(b?.lines) && b.lines.length > 0 ? b : null
  } catch {
    return null   // borrador corrupto: se empieza limpio, no se rompe la pantalla
  }
}

function InventoryEntryForm() {
  const { closeDrawer } = useAppStore()
  const qc = useQueryClient()

  const [borrador] = useState(() => leerBorradorCarga())
  const [recuperado, setRecuperado]   = useState(borrador !== null)

  const [warehouseId, setWarehouseId] = useState(borrador?.warehouseId ?? '')
  const [receivedAt, setReceivedAt]   = useState(() => borrador?.receivedAt ?? fechaLocalISO())
  const [notes, setNotes]             = useState(borrador?.notes ?? '')
  const [lines, setLines]             = useState<EntryLine[]>(
    borrador?.lines ?? [{ id: 1, productId: '', quantity: '', unitCost: '' }],
  )

  // Se guarda en cuanto hay algo que perder, y se borra cuando ya no lo hay:
  // un borrador vacío que reaparece mañana confunde más de lo que ayuda.
  useEffect(() => {
    const hayAlgo = notes.trim() !== ''
      || lines.some(l => l.productId !== '' || l.quantity !== '' || l.unitCost !== '')
    if (!hayAlgo) { localStorage.removeItem(BORRADOR_CARGA); return }
    localStorage.setItem(BORRADOR_CARGA,
      JSON.stringify({ warehouseId, receivedAt, notes, lines } satisfies BorradorCarga))
  }, [warehouseId, receivedAt, notes, lines])

  function empezarDeCero() {
    localStorage.removeItem(BORRADOR_CARGA)
    setLines([{ id: Date.now(), productId: '', quantity: '', unitCost: '' }])
    setNotes('')
    setRecuperado(false)
  }

  const { data: productsPage } = useQuery({ queryKey: ['products'], queryFn: () => productApi.listAll(0, 500) })
  const { data: warehouses = [] } = useQuery({ queryKey: ['warehouses'], queryFn: warehouseApi.listAll })

  const products = (productsPage?.content ?? []).filter(p => p.status !== 'INACTIVE')
  const productMap = Object.fromEntries(products.map(p => [p.id, p]))

  // El almacén casi siempre es el principal: se deriva en vez de un efecto.
  const almacenActivo = warehouseId !== ''
    ? warehouseId
    : (warehouses.find(w => w.active && w.isDefault)?.id ?? warehouses.find(w => w.active)?.id ?? '')

  const yaPuestos = new Set(lines.map(l => l.productId).filter(Boolean))

  function updateLine(id: number, field: keyof Omit<EntryLine, 'id'>, value: string) {
    setLines(ls => ls.map(l => {
      if (l.id !== id) return l
      const next = { ...l, [field]: value }
      // Al elegir producto se propone su último costo conocido; sigue editable.
      if (field === 'productId' && next.unitCost === '') {
        const p = productMap[value]
        const costo = p?.purchaseCostLast ?? p?.purchaseCost
        if (costo != null) next.unitCost = String(costo)
      }
      return next
    }))
  }

  const addLine = () => setLines(ls => [...ls, { id: Date.now(), productId: '', quantity: '', unitCost: '' }])
  const removeLine = (id: number) => setLines(ls => (ls.length === 1 ? ls : ls.filter(l => l.id !== id)))

  const num = (v: string) => parseFloat(v.replace(',', '.'))
  /** Sin escribir: el lote entra y queda esperando su costo. */
  const sinCosto = (l: EntryLine) => l.unitCost.trim() === ''
  const lineaValida = (l: EntryLine) =>
    l.productId !== '' && num(l.quantity) > 0 && (sinCosto(l) || num(l.unitCost) >= 0)
  const validas = lines.filter(lineaValida)
  const pendientes = validas.filter(sinCosto).length
  // El valor solo suma lo que tiene costo: incluir los pendientes como cero
  // haría creer que el inventario vale menos de lo que vale.
  const total = validas.filter(l => !sinCosto(l))
    .reduce((s, l) => s + num(l.quantity) * num(l.unitCost), 0)

  async function handleSave() {
    if (almacenActivo === '') throw new Error('Elige el almacén donde está la mercancía')
    if (validas.length === 0) throw new Error('Agrega al menos un producto con su cantidad')

    const hechas: number[] = []
    let primerFallo: string | null = null

    for (const l of validas) {
      try {
        await inventoryApi.createEntry({
          productId: l.productId,
          quantity: num(l.quantity),
          purchasePrice: sinCosto(l) ? null : num(l.unitCost),
          receivedAt,
          warehouseId: almacenActivo,
          notes: notes.trim() !== '' ? notes.trim() : null,
        })
        hechas.push(l.id)
      } catch (err: unknown) {
        primerFallo =
          (err as { response?: { data?: { message?: string } } })?.response?.data?.message
          ?? (err instanceof Error ? err.message : 'Error desconocido')
        break
      }
    }

    if (hechas.length > 0) {
      setLines(ls => {
        const quedan = ls.filter(l => !hechas.includes(l.id))
        return quedan.length > 0 ? quedan : [{ id: Date.now(), productId: '', quantity: '', unitCost: '' }]
      })
      setRecuperado(false)
      await qc.invalidateQueries({ queryKey: ['products'] })
      await qc.invalidateQueries({ queryKey: ['stock'] })
      await qc.invalidateQueries({ queryKey: ['movements'] })
      // Si alguna línea fue sin costo, el aviso de pendientes debe salir ya.
      await qc.invalidateQueries({ queryKey: ['lots-pending-cost'] })
    }

    if (primerFallo !== null) {
      throw new Error(
        `Entraron ${hechas.length} de ${validas.length}. Se detuvo en «`
        + (productMap[validas[hechas.length]?.productId ?? '']?.name ?? 'una línea')
        + `»: ${primerFallo}. Las que faltan siguen en el formulario.`)
    }
  }

  const thEntry: React.CSSProperties = {
    fontSize: 10.5, fontWeight: 700, letterSpacing: '0.06em',
    textTransform: 'uppercase', color: 'var(--muted)',
    padding: '8px 10px', borderBottom: '1px solid var(--border)', whiteSpace: 'nowrap',
  }
  const tdEntry: React.CSSProperties = { padding: '6px 8px', verticalAlign: 'middle' }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20, paddingBottom: 24 }}>
      <div style={{
        padding: '10px 12px', borderRadius: 8, background: 'var(--accent-weak)',
        border: '1px solid var(--accent-line)', fontSize: 12.5, color: 'var(--accent-text)', lineHeight: 1.5,
      }}>
        Carga existencia sin proveedor ni orden de compra, para el conteo con el
        que arranca el sistema. No genera ninguna cuenta por pagar.
      </div>

      {recuperado && (
        <div style={{
          padding: '10px 12px', borderRadius: 8, background: 'var(--warn-bg)',
          border: '1px solid var(--warn)', fontSize: 12.5, color: 'var(--text)',
          lineHeight: 1.5, display: 'flex', alignItems: 'center',
          justifyContent: 'space-between', gap: 12,
        }}>
          <span>
            Recuperamos el conteo que dejaste sin cargar. Revísalo antes de guardar:
            nada de esto ha entrado al inventario todavía.
          </span>
          <Button variant="ghost" size="sm" onClick={empezarDeCero}>Empezar de cero</Button>
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
        <Field label="Almacén donde está" required>
          <Select
            style={{ width: '100%' }}
            value={almacenActivo}
            onChange={setWarehouseId}
            options={warehouses.filter(w => w.active).map(w => ({
              value: w.id, label: w.name, hint: w.isDefault ? 'Principal' : undefined,
            }))}
            placeholder="Elegir almacén"
          />
        </Field>
        <Field label="Fecha del conteo">
          <input style={inputStyle} type="date" value={receivedAt}
            onChange={e => setReceivedAt(e.target.value)} />
        </Field>
      </div>

      <div>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
          <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.07em', textTransform: 'uppercase', color: 'var(--muted)' }}>
            Conteo
          </div>
          <Button variant="ghost" size="sm" onClick={addLine}>+ Añadir producto</Button>
        </div>

        <div style={{ border: '1px solid var(--border)', borderRadius: 8, overflow: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 620 }}>
            <thead>
              <tr style={{ background: 'var(--surface-2)' }}>
                <th style={{ ...thEntry, textAlign: 'left', minWidth: 200 }}>Producto</th>
                <th style={{ ...thEntry, textAlign: 'right', width: 92 }}>Cantidad</th>
                <th style={{ ...thEntry, textAlign: 'center', width: 56 }}>Unidad</th>
                <th style={{ ...thEntry, textAlign: 'right', width: 110 }}>Costo unit.</th>
                <th style={{ ...thEntry, textAlign: 'right', width: 110 }}>Total línea</th>
                <th style={{ width: 32, borderBottom: '1px solid var(--border)' }} />
              </tr>
            </thead>
            <tbody>
              {lines.map(l => {
                const p = productMap[l.productId]
                const subtotal = lineaValida(l) && !sinCosto(l) ? num(l.quantity) * num(l.unitCost) : 0
                return (
                  <tr key={l.id} style={{ borderBottom: '1px solid var(--line)' }}>
                    <td style={tdEntry}>
                      <Select
                        style={{ width: '100%' }}
                        value={l.productId}
                        onChange={v => updateLine(l.id, 'productId', v)}
                        options={products
                          .filter(op => op.id === l.productId || !yaPuestos.has(op.id))
                          .map(op => ({ value: op.id, label: op.name, hint: op.sku ?? undefined }))}
                        placeholder="Elegir producto"
                      />
                    </td>
                    <td style={tdEntry}>
                      <input style={{ ...inputStyle, textAlign: 'right' }} type="number" min={0} step="any"
                        value={l.quantity} onChange={e => updateLine(l.id, 'quantity', e.target.value)}
                        placeholder="0" aria-label="Cantidad" />
                    </td>
                    <td style={{ ...tdEntry, textAlign: 'center', fontSize: 12, color: 'var(--muted)' }}>
                      {p?.unitOfMeasure ?? '—'}
                    </td>
                    <td style={tdEntry}>
                      <input style={{ ...inputStyle, textAlign: 'right' }} type="number" min={0} step="any"
                        value={l.unitCost} onChange={e => updateLine(l.id, 'unitCost', e.target.value)}
                        placeholder="0" aria-label="Costo unitario" />
                    </td>
                    <td style={{ ...tdEntry, textAlign: 'right', fontSize: 12.5, fontWeight: 600 }}>
                      {subtotal > 0
                        ? formatCOP(subtotal)
                        : (lineaValida(l) && sinCosto(l)
                            ? <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--warn)' }}>Pendiente</span>
                            : '—')}
                    </td>
                    <td style={{ ...tdEntry, textAlign: 'center' }}>
                      <button onClick={() => removeLine(l.id)} disabled={lines.length === 1}
                        aria-label="Quitar línea"
                        style={{
                          background: 'none', border: 'none', color: 'var(--neg)', fontSize: 15,
                          cursor: lines.length === 1 ? 'not-allowed' : 'pointer',
                          opacity: lines.length === 1 ? 0.3 : 1, lineHeight: 1,
                        }}>×</button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
            <tfoot>
              <tr style={{ background: 'var(--surface-2)' }}>
                <td colSpan={4} style={{ ...tdEntry, textAlign: 'right', fontSize: 11.5, fontWeight: 700, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  Valor del inventario cargado
                  {pendientes > 0 && (
                    <span style={{ textTransform: 'none', letterSpacing: 0, fontWeight: 500, color: 'var(--warn)' }}>
                      {' · '}{pendientes} sin costo, no suma
                    </span>
                  )}
                </td>
                <td style={{ ...tdEntry, textAlign: 'right', fontSize: 14, fontWeight: 700 }}>{formatCOP(total)}</td>
                <td />
              </tr>
            </tfoot>
          </table>
        </div>

        <div style={{ fontSize: 11.5, color: 'var(--muted)', marginTop: 8, lineHeight: 1.5 }}>
          Del costo salen el margen de cada venta y el orden FIFO de los lotes. Se
          propone el último costo conocido del producto, si lo hay. Puedes dejarlo
          vacío si todavía no tienes la factura: la mercancía entra igual y el lote
          queda esperando su costo, que pones después desde Inventario.
        </div>
      </div>

      <Field label="Nota" note="Queda en todos los movimientos de esta carga.">
        <textarea style={{ ...inputStyle, minHeight: 56, resize: 'vertical' }}
          placeholder="Ej: conteo físico de apertura"
          value={notes} onChange={e => setNotes(e.target.value)} />
      </Field>

      <DrawerFooter onClose={closeDrawer} saveLabel="Cargar inventario" cancelLabel="Cancelar"
        drawerType="inventoryEntry" onSave={handleSave} />
    </div>
  )
}

// ── Purchase Order Form ────────────────────────────────────────────────────

interface POLine {
  id: number
  productId: string
  quantity: string
  unitCost: string
  taxRate: string
  discount: string
}

const STATUS_LABEL: Record<string, string> = {
  DRAFT: 'Borrador', CONFIRMED: 'Confirmada', RECEIVED: 'Recibida', CANCELLED: 'Cancelada',
}

function POForm() {
  const { closeDrawer } = useAppStore()
  const qc = useQueryClient()

  const nextWeek = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10)

  const [supplierId, setSupplierId] = useState('')
  const [expectedDelivery, setExpectedDelivery] = useState(nextWeek)
  const [warehouseId, setWarehouseId] = useState('')
  const [paymentTerms, setPaymentTerms] = useState('30 días')
  const [notes, setNotes] = useState('')
  const [lines, setLines] = useState<POLine[]>([
    { id: 1, productId: '', quantity: '', unitCost: '', taxRate: '0', discount: '0' },
  ])
  const [saving, setSaving] = useState(false)

  const { data: suppliers = [] } = useQuery({ queryKey: ['suppliers'], queryFn: supplierApi.listAll })
  const { data: productsPage } = useQuery({ queryKey: ['products'], queryFn: () => productApi.listAll(0, 200) })
  const products = productsPage?.content ?? []
  const productMap = Object.fromEntries(products.map((p) => [p.id, p]))
  const { data: warehousesPO = [] } = useQuery({ queryKey: ['warehouses'], queryFn: warehouseApi.listAll })

  function updateLine(id: number, field: keyof Omit<POLine, 'id'>, value: string) {
    setLines((ls) => ls.map((l) => (l.id === id ? { ...l, [field]: value } : l)))
  }

  function addLine() {
    setLines((ls) => [...ls, { id: Date.now(), productId: '', quantity: '', unitCost: '', taxRate: '0', discount: '0' }])
  }

  function removeLine(id: number) {
    setLines((ls) => ls.filter((l) => l.id !== id))
  }

  const validLines = lines.filter(
    (l) => l.productId && parseFloat(l.quantity) > 0 && parseFloat(l.unitCost) >= 0,
  )

  function calcLine(l: POLine) {
    const qty = parseFloat(l.quantity || '0')
    const cost = parseFloat(l.unitCost || '0')
    const disc = parseFloat(l.discount || '0')
    const iva = parseFloat(l.taxRate || '0')
    const net = qty * cost * (1 - disc / 100)
    const tax = net * iva / 100
    return { net, tax, lineTotal: net + tax }
  }

  const subtotal = validLines.reduce((s, l) => s + calcLine(l).net, 0)
  const totalTax = validLines.reduce((s, l) => s + calcLine(l).tax, 0)
  const total = subtotal + totalTax

  async function buildAndCreate() {
    if (!supplierId) throw new Error('Selecciona un proveedor')
    if (!warehouseId) throw new Error('Selecciona el almacén donde se recibirán los productos')
    if (validLines.length === 0) throw new Error('Agrega al menos un producto válido')
    return purchaseOrderApi.create({
      supplierId,
      expectedDelivery: expectedDelivery || null,
      warehouse: null,
      warehouseId: warehouseId || null,
      paymentTerms: paymentTerms || null,
      notes: notes || null,
      lines: validLines.map((l) => ({
        productId: l.productId,
        quantity: parseFloat(l.quantity),
        unitCost: parseFloat(l.unitCost),
        taxRate: parseFloat(l.taxRate || '0'),
        discount: parseFloat(l.discount || '0'),
      })),
    })
  }

  async function handleAction(action: 'draft' | 'confirm' | 'receive') {
    setSaving(true)
    try {
      const po = await buildAndCreate()
      if (action === 'confirm') await purchaseOrderApi.confirm(po.id)
      await qc.invalidateQueries({ queryKey: ['purchase-orders'] })
      await qc.invalidateQueries({ queryKey: ['stock'] })
      await qc.invalidateQueries({ queryKey: ['movements'] })
      closeDrawer()
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ??
        (err instanceof Error ? err.message : 'Error al guardar la orden')
      toast(msg, 'error')
    } finally {
      setSaving(false)
    }
  }

  const poThStyle: React.CSSProperties = {
    fontSize: 10.5, fontWeight: 700, letterSpacing: '0.06em',
    textTransform: 'uppercase', color: 'var(--muted)',
    padding: '8px 10px 8px',
    borderBottom: '1px solid var(--border)',
    whiteSpace: 'nowrap',
  }
  const poTdStyle: React.CSSProperties = { padding: '6px 8px', verticalAlign: 'middle' }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20, paddingBottom: 24 }}>
      {/* Header fields */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
        <Field label="Proveedor">
          <select style={selectStyle} value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
            <option value="">— Seleccionar proveedor</option>
            {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </Field>
        <Field label="OC Nº">
          <input style={{ ...inputStyle, color: 'var(--muted)', background: 'var(--bg)' }}
            value="Auto-generado" readOnly />
        </Field>
        <Field label="Entrega prevista">
          <input style={inputStyle} type="date" value={expectedDelivery}
            onChange={(e) => setExpectedDelivery(e.target.value)} />
        </Field>
        <Field label="Almacén de recepción" required>
          <select style={{ ...selectStyle, borderColor: !warehouseId ? 'color-mix(in srgb, var(--warn) 60%, transparent)' : undefined }} value={warehouseId} onChange={(e) => setWarehouseId(e.target.value)}>
            <option value="">— Seleccionar almacén *</option>
            {warehousesPO.map(w => (
              <option key={w.id} value={w.id}>
                {w.name}{w.capacity ? ` (${w.capacity} ${w.capacityUnit})` : ''}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Condiciones de pago">
          <select style={selectStyle} value={paymentTerms} onChange={(e) => setPaymentTerms(e.target.value)}>
            <option>Contado</option>
            <option>30 días</option>
            <option>60 días</option>
            <option>90 días</option>
          </select>
        </Field>
        <Field label="Estado de la orden">
          <input style={{ ...inputStyle, color: 'var(--muted)', background: 'var(--bg)' }}
            value={STATUS_LABEL['DRAFT']} readOnly />
        </Field>
      </div>

      {/* Lines table */}
      <div>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
          <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.07em', textTransform: 'uppercase', color: 'var(--muted)' }}>
            Listado de productos
          </div>
          <Button variant="ghost" size="sm" onClick={addLine}>+ Añadir producto</Button>
        </div>

        <div style={{ border: '1px solid var(--border)', borderRadius: 8, overflow: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 640 }}>
            <thead>
              <tr style={{ background: 'var(--surface-2)' }}>
                <th style={{ ...poThStyle, textAlign: 'left', minWidth: 160 }}>Producto</th>
                <th style={{ ...poThStyle, textAlign: 'right', width: 80 }}>Cantidad</th>
                <th style={{ ...poThStyle, textAlign: 'center', width: 56 }}>Unidad</th>
                <th style={{ ...poThStyle, textAlign: 'right', width: 100 }}>Costo unit.</th>
                <th style={{ ...poThStyle, textAlign: 'center', width: 68 }}>IVA %</th>
                <th style={{ ...poThStyle, textAlign: 'center', width: 72 }}>Desc. %</th>
                <th style={{ ...poThStyle, textAlign: 'right', width: 100 }}>Total línea</th>
                <th style={{ width: 32 }} />
              </tr>
            </thead>
            <tbody>
              {lines.map((line, i) => {
                const product = productMap[line.productId]
                const { lineTotal } = calcLine(line)
                const unitLabel = product?.unitOfMeasure === 'KG' ? 'kg'
                  : product?.unitOfMeasure === 'LB' ? 'lb'
                  : product?.unitOfMeasure === 'UNIT' ? 'ud'
                  : product?.unitOfMeasure === 'PACKAGE' ? 'pkg'
                  : product?.unitOfMeasure === 'LITER' ? 'L' : '—'
                return (
                  <tr key={line.id} style={{ borderTop: i > 0 ? '1px solid var(--border)' : undefined }}>
                    <td style={poTdStyle}>
                      <select style={{ ...selectStyle, fontSize: 12, minWidth: 140 }} value={line.productId}
                        onChange={(e) => updateLine(line.id, 'productId', e.target.value)}>
                        <option value="">— Producto</option>
                        {products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                      </select>
                    </td>
                    <td style={poTdStyle}>
                      <input style={{ ...inputStyle, fontSize: 12, textAlign: 'right', padding: '6px 8px' }}
                        type="number" placeholder="0" min="0" step="0.001"
                        value={line.quantity}
                        onChange={(e) => updateLine(line.id, 'quantity', e.target.value)} />
                    </td>
                    <td style={{ ...poTdStyle, textAlign: 'center', fontSize: 12, color: 'var(--muted)', fontWeight: 600 }}>
                      {unitLabel}
                    </td>
                    <td style={poTdStyle}>
                      <input style={{ ...inputStyle, fontSize: 12, textAlign: 'right', padding: '6px 8px' }}
                        type="number" placeholder="0" min="0" step="1"
                        value={line.unitCost}
                        onChange={(e) => updateLine(line.id, 'unitCost', e.target.value)} />
                    </td>
                    <td style={poTdStyle}>
                      <input style={{ ...inputStyle, fontSize: 12, textAlign: 'center', padding: '6px 8px' }}
                        type="number" placeholder="0" min="0" max="100"
                        value={line.taxRate}
                        onChange={(e) => updateLine(line.id, 'taxRate', e.target.value)} />
                    </td>
                    <td style={poTdStyle}>
                      <input style={{ ...inputStyle, fontSize: 12, textAlign: 'center', padding: '6px 8px' }}
                        type="number" placeholder="0" min="0" max="100"
                        value={line.discount}
                        onChange={(e) => updateLine(line.id, 'discount', e.target.value)} />
                    </td>
                    <td style={{ ...poTdStyle, textAlign: 'right', fontSize: 13, fontWeight: 600, whiteSpace: 'nowrap' }}>
                      {lineTotal > 0 ? formatCOP(lineTotal) : '—'}
                    </td>
                    <td style={{ ...poTdStyle, textAlign: 'center' }}>
                      {lines.length > 1 && (
                        <button onClick={() => removeLine(line.id)}
                          style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--muted)', fontSize: 18, lineHeight: 1, padding: 2 }}
                          title="Eliminar">×</button>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Info banner */}
      <div style={{
        background: 'color-mix(in srgb, var(--pos) 10%, transparent)',
        border: '1px solid color-mix(in srgb, var(--pos) 25%, transparent)',
        borderRadius: 8, padding: '10px 14px',
        fontSize: 12.5, color: 'var(--pos)', display: 'flex', alignItems: 'center', gap: 8,
      }}>
        <span style={{ fontSize: 15 }}>✓</span>
        Recibir productos crea movimientos de entrada de inventario automáticamente.
      </div>

      {/* Notes + Summary */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 220px', gap: 16, alignItems: 'start' }}>
        <div>
          <Field label="Notas">
            <textarea style={{ ...inputStyle, minHeight: 80, resize: 'vertical' }}
              placeholder="—" value={notes} onChange={(e) => setNotes(e.target.value)} />
          </Field>
        </div>

        <div style={{
          background: 'var(--surface-2)', border: '1px solid var(--border)',
          borderRadius: 10, padding: '14px 16px', fontSize: 13,
        }}>
          <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--muted)', marginBottom: 10 }}>
            Resumen
          </div>
          {[
            ['Subtotal', formatCOP(subtotal)],
            ['IVA', formatCOP(totalTax)],
          ].map(([label, value]) => (
            <div key={label} style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6, color: 'var(--text-2)', fontSize: 12.5 }}>
              <span>{label}</span><span>{value}</span>
            </div>
          ))}
          <div style={{ height: 1, background: 'var(--border)', margin: '10px 0' }} />
          <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700, fontSize: 14, marginBottom: 8 }}>
            <span>Total</span><span>{formatCOP(total)}</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--neg)', fontWeight: 600, fontSize: 12 }}>
            <span>Saldo pendiente</span><span>{formatCOP(total)}</span>
          </div>
        </div>
      </div>

      {/* Action buttons */}
      <div style={{
        display: 'flex', gap: 8, justifyContent: 'flex-end', paddingTop: 16,
        borderTop: '1px solid var(--border)', marginTop: 8,
      }}>
        <Button variant="ghost" onClick={closeDrawer} disabled={saving}>Cancelar</Button>
        <Button variant="ghost" loading={saving} onClick={() => handleAction('draft')}>Guardar borrador</Button>
        <Button variant="primary" loading={saving} onClick={() => handleAction('confirm')}>Confirmar orden</Button>
      </div>
    </div>
  )
}

// ── Sale Form ────────────────────────────────────────────────────────────────

function SaleForm() {
  const { lang, closeDrawer } = useAppStore()
  const t = translations[lang]
  const [lines, setLines] = useState([{ id: 1 }])

  return (
    <>
      <FormSection title={t.sec_general}>
        <Field label={t.f_customer}>
          <input style={inputStyle} type="text" placeholder="Restaurante Mar y Sol" />
        </Field>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          <Field label={t.f_sale_date}>
            <input style={inputStyle} type="date" defaultValue={new Date().toISOString().slice(0, 10)} />
          </Field>
          <Field label={t.f_payment_method}>
            <select style={selectStyle}>
              <option>Transferencia</option>
              <option>Efectivo</option>
              <option>Tarjeta</option>
            </select>
          </Field>
        </div>
      </FormSection>
      <FormSection title="Productos">
        <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1fr', gap: 8, marginBottom: 4 }}>
          <div style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--muted)' }}>{t.f_product}</div>
          <div style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--muted)' }}>{t.f_qty}</div>
          <div style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--muted)' }}>{t.f_unit_price}</div>
        </div>
        {lines.map((line) => (
          <div key={line.id} style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1fr', gap: 8 }}>
            <input style={inputStyle} type="text" placeholder="Nombre del producto" />
            <input style={inputStyle} type="number" placeholder="0.0" />
            <input style={inputStyle} type="number" placeholder="0" />
          </div>
        ))}
        <Button variant="dashed" size="sm" onClick={() => setLines((l) => [...l, { id: Date.now() }])} style={{ marginTop: 4 }}>
          + {t.btn_add_line}
        </Button>
      </FormSection>
      <DrawerFooter onClose={closeDrawer} saveLabel={t.btn_save} cancelLabel={t.btn_cancel} drawerType="sale" />
    </>
  )
}

// ── Invoice Form ──────────────────────────────────────────────────────────────

function InvoiceForm() {
  const { lang, closeDrawer } = useAppStore()
  const t = translations[lang]
  const today = new Date().toISOString().slice(0, 10)
  const due = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10)

  return (
    <>
      <FormSection title={t.sec_general}>
        <Field label={t.f_customer}>
          <input style={inputStyle} type="text" placeholder="Hotel Playa Grande" />
        </Field>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          <Field label={t.f_issue_date}>
            <input style={inputStyle} type="date" defaultValue={today} />
          </Field>
          <Field label={t.f_due_date}>
            <input style={inputStyle} type="date" defaultValue={due} />
          </Field>
        </div>
      </FormSection>
      <FormSection title="Ítems">
        <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1fr', gap: 8, marginBottom: 4 }}>
          <div style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--muted)' }}>{t.th_description}</div>
          <div style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--muted)' }}>{t.f_qty}</div>
          <div style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--muted)' }}>{t.f_amount}</div>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1fr', gap: 8 }}>
          <input style={inputStyle} type="text" placeholder="Producto o servicio" />
          <input style={inputStyle} type="number" placeholder="1" />
          <input style={inputStyle} type="number" placeholder="0" />
        </div>
      </FormSection>
      <DrawerFooter onClose={closeDrawer} saveLabel={t.btn_save} cancelLabel={t.btn_cancel} drawerType="invoice" />
    </>
  )
}

// ── Expense Form ──────────────────────────────────────────────────────────────

function ExpenseForm() {
  const { lang, closeDrawer } = useAppStore()
  const t = translations[lang]

  return (
    <>
      <FormSection title={t.sec_general}>
        <Field label={t.f_date}>
          <input style={inputStyle} type="date" defaultValue={new Date().toISOString().slice(0, 10)} />
        </Field>
        <Field label={t.ef_category}>
          <select style={selectStyle}>
            <option>{t.ecat_payroll}</option>
            <option>{t.ecat_supplies}</option>
            <option>{t.ecat_utilities}</option>
            <option>{t.ecat_rent}</option>
            <option>{t.ecat_logistics}</option>
            <option>{t.ecat_maintenance}</option>
            <option>{t.ecat_other}</option>
          </select>
        </Field>
        <Field label={t.f_vendor}>
          <input style={inputStyle} type="text" placeholder="TransFrio S.L." />
        </Field>
        <Field label={t.th_description}>
          <input style={inputStyle} type="text" placeholder="Descripción..." />
        </Field>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          <Field label={t.f_amount}>
            <input style={inputStyle} type="number" placeholder="0" />
          </Field>
          <Field label={t.f_payment_method}>
            <select style={selectStyle}>
              <option>Transferencia</option>
              <option>Efectivo</option>
              <option>Tarjeta</option>
              <option>Débito automático</option>
            </select>
          </Field>
        </div>
        <Field label={t.f_notes}>
          <textarea style={{ ...inputStyle, minHeight: 60, resize: 'vertical' }} placeholder="Opcional..." />
        </Field>
      </FormSection>
      <DrawerFooter onClose={closeDrawer} saveLabel={t.btn_save} cancelLabel={t.btn_cancel} drawerType="expense" />
    </>
  )
}

// ── Open Register Form ─────────────────────────────────────────────────────────

function OpenRegisterForm() {
  const { lang, closeDrawer } = useAppStore()
  const t = translations[lang]
  const queryClient = useQueryClient()
  const [openingBalance, setOpeningBalance] = useState('')
  const [notes, setNotes] = useState('')

  const openMutation = useMutation({
    mutationFn: () => cashSessionApi.open({
      openingBalance: openingBalance ? parseFloat(openingBalance) : 0,
      notes: notes || undefined,
    }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['cash-session'] })
      toast('Caja abierta', 'success')
      closeDrawer()
    },
    onError: (err: unknown) => {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message ?? 'Error al abrir caja'
      toast(msg, 'error')
    },
  })

  return (
    <>
      <div style={{
        background: 'color-mix(in srgb, var(--pos) 8%, transparent)',
        border: '1px solid color-mix(in srgb, var(--pos) 25%, transparent)',
        borderRadius: 10, padding: '14px 16px', marginBottom: 24,
      }}>
        <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--pos)', marginBottom: 3 }}>Nueva sesión de caja</div>
        <div style={{ fontSize: 12, color: 'var(--muted)' }}>
          Ingresa el dinero con el que abres la caja (efectivo físico).
        </div>
      </div>
      <FormSection title={t.sec_general}>
        <Field label="Base de apertura (COP)">
          <input
            style={inputStyle}
            type="number"
            placeholder="0"
            value={openingBalance}
            onChange={(e) => setOpeningBalance(e.target.value)}
            min={0}
            step={1000}
          />
        </Field>
        <Field label={t.cr_notes}>
          <textarea
            style={{ ...inputStyle, minHeight: 72, resize: 'vertical' }}
            placeholder="Observaciones de apertura…"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </Field>
      </FormSection>
      <DrawerFooter
        onClose={closeDrawer}
        saveLabel="Abrir caja"
        cancelLabel={t.btn_cancel}
        onSave={async () => { await openMutation.mutateAsync() }}
      />
    </>
  )
}

// ── Close Register Form ────────────────────────────────────────────────────────

function CloseRegisterForm() {
  const { lang, closeDrawer } = useAppStore()
  const t = translations[lang]
  const queryClient = useQueryClient()
  const [counted, setCounted] = useState('')
  const [notes, setNotes] = useState('')

  const { data: session } = useQuery({
    queryKey: ['cash-session'],
    queryFn: cashSessionApi.getCurrent,
    retry: false,
  })

  const closeMutation = useMutation({
    mutationFn: () => {
      if (!session) throw new Error('No hay sesión activa')
      return cashSessionApi.close(session.sessionId, {
        countedBalance: parseFloat(counted),
        notes: notes || undefined,
      })
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['cash-session'] })
      queryClient.invalidateQueries({ queryKey: ['accounts-payable'] })
      toast('Caja cerrada', 'info')
      closeDrawer()
    },
    onError: (err: unknown) => {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message ?? 'Error al cerrar caja'
      toast(msg, 'error')
    },
  })

  const expected = session?.expectedBalance ?? session?.openingAmount ?? 0
  const numCounted = counted ? parseFloat(counted) : null
  const diff = numCounted !== null ? numCounted - expected : null

  return (
    <>
      <div style={{
        background: 'var(--warn-bg)', border: '1px solid color-mix(in srgb, var(--warn) 30%, transparent)',
        borderRadius: 10, padding: '14px 16px', marginBottom: 24,
      }}>
        <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--warn)', marginBottom: 4 }}>
          {session?.sessionNumber ?? 'Sesión activa'}
        </div>
        <div style={{ fontSize: 12, color: 'var(--muted)' }}>
          Abierta por {session?.openedByName ?? '—'} · Base: {formatCOP(session?.openingAmount ?? 0)}
        </div>
      </div>
      <FormSection title={t.sec_general}>
        <Field label={t.cr_expected}>
          <input
            style={{ ...inputStyle, background: 'var(--bg)', color: 'var(--muted)', cursor: 'not-allowed' }}
            type="text"
            value={formatCOP(expected)}
            readOnly
          />
        </Field>
        <Field label={t.cr_counted}>
          <input
            style={inputStyle}
            type="number"
            placeholder="0"
            value={counted}
            onChange={(e) => setCounted(e.target.value)}
            min={0}
            step={1000}
          />
        </Field>
        {diff !== null && (
          <Field label={t.cr_difference}>
            <input
              style={{ ...inputStyle, background: 'var(--bg)', color: diff >= 0 ? 'var(--pos)' : 'var(--neg)', fontWeight: 600, cursor: 'not-allowed' }}
              type="text"
              value={`${diff >= 0 ? '+' : '−'}${formatCOP(Math.abs(diff))}`}
              readOnly
            />
          </Field>
        )}
        <Field label={t.cr_notes}>
          <textarea
            style={{ ...inputStyle, minHeight: 72, resize: 'vertical' }}
            placeholder="Observaciones de cierre…"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </Field>
      </FormSection>
      <DrawerFooter
        onClose={closeDrawer}
        saveLabel={t.btn_close_register}
        cancelLabel={t.btn_cancel}
        danger
        onSave={async () => { await closeMutation.mutateAsync() }}
      />
    </>
  )
}

// ── Drawer Footer ──────────────────────────────────────────────────────────────

const drawerToastMessages: Record<string, string> = {
  product:       'Producto creado',
  supplier:      'Proveedor guardado',
  po:            'Recepción registrada — stock actualizado',
  inventoryEntry: 'Inventario cargado — stock actualizado',
  sale:          'Venta registrada',
  invoice:       'Factura generada',
  expense:       'Gasto registrado',
  openRegister:  'Caja abierta',
  closeRegister: 'Caja cerrada',
}

function DrawerFooter({ onClose, saveLabel, cancelLabel, danger, drawerType, onSave }: {
  onClose: () => void
  saveLabel: string
  cancelLabel: string
  danger?: boolean
  drawerType?: string
  onSave?: () => Promise<void>
}) {
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)

  async function handleSave() {
    setSaving(true)
    try {
      if (onSave) {
        await onSave()
      } else {
        await new Promise((res) => setTimeout(res, 1200))
      }
      setSaving(false)
      setSaved(true)
      toast(drawerToastMessages[drawerType ?? ''] ?? 'Guardado', danger ? 'info' : 'success')
      setTimeout(() => {
        setSaved(false)
        onClose()
      }, 900)
    } catch (err: unknown) {
      setSaving(false)
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ??
        (err instanceof Error ? err.message : 'Ocurrió un error')
      toast(msg, 'error')
    }
  }

  return (
    <div style={{
      display: 'flex', gap: 10, justifyContent: 'flex-end',
      paddingTop: 16, borderTop: '1px solid var(--border)',
      marginTop: 8, marginBottom: 22,
    }}>
      <Button variant="ghost" onClick={onClose} disabled={saving}>{cancelLabel}</Button>
      <Button variant={danger ? 'danger' : 'primary'} loading={saving} success={saved} onClick={handleSave}>
        {saveLabel}
      </Button>
    </div>
  )
}

// ── Drawer shell ───────────────────────────────────────────────────────────────

const drawerTitleKeys: Record<string, 'btn_new_product' | 'btn_new_entry' | 'btn_new_po' | 'btn_new_sale' | 'btn_new_invoice' | 'btn_new_expense' | 'btn_close_register' | 'btn_open_register' | 'btn_new_supplier'> = {
  product:       'btn_new_product',
  supplier:      'btn_new_supplier',
  po:            'btn_new_po',
  inventoryEntry: 'btn_new_entry',
  sale:          'btn_new_sale',
  invoice:       'btn_new_invoice',
  expense:       'btn_new_expense',
  openRegister:  'btn_open_register',
  closeRegister: 'btn_close_register',
}

export function Drawer() {
  const { drawerType, closeDrawer, lang } = useAppStore()
  const t = translations[lang]

  if (!drawerType) return null

  const titleKey = drawerTitleKeys[drawerType]

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 200 }}>
      <div onClick={closeDrawer}
        style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.45)', animation: 'overlayIn 0.2s ease' }} />

      <div style={{
        position: 'absolute', top: 0, right: 0, bottom: 0,
        width: drawerType === 'po' || drawerType === 'inventoryEntry' ? 860 : 520,
        background: 'var(--surface)',
        boxShadow: 'var(--shadow)',
        display: 'flex', flexDirection: 'column',
        animation: 'slideIn 0.22s cubic-bezier(0.4,0,0.2,1)',
        overflow: 'hidden',
      }}>
        <div style={{
          display: 'flex', alignItems: 'center',
          padding: '18px 22px', borderBottom: '1px solid var(--border)',
          gap: 12, flexShrink: 0,
        }}>
          <div style={{ flex: 1, fontSize: 15, fontWeight: 700, color: 'var(--text)' }}>
            {t[titleKey]}
          </div>
          <Button variant="ghost" className="btn-icon-sm" onClick={closeDrawer} title="Cerrar">
            <XIcon />
          </Button>
        </div>

        <div style={{ flex: 1, overflowY: 'auto', padding: '22px 22px 0' }}>
          {drawerType === 'product'       && <ProductForm />}
          {drawerType === 'supplier'      && <SupplierForm />}
          {drawerType === 'po'            && <POForm />}
          {drawerType === 'inventoryEntry' && <InventoryEntryForm />}
          {drawerType === 'sale'          && <SaleForm />}
          {drawerType === 'invoice'       && <InvoiceForm />}
          {drawerType === 'expense'       && <ExpenseForm />}
          {drawerType === 'openRegister'  && <OpenRegisterForm />}
          {drawerType === 'closeRegister' && <CloseRegisterForm />}
        </div>
      </div>
    </div>
  )
}
