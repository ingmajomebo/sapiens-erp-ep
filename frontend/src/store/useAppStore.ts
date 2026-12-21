import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export type Page = 'dashboard' | 'inventory' | 'transformations' | 'purchases' | 'sales' | 'marketplace' | 'customers' | 'cash' | 'accountsPayable' | 'accountsReceivable' | 'invoicing' | 'cashBanks' | 'expenses' | 'accounting' | 'reports' | 'stocktakes' | 'project' | 'settings'
export type Lang = 'en' | 'es' | 'pt'
export type DrawerType = null | 'product' | 'po' | 'sale' | 'invoice' | 'expense' | 'closeRegister' | 'openRegister' | 'supplier' | 'inventoryEntry' | 'purchaseReturn'

export interface BrandColors {
  accent?: string
  sidebarBg?: string
  pos?: string
  neg?: string
  warn?: string
}

interface AppStore {
  page: Page
  theme: 'light' | 'dark'
  lang: Lang
  drawerType: DrawerType
  brandLogo: string | null
  companyName: string
  brandColors: BrandColors
  setPage: (p: Page) => void
  toggleTheme: () => void
  setLang: (l: Lang) => void
  openDrawer: (t: DrawerType) => void
  closeDrawer: () => void
  setBrandLogo: (url: string | null) => void
  setCompanyName: (name: string) => void
  setBrandColors: (colors: BrandColors) => void
  resetBrandColors: () => void
}

/** Lo que de verdad se guarda en el navegador (ver `partialize`). */
type PersistedApp = {
  theme: 'light' | 'dark'
  lang: Lang
  brandLogo: string | null
  companyName: string
  brandColors: BrandColors
}

export const useAppStore = create<AppStore>()(
  persist(
    (set) => ({
      page: 'dashboard',
      theme: 'light',
      lang: 'es',
      drawerType: null,
      brandLogo: null,
      companyName: 'La Pescadería',
      brandColors: {},
      setPage: (p) => set({ page: p }),
      toggleTheme: () => set((s) => ({ theme: s.theme === 'light' ? 'dark' : 'light' })),
      setLang: (l) => set({ lang: l }),
      openDrawer: (t) => set({ drawerType: t }),
      closeDrawer: () => set({ drawerType: null }),
      setBrandLogo: (url) => set({ brandLogo: url }),
      setCompanyName: (name) => set({ companyName: name }),
      setBrandColors: (colors) => set((s) => ({ brandColors: { ...s.brandColors, ...colors } })),
      resetBrandColors: () => set({ brandColors: {} }),
    }),
    {
      name: 'sapiens-erp-brand',
      version: 1,
      // La versión 0 arrancaba en inglés y guardaba ese idioma aunque nadie
      // lo hubiera elegido: quien ya abrió el sistema lo tiene grabado y
      // seguiría viéndolo en inglés por más que cambie el valor de arriba.
      // Se corrige una sola vez. Quien de verdad prefiera otro idioma lo
      // cambia en la barra superior y desde ahí sí queda guardado.
      migrate: (persistido, version) => {
        const estado = persistido as PersistedApp
        // `version` llega indefinida en lo guardado antes de que la tienda
        // llevara número de versión, que es justo el caso de quien ya venía
        // usando el sistema. Comparar contra 0 a secas no lo alcanzaba.
        if ((version ?? 0) < 1 && estado?.lang === 'en') return { ...estado, lang: 'es' }
        return estado
      },
      partialize: (s) => ({
        theme: s.theme,
        lang: s.lang,
        brandLogo: s.brandLogo,
        companyName: s.companyName,
        brandColors: s.brandColors,
      }),
    }
  )
)
