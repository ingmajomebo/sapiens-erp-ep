package com.sapiens.erp.modules.inventory.domain;

/**
 * Qué documento originó un movimiento.
 * <p>
 * Permite abrir una transformación y ver sus movimientos, y abrir un
 * movimiento y saber de dónde salió. Los movimientos anteriores a esto
 * quedan con origen nulo: no se va a inventar de dónde vinieron.
 */
public enum MovementSourceType {
    INVENTORY_TRANSFORMATION,
    /** Reversión de una transformación anulada. */
    INVENTORY_TRANSFORMATION_REVERSAL,
    /** Egreso por la emisión de una factura de venta. */
    SALES_INVOICE,
    /** Reposición por la anulación de una factura ya emitida. */
    SALES_INVOICE_CANCELLATION,
    /** Ingreso por la recepción de una orden de compra. */
    PURCHASE_RECEIPT,
    /** Ajuste generado por un conteo físico. */
    STOCKTAKE,
    /** Egreso por devolución de mercancía al proveedor. */
    PURCHASE_RETURN,
    /** Ingreso por devolución parcial de un cliente. */
    CUSTOMER_RETURN,
    /** Egreso al aceptar un pedido de Rappi o DiDi: el pescado sale a empacarse. */
    MARKETPLACE_ORDER,
    /** Reposición cuando la plataforma cancela un pedido ya aceptado. */
    MARKETPLACE_ORDER_CANCELLATION
}
