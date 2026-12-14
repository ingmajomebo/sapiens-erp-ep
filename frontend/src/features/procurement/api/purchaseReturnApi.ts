import client from '../../../api/client'

export type PurchaseReturnStatus = 'DRAFT' | 'CONFIRMED' | 'CANCELLED'
/** CREDIT_NOTE baja la deuda; REPLACEMENT espera que el proveedor reponga. */
export type PurchaseReturnSettlement = 'CREDIT_NOTE' | 'REPLACEMENT'

export interface ReturnLineDto {
  id: string
  productId: string
  productName: string
  sku: string | null
  unitOfMeasure: string
  quantity: number
  unitCost: number
  lineTotal: number
}

export interface PurchaseReturnDto {
  id: string
  number: string
  status: PurchaseReturnStatus
  supplierId: string
  supplierName: string
  purchaseOrderId: string | null
  purchaseOrderNumber: string | null
  warehouseId: string | null
  warehouseName: string | null
  returnDate: string
  reason: string
  settlement: PurchaseReturnSettlement
  total: number
  notes: string | null
  createdBy: string | null
  confirmedBy: string | null
  confirmedAt: string | null
  createdAt: string
  lines: ReturnLineDto[]
}

export interface CreatePurchaseReturnDto {
  supplierId: string
  purchaseOrderId?: string | null
  warehouseId?: string | null
  returnDate?: string
  reason: string
  settlement?: PurchaseReturnSettlement
  notes?: string | null
}

export const purchaseReturnApi = {
  listAll: async () => (await client.get<PurchaseReturnDto[]>('/purchase-returns')).data,

  get: async (id: string) => (await client.get<PurchaseReturnDto>(`/purchase-returns/${id}`)).data,

  create: async (dto: CreatePurchaseReturnDto) =>
    (await client.post<PurchaseReturnDto>('/purchase-returns', dto)).data,

  addLine: async (id: string, productId: string, quantity: number, unitCost: number) =>
    (await client.post<PurchaseReturnDto>(`/purchase-returns/${id}/lines`,
      { productId, quantity, unitCost })).data,

  removeLine: async (id: string, lineId: string) =>
    (await client.delete<PurchaseReturnDto>(`/purchase-returns/${id}/lines/${lineId}`)).data,

  confirm: async (id: string) =>
    (await client.post<PurchaseReturnDto>(`/purchase-returns/${id}/confirm`)).data,

  cancel: async (id: string) =>
    (await client.post<PurchaseReturnDto>(`/purchase-returns/${id}/cancel`)).data,
}
