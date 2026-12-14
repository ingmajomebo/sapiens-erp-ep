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

  inventoryValuation: async () =>
    (await client.get<InventoryValuationDto>('/reports/inventory-valuation')).data,

  productProfitability: async (from?: string, to?: string) =>
    (await client.get<ProductProfitabilityDto>('/reports/product-profitability', { params: { from, to } })).data,

  lowStock: async () =>
    (await client.get<LowStockLineDto[]>('/reports/low-stock')).data,
}
