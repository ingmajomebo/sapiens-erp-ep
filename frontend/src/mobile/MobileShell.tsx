import { useState } from 'react'
import { useAppStore } from '../store/useAppStore'
import { useAuthStore } from '../store/useAuthStore'
import { translations } from '../i18n/translations'
import { NAV_HEIGHT, Sheet, Row } from './kit'
import { Card } from '../shared/helpers'
import { Today } from './screens/Today'
import { Stock } from './screens/Stock'
import { Collect } from './screens/Collect'
import { Money } from './screens/Money'
import { NewSale } from './screens/NewSale'
import { NewPurchase } from './screens/NewPurchase'

/* ============================================================================
   Shell móvil.

   POR QUÉ NO ENTRA EN EL TIPO `Page` DEL ESCRITORIO
   El proyecto pide registrar cada pantalla nueva en cuatro sitios, y uno es el
   tipo `Page`. Aquí se usa un tipo aparte a propósito: `titleKeys`,
   `subtitleKeys` y `navLabelKeys` son `Record<Page, …>`, así que añadir estas
   cuatro al tipo obligaría a darles entrada en el menú lateral y en la barra
   superior del escritorio — es decir, cuatro renglones nuevos en el menú de
   todos los días que no llevan a ninguna parte en pantalla grande.

   Lo que sí se respeta: las etiquetas viven en `i18n/translations.ts` en los
   tres idiomas, y los colores salen solo de tokens del tema.

   POR QUÉ UN BOTÓN CENTRAL Y NO DOS PESTAÑAS MÁS
   Registrar una venta y pedirle al proveedor son acciones, no sitios donde
   uno se queda: no tienen estado al que volver. Y seis pestañas a 390 px
   dejan 65 px por columna, donde «Inventario» ya no cabe. Así que van en un
   botón «+» en el centro de la barra, que abre un selector con las dos.
   ========================================================================== */

type Tab = 'today' | 'stock' | 'collect' | 'money'

interface TabDef {
  key: Tab
  titleKey: keyof typeof translations.en
  subtitleKey: keyof typeof translations.en
  tabKey: keyof typeof translations.en
  icon: React.ReactNode
  render: () => React.ReactNode
}

/* ── Iconos ──────────────────────────────────────────────────────────────── */

const TodayIcon = (
  <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
    <path d="M3 11.5 12 4l9 7.5" />
    <path d="M5.5 10v9.5h13V10" />
  </svg>
)

const StockIcon = (
  <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="11" cy="11" r="6.5" />
    <path d="m16 16 4.5 4.5" />
  </svg>
)

const CollectIcon = (
  <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
    <rect x="3" y="6" width="18" height="12" rx="2.5" />
    <circle cx="12" cy="12" r="2.5" />
  </svg>
)

const MoneyIcon = (
  <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 4.5v15" />
    <path d="M15.5 8.2c0-1.5-1.6-2.4-3.5-2.4s-3.5.9-3.5 2.4c0 3.6 7 1.9 7 5.5 0 1.6-1.6 2.5-3.5 2.5s-3.5-.9-3.5-2.5" />
  </svg>
)

const TABS: TabDef[] = [
  { key: 'today',   titleKey: 'm_pg_today',   subtitleKey: 'm_sub_today',   tabKey: 'm_tab_today',   icon: TodayIcon,   render: () => <Today /> },
  { key: 'stock',   titleKey: 'm_pg_stock',   subtitleKey: 'm_sub_stock',   tabKey: 'm_tab_stock',   icon: StockIcon,   render: () => <Stock /> },
  { key: 'collect', titleKey: 'm_pg_collect', subtitleKey: 'm_sub_collect', tabKey: 'm_tab_collect', icon: CollectIcon, render: () => <Collect /> },
  { key: 'money',   titleKey: 'm_pg_money',   subtitleKey: 'm_sub_money',   tabKey: 'm_tab_money',   icon: MoneyIcon,   render: () => <Money /> },
]

export function MobileShell({ onUseDesktop }: { onUseDesktop: () => void }) {
  const [tab, setTab] = useState<Tab>('today')
  const [menuAbierto, setMenuAbierto] = useState(false)
  const [nuevo, setNuevo] = useState<null | 'elegir' | 'venta' | 'compra'>(null)
  const { lang, theme, toggleTheme, companyName } = useAppStore()
  const { user, logout } = useAuthStore()
  const t = translations[lang]

  const actual = TABS.find(x => x.key === tab) ?? TABS[0]

  return (
    <div style={{ minHeight: '100dvh', background: 'var(--bg)', color: 'var(--text)' }}>
      <header style={{
        position: 'sticky',
        top: 0,
        zIndex: 40,
        display: 'flex',
        alignItems: 'center',
        gap: 12,
        padding: '12px 14px',
        background: 'color-mix(in srgb, var(--surface) 92%, transparent)',
        backdropFilter: 'blur(12px)',
        WebkitBackdropFilter: 'blur(12px)',
        borderBottom: '1px solid var(--border)',
      }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 16.5, fontWeight: 700, lineHeight: 1.2 }}>
            {t[actual.titleKey]}
          </div>
          <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {t[actual.subtitleKey]}
          </div>
        </div>

        <button
          onClick={() => setMenuAbierto(v => !v)}
          aria-label={t.m_menu}
          aria-expanded={menuAbierto}
          style={{
            width: 40, height: 40, borderRadius: 12, flexShrink: 0,
            border: '1px solid var(--border)', background: 'var(--bg)',
            color: 'var(--text-2)', cursor: 'pointer',
            display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
          }}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
            <path d="M4 7h16M4 12h16M4 17h16" />
          </svg>
        </button>
      </header>

      {menuAbierto && (
        <>
          <div
            onClick={() => setMenuAbierto(false)}
            style={{ position: 'fixed', inset: 0, zIndex: 45 }}
          />
          <div style={{
            position: 'fixed', top: 66, right: 12, zIndex: 46,
            width: 232, padding: 6,
            background: 'var(--surface)', border: '1px solid var(--border)',
            borderRadius: 14, boxShadow: 'var(--shadow)',
            animation: 'fadeUp 0.18s ease',
          }}>
            <div style={{ padding: '8px 12px 10px', borderBottom: '1px solid var(--line)' }}>
              <div style={{ fontSize: 13.5, fontWeight: 700 }}>{user?.name ?? companyName}</div>
              <div style={{ fontSize: 11.5, color: 'var(--muted)', marginTop: 2 }}>{user?.role ?? ''}</div>
            </div>
            <MenuItem onClick={() => { toggleTheme(); setMenuAbierto(false) }}>
              {theme === 'light' ? t.m_dark_mode : t.m_light_mode}
            </MenuItem>
            <MenuItem onClick={() => { setMenuAbierto(false); onUseDesktop() }}>
              {t.m_desktop_version}
            </MenuItem>
            <MenuItem onClick={logout} danger>{t.m_logout}</MenuItem>
          </div>
        </>
      )}

      <main>{actual.render()}</main>

      <nav
        aria-label={t.m_menu}
        style={{
          position: 'fixed',
          left: 0, right: 0, bottom: 0,
          zIndex: 40,
          height: `calc(${NAV_HEIGHT}px + env(safe-area-inset-bottom))`,
          paddingBottom: 'env(safe-area-inset-bottom)',
          display: 'grid',
          // Las dos primeras pestañas, el «+», y las dos últimas.
          gridTemplateColumns: '1fr 1fr 68px 1fr 1fr',
          background: 'color-mix(in srgb, var(--surface) 94%, transparent)',
          backdropFilter: 'blur(12px)',
          WebkitBackdropFilter: 'blur(12px)',
          borderTop: '1px solid var(--border)',
        }}
      >
        {TABS.slice(0, 2).map(item => (
          <TabButton key={item.key} item={item} activo={item.key === tab} label={t[item.tabKey]} onClick={() => setTab(item.key)} />
        ))}

        <button
          onClick={() => setNuevo('elegir')}
          aria-label={t.m_new_title}
          style={{
            border: 'none', background: 'transparent', cursor: 'pointer',
            height: NAV_HEIGHT, display: 'flex', flexDirection: 'column',
            alignItems: 'center', justifyContent: 'center', gap: 3,
            color: 'var(--muted)', WebkitTapHighlightColor: 'transparent',
          }}
        >
          <span style={{
            width: 44, height: 44, borderRadius: 14, marginTop: -16,
            background: 'var(--accent)', color: 'var(--surface)',
            boxShadow: 'var(--shadow)',
            display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
          }}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round">
              <path d="M12 5.5v13M5.5 12h13" />
            </svg>
          </span>
          <span style={{ fontSize: 10.5, fontWeight: 500, marginTop: -2 }}>{t.m_tab_new}</span>
        </button>

        {TABS.slice(2).map(item => (
          <TabButton key={item.key} item={item} activo={item.key === tab} label={t[item.tabKey]} onClick={() => setTab(item.key)} />
        ))}
      </nav>

      {nuevo === 'elegir' && (
        <Sheet title={t.m_new_title} onClose={() => setNuevo(null)}>
          <Card>
            <Row divider={false} title={t.m_new_sale} sub={t.m_new_sale_hint} onClick={() => setNuevo('venta')} />
            <Row title={t.m_new_purchase} sub={t.m_new_purchase_hint} onClick={() => setNuevo('compra')} />
          </Card>
        </Sheet>
      )}
      {nuevo === 'venta' && <NewSale onClose={() => setNuevo(null)} />}
      {nuevo === 'compra' && <NewPurchase onClose={() => setNuevo(null)} />}
    </div>
  )
}

function TabButton({ item, activo, label, onClick }: {
  item: TabDef
  activo: boolean
  label: string
  onClick: () => void
}) {
  return (
    <button
      onClick={onClick}
      aria-current={activo ? 'page' : undefined}
      style={{
        border: 'none',
        background: 'transparent',
        cursor: 'pointer',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 3,
        height: NAV_HEIGHT,
        color: activo ? 'var(--accent-text)' : 'var(--muted)',
        WebkitTapHighlightColor: 'transparent',
      }}
    >
      {item.icon}
      <span style={{ fontSize: 10.5, fontWeight: activo ? 700 : 500 }}>{label}</span>
    </button>
  )
}

function MenuItem({ children, onClick, danger }: { children: React.ReactNode; onClick: () => void; danger?: boolean }) {
  return (
    <button
      onClick={onClick}
      style={{
        width: '100%',
        minHeight: 46,
        padding: '0 12px',
        textAlign: 'left',
        border: 'none',
        background: 'transparent',
        cursor: 'pointer',
        fontSize: 14,
        fontWeight: 600,
        fontFamily: 'inherit',
        color: danger ? 'var(--neg)' : 'var(--text-2)',
      }}
    >
      {children}
    </button>
  )
}
