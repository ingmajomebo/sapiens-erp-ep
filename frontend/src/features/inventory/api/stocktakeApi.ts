import client from '../../../api/client'

export type StocktakeStatus = 'DRAFT' | 'CONFIRMED' | 'CANCELLED'

export interface StocktakeLineDto {
  id: string
  productId: string
  productName: string
  sku: string | null
  unitOfMeasure: string
  expectedQuantity: number
  countedQuantity: number | null
  difference: number
  unitCost: number | null
  differenceValue: number
  counted: boolean
  notes: string | null
}

export interface StocktakeDto {
  id: string
  number: string
  status: StocktakeStatus
  warehouseId: string | null
  warehouseName: string | null
  countDate: string
  notes: string | null
  createdBy: string | null
  confirmedBy: string | null
  confirmedAt: string | null
  createdAt: string
  lineCount: number
  countedCount: number
  totalDifferenceValue: number
  lines: StocktakeLineDto[]
}

export interface OpenStocktakeDto {
  warehouseId?: string | null
  countDate?: string
  notes?: string | null
  includeProductsWithStock?: boolean
}

export const stocktakeApi = {
  listAll: async () => (await client.get<StocktakeDto[]>('/inventory/stocktakes')).data,

  get: async (id: string) => (await client.get<StocktakeDto>(`/inventory/stocktakes/${id}`)).data,

  open: async (dto: OpenStocktakeDto) =>
    (await client.post<StocktakeDto>('/inventory/stocktakes', dto)).data,

  addLine: async (id: string, productId: string) =>
    (await client.post<StocktakeDto>(`/inventory/stocktakes/${id}/lines`, { productId })).data,

  countLine: async (id: string, lineId: string, countedQuantity: number, notes?: string | null) =>
    (await client.patch<StocktakeDto>(`/inventory/stocktakes/${id}/lines/${lineId}`,
      { countedQuantity, notes })).data,

  removeLine: async (id: string, lineId: string) =>
    (await client.delete<StocktakeDto>(`/inventory/stocktakes/${id}/lines/${lineId}`)).data,

  confirm: async (id: string) =>
    (await client.post<StocktakeDto>(`/inventory/stocktakes/${id}/confirm`)).data,

  cancel: async (id: string) =>
    (await client.post<StocktakeDto>(`/inventory/stocktakes/${id}/cancel`)).data,
}
