import React, { useEffect } from 'react'

/* ============================================================================
   Piezas del shell móvil.

   QUÉ NO ESTÁ AQUÍ, A PROPÓSITO
   Tarjetas, chips de estado, botones, cifras destacadas y desplegables salen
   de `shared/helpers.tsx` — los mismos que usa el escritorio. Aquí viven solo
   las piezas que el kit no tiene porque no tienen sentido en escritorio:
   el contenedor de pantalla angosta, la fila táctil de lista y la hoja que
   sube desde abajo.
   ========================================================================== */

/** Alto de la barra de navegación inferior, sin contar el área segura. */
export const NAV_HEIGHT = 58

/**
 * Contenedor de pantalla móvil.
 *
 * El de escritorio es `24px 26px 40px`. A 390 px esos 26 px laterales se
 * comen la línea de texto, y los 40 px de abajo no alcanzan para librar la
 * barra de navegación: el último elemento de la lista queda debajo de ella.
 */
export function Screen({ children }: { children: React.ReactNode }) {
  return (
    <div style={{
      padding: `16px 14px calc(${NAV_HEIGHT + 24}px + env(safe-area-inset-bottom))`,
      display: 'flex',
      flexDirection: 'column',
      gap: 14,
      animation: 'fadeUp 0.25s ease',
    }}>
      {children}
    </div>
  )
}

/** Título de bloque fuera de una tarjeta. */
export function SectionTitle({ children, action }: { children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', padding: '2px 2px 0' }}>
      <span style={{ fontSize: 12, fontWeight: 700, letterSpacing: '0.04em', textTransform: 'uppercase', color: 'var(--muted)' }}>
        {children}
      </span>
      {action}
    </div>
  )
}

/**
 * Fila de lista táctil.
 *
 * El alto mínimo de 56 px no es decorativo: por debajo de ~44 px el dedo
 * falla y se abre la fila de al lado.
 *
 * `divider` lo decide quien la usa (`divider={i > 0}`) porque con estilos
 * en línea no existe `:not(:first-child)`.
 */
export function Row({
  title, sub, value, valueSub, right, onClick, divider = true,
}: {
  title: React.ReactNode
  sub?: React.ReactNode
  value?: React.ReactNode
  valueSub?: React.ReactNode
  right?: React.ReactNode
  onClick?: () => void
  divider?: boolean
}) {
  const Tag = onClick ? 'button' : 'div'
  return (
    <Tag
      onClick={onClick}
      style={{
        width: '100%',
        minHeight: 56,
        display: 'flex',
        alignItems: 'center',
        gap: 12,
        padding: '12px 16px',
        textAlign: 'left',
        background: 'transparent',
        border: 'none',
        borderTop: divider ? '1px solid var(--line)' : 'none',
        color: 'inherit',
        font: 'inherit',
        cursor: onClick ? 'pointer' : 'default',
        WebkitTapHighlightColor: 'transparent',
      }}
    >
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 14.5, fontWeight: 600, color: 'var(--text)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {title}
        </div>
        {sub && (
          <div style={{ fontSize: 12.5, color: 'var(--muted)', marginTop: 3, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {sub}
          </div>
        )}
      </div>
      {(value !== undefined || valueSub !== undefined) && (
        <div style={{ textAlign: 'right', flexShrink: 0 }}>
          {value !== undefined && (
            <div style={{ fontSize: 14.5, fontWeight: 700, color: 'var(--text)', fontVariantNumeric: 'tabular-nums' }}>
              {value}
            </div>
          )}
          {valueSub !== undefined && (
            <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 3 }}>{valueSub}</div>
          )}
        </div>
      )}
      {right}
    </Tag>
  )
}

/**
 * Hoja que sube desde abajo, para los formularios.
 *
 * Bloquea el scroll del fondo mientras está abierta: sin eso, arrastrar
 * dentro de la hoja mueve la lista de atrás y se pierde la posición.
 */
export function Sheet({
  title, onClose, children, footer,
}: {
  title: string
  onClose: () => void
  children: React.ReactNode
  footer?: React.ReactNode
}) {
  useEffect(() => {
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = previous }
  }, [])

  // Escapar cierra, igual que el panel de escritorio.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      style={{ position: 'fixed', inset: 0, zIndex: 60, display: 'flex', flexDirection: 'column', justifyContent: 'flex-end' }}
    >
      <div
        onClick={onClose}
        style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.42)', animation: 'overlayIn 0.2s ease' }}
      />
      <div style={{
        position: 'relative',
        background: 'var(--surface)',
        borderRadius: '18px 18px 0 0',
        borderTop: '1px solid var(--border)',
        boxShadow: 'var(--shadow)',
        maxHeight: '92vh',
        display: 'flex',
        flexDirection: 'column',
        animation: 'sheetUp 0.26s cubic-bezier(0.22, 1, 0.36, 1)',
      }}>
        <div style={{
          display: 'flex', alignItems: 'center', gap: 12,
          padding: '14px 16px 12px', borderBottom: '1px solid var(--line)', flexShrink: 0,
        }}>
          <span style={{ fontSize: 15, fontWeight: 700, color: 'var(--text)', flex: 1 }}>{title}</span>
          <button
            onClick={onClose}
            aria-label="Cerrar"
            style={{
              width: 34, height: 34, borderRadius: 10, border: '1px solid var(--border)',
              background: 'var(--bg)', color: 'var(--text-2)', cursor: 'pointer',
              display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
            }}
          >
            <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
              <path d="M4 4l8 8M12 4l-8 8" />
            </svg>
          </button>
        </div>

        {/* minHeight:0 deja que este bloque se encoja; sin eso un formulario
            largo empuja el pie de la hoja fuera de la pantalla. */}
        <div style={{ padding: 16, overflowY: 'auto', minHeight: 0, display: 'flex', flexDirection: 'column', gap: 14 }}>
          {children}
        </div>

        {footer && (
          <div style={{
            padding: `12px 16px calc(14px + env(safe-area-inset-bottom))`,
            borderTop: '1px solid var(--line)', flexShrink: 0,
          }}>
            {footer}
          </div>
        )}
      </div>
    </div>
  )
}

/** Campo con etiqueta. */
export function Field({ label, children, note }: { label: string; children: React.ReactNode; note?: string }) {
  return (
    <div>
      <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, color: 'var(--text-2)', marginBottom: 6 }}>
        {label}
      </label>
      {children}
      {note && <div style={{ fontSize: 11.5, color: 'var(--muted)', marginTop: 5 }}>{note}</div>}
    </div>
  )
}

/**
 * Entrada de texto del shell móvil.
 *
 * Los 16 px de fuente son obligatorios: Safari en iOS hace zoom automático
 * sobre cualquier campo con letra menor, y al salir del campo la página queda
 * desplazada.
 */
export const inputStyle: React.CSSProperties = {
  width: '100%',
  height: 48,
  padding: '0 14px',
  fontSize: 16,
  borderRadius: 11,
  border: '1px solid var(--border)',
  background: 'var(--surface)',
  color: 'var(--text)',
  outline: 'none',
}

export const textareaStyle: React.CSSProperties = {
  ...inputStyle,
  height: 'auto',
  minHeight: 76,
  padding: '12px 14px',
  lineHeight: 1.45,
  resize: 'vertical',
  fontFamily: 'inherit',
}

/** Mensaje cuando una lista no tiene nada que mostrar. */
export function EmptyState({ text }: { text: string }) {
  return (
    <div style={{ padding: '34px 18px', textAlign: 'center', fontSize: 13.5, color: 'var(--muted)' }}>
      {text}
    </div>
  )
}

/** Marcador mientras carga, con la altura aproximada del contenido real. */
export function Loading({ rows = 3 }: { rows?: number }) {
  return (
    <div aria-busy="true" style={{ display: 'flex', flexDirection: 'column' }}>
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} style={{
          height: 56,
          borderTop: i > 0 ? '1px solid var(--line)' : 'none',
          display: 'flex', alignItems: 'center', padding: '0 16px',
        }}>
          <div style={{ height: 11, width: `${52 + (i % 3) * 14}%`, borderRadius: 6, background: 'var(--line)' }} />
        </div>
      ))}
    </div>
  )
}

/**
 * Control segmentado: dos o tres opciones excluyentes, a lo ancho.
 *
 * El escritorio usa `<Select>` para esto, pero abrir un desplegable para
 * elegir entre dos cosas son tres toques donde cabe uno.
 */
export function Segmented<T extends string | boolean>({ value, onChange, options }: {
  value: T
  onChange: (value: T) => void
  options: { value: T; label: string }[]
}) {
  return (
    <div style={{
      display: 'flex', border: '1.5px solid var(--border)', borderRadius: 11, overflow: 'hidden',
    }}>
      {options.map(o => {
        const activo = o.value === value
        return (
          <button
            key={String(o.value)}
            type="button"
            aria-pressed={activo}
            onClick={() => onChange(o.value)}
            style={{
              flex: 1, height: 46, fontSize: 14, cursor: 'pointer',
              fontWeight: activo ? 700 : 500,
              fontFamily: 'inherit', border: 'none',
              background: activo ? 'var(--accent-weak)' : 'transparent',
              color: activo ? 'var(--accent-text)' : 'var(--muted)',
            }}
          >
            {o.label}
          </button>
        )
      })}
    </div>
  )
}
