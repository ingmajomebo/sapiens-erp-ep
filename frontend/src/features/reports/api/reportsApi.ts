import client from '../../../api/client'

/** Un monto con su etiqueta, para los desgloses del resumen. */
export interface RubroDto {
  label: string
  amount: number
}

export interface DailySummaryDto {
  date: string
  salesTotal: number
  salesCount: number
  returnsTotal: number
  netSales: number
  salesCost: number
  grossMargin: number
  marginPct: number
  averageTicket: number
  collected: number
  supplierPayments: number
  expensesTotal: number
  expensesByCategory: RubroDto[]
  purchasesReceived: number
  wasteCost: number
  wasteQuantity: number
  netResult: number
}

/** Cómo fue un día dentro del rango pedido. */
export interface DayPointDto {
  date: string
  netSales: number
  salesCost: number
  grossMargin: number
  marginPct: number
  salesCount: number
}

export interface PeriodSummaryDto {
  from: string
  to: string
  days: number
  salesTotal: number
  salesCount: number
  returnsTotal: number
  netSales: number
  salesCost: number
  grossMargin: number
  marginPct: number
  averageTicket: number
  /** Venta neta dividida entre los días del rango. */
  dailyAverage: number
  collected: number
  supplierPayments: number
  expensesTotal: number
  expensesByCategory: RubroDto[]
  purchasesReceived: number
  wasteCost: number
  wasteQuantity: number
  netResult: number
  breakdown: DayPointDto[]
}

export interface ValuationLineDto {
  productId: string
  productName: string
  sku: string | null
  unitOfMeasure: string
  categoryName: string | null
  quantity: number
  averageCost: number
  value: number
}

export interface InventoryValuationDto {
  totalValue: number
  totalQuantity: number
  productCount: number
  lines: ValuationLineDto[]
}

export interface ProfitabilityLineDto {
  productId: string
  productName: string
  sku: string | null
  unitOfMeasure: string
  quantitySold: number
  revenue: number
  cost: number
  margin: number
  marginPct: number
}

export interface ProductProfitabilityDto {
  from: string
  to: string
  totalRevenue: number
  totalCost: number
  totalMargin: number
  totalMarginPct: number
  lines: ProfitabilityLineDto[]
}

/** Cómo está configurado un producto: lo que cuesta contra lo que se cobra. */
export interface ProductMarginLineDto {
  productId: string
  productName: string
  sku: string | null
  unitOfMeasure: string
  categoryName: string
  status: string
  cost: number | null
  /** El costo viene de la ficha porque el producto aún no tiene compras. */
  costFromCatalog: boolean
  salePrice: number | null
  margin: number | null
  marginPct: number | null
  issue: 'LOSS' | 'NO_PRICE' | 'NO_COST' | 'ZERO_MARGIN' | 'LOW_MARGIN' | 'OK'
}

export interface ProductMarginsDto {
  productCount: number
  issueCount: number
  medianMarginPct: number
  lines: ProductMarginLineDto[]
}

export interface LowStockLineDto {
  productId: string
  productName: string
  sku: string | null
  unitOfMeasure: string
  categoryName: string | null
  currentStock: number
  minimumStock: number
  missing: number
  outOfStock: boolean
}

export const reportsApi = {
  dailySummary: async (date?: string) =>
    (await client.get<DailySummaryDto>('/reports/daily-summary', { params: { date } })).data,

  periodSummary: async (from?: string, to?: string) =>
    (await client.get<PeriodSummaryDto>('/reports/period-summary', { params: { from, to } })).data,

  inventoryValuation: async () =>
    (await client.get<InventoryValuationDto>('/reports/inventory-valuation')).data,

  productProfitability: async (from?: string, to?: string) =>
    (await client.get<ProductProfitabilityDto>('/reports/product-profitability', { params: { from, to } })).data,

  productMargins: async () =>
    (await client.get<ProductMarginsDto>('/reports/product-margins')).data,

  lowStock: async () =>
    (await client.get<LowStockLineDto[]>('/reports/low-stock')).data,
}
