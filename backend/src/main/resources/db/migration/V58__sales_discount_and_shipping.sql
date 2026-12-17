-- Descuento por línea en el pedido y domicilio en la factura.
--
-- Hasta aquí una venta solo podía registrarse al precio de lista y el valor del
-- domicilio, que la tienda ya guardaba en el pedido, nunca llegaba a la factura:
-- toda venta web con envío quedaba facturada por debajo de lo que se le cobró al
-- cliente. Estas dos columnas cierran las dos puntas.

ALTER TABLE sales_order_lines ADD COLUMN discount_pct NUMERIC(5,2) NOT NULL DEFAULT 0;
ALTER TABLE sales_invoices    ADD COLUMN shipping_cost NUMERIC(14,4) NOT NULL DEFAULT 0;

COMMENT ON COLUMN sales_order_lines.discount_pct IS
    'Descuento pactado en la línea, de 0 a 100. El precio unitario sigue siendo el del catálogo: el descuento se guarda aparte para no perder de vista el precio de lista.';
COMMENT ON COLUMN sales_invoices.shipping_cost IS
    'Valor del domicilio, copiado del pedido al generar el borrador. Suma al total de la factura después de descuentos e impuestos.';

-- Los borradores sin emitir sí se corrigen: todavía no son documento fiscal ni
-- tienen cuenta por cobrar abierta. Las facturas ya emitidas no se tocan, porque
-- su total respalda una CxC y pagos existentes.
UPDATE sales_invoices i
   SET shipping_cost = o.shipping_cost
  FROM sales_orders o
 WHERE o.id = i.sales_order_id
   AND i.status = 'DRAFT'
   AND o.shipping_cost > 0;

UPDATE sales_invoices
   SET total = subtotal - total_discounts + total_taxes + shipping_cost
 WHERE status = 'DRAFT'
   AND shipping_cost > 0;
