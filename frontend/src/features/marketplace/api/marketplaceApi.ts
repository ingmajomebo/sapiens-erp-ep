import client from '../../../api/client'
import type { SalesOrderStatus } from '../../sales/api/salesApi'

// ─── Tipos ────────────────────────────────────────────────────────────────────

export type MarketplacePlatform = 'RAPPI' | 'DIDI'

/** Vida del pedido dentro de la integración, que no es la del pedido del ERP. */
export type MarketplaceOrderStatus =
  | 'RECEIVED'   // llegó y la plataforma espera respuesta: su reloj corre
  | 'ACCEPTED'
  | 'REJECTED'
  | 'CANCELLED'
  | 'FAILED'     // no se pudo convertir en venta; se arregla y se reintenta

export const PLATFORM_LABELS: Record<MarketplacePlatform, string> = {
  RAPPI: 'Rappi',
  DIDI: 'DiDi Food',
}

export const ORDER_STATUS_LABELS: Record<MarketplaceOrderStatus, string> = {
  RECEIVED: 'Sin responder',
  ACCEPTED: 'Aceptado',
  REJECTED: 'Rechazado',
  CANCELLED: 'Cancelado',
  FAILED: 'No se pudo registrar',
}

export interface MarketplaceOrderDto {
  id: string
  platform: MarketplacePlatform
  externalId: string
  externalCode: string | null
  status: MarketplaceOrderStatus
  salesOrderId: string | null
  salesOrderNumber: string | null
  salesOrderStatus: SalesOrderStatus | null
  customerName: string | null
  deliveryAddress: string | null
  /** Lo que la plataforma dice que cobró. */
  reportedTotal: number | null
  /** Lo que suma el pedido del ERP. */
  ownTotal: number | null
  /** Diferencia entre los dos. Normal si es pequeña; sospechosa si es grande. */
  totalGap: number | null
  failureReason: string | null
  placedAt: string | null
  respondedAt: string | null
  createdAt: string
}

export interface MarketplaceMappingDto {
  id: string
  platform: MarketplacePlatform
  externalSku: string
  productId: string
  productName: string
  productSku: string | null
}

export interface MarketplaceStatusDto {
  rappiEnabled: boolean
  didiEnabled: boolean
  awaitingAnswer: number
}

// ─── Llamadas ─────────────────────────────────────────────────────────────────

const base = '/marketplace'

export const marketplaceApi = {
  status: () => client.get<MarketplaceStatusDto>(`${base}/status`).then(r => r.data),

  orders: (params?: { platform?: MarketplacePlatform; status?: MarketplaceOrderStatus }) =>
    client.get<MarketplaceOrderDto[]>(`${base}/orders`, { params }).then(r => r.data),

  accept: (id: string, prepMinutes?: number) =>
    client.post<MarketplaceOrderDto>(`${base}/orders/${id}/accept`, { prepMinutes }).then(r => r.data),

  reject: (id: string, reason: string) =>
    client.post<MarketplaceOrderDto>(`${base}/orders/${id}/reject`, { reason }).then(r => r.data),

  ready: (id: string) =>
    client.post<MarketplaceOrderDto>(`${base}/orders/${id}/ready`).then(r => r.data),

  retry: (id: string) =>
    client.post<MarketplaceOrderDto>(`${base}/orders/${id}/retry`).then(r => r.data),

  /** El cuerpo tal como lo mandó la plataforma, para contrastar un reclamo. */
  payload: (id: string) =>
    client.get<unknown>(`${base}/orders/${id}/payload`).then(r => r.data),

  mappings: () => client.get<MarketplaceMappingDto[]>(`${base}/mappings`).then(r => r.data),

  saveMapping: (body: { platform: MarketplacePlatform; externalSku: string; productId: string }) =>
    client.post<MarketplaceMappingDto>(`${base}/mappings`, body).then(r => r.data),

  deleteMapping: (id: string) => client.delete(`${base}/mappings/${id}`).then(() => undefined),
}
