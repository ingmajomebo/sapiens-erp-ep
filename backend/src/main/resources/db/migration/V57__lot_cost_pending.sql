-- Costo pendiente en los lotes.
--
-- Al cargar el inventario de apertura se cuenta el pescado mucho antes de
-- tener la factura del proveedor. Hasta ahora la entrada exigía un costo, y
-- poner cero no era una solución: el cero queda congelado en el lote y en el
-- costo promedio, y como todos los reportes calculan el costo en vivo desde
-- `lots.purchase_price`, el inventario se valoraba en cero y cada venta de ese
-- lote reportaba 100% de margen.
--
-- Con esta marca el lote entra sin costo y lo recibe después. No hace falta
-- corregir ningún movimiento: al escribir el precio real en el lote, la
-- valoración y el margen de las ventas ya hechas se corrigen solos, porque
-- salen de este mismo campo. Los movimientos siguen siendo inmutables.
ALTER TABLE lots
    ADD COLUMN cost_pending BOOLEAN NOT NULL DEFAULT FALSE;

COMMENT ON COLUMN lots.cost_pending IS
    'El lote entró sin costo conocido. Mientras sea TRUE, purchase_price es 0 y no cuenta como costo real.';

-- Los pendientes son pocos y se consultan a cada rato desde la pantalla de
-- inventario: índice parcial, que no pesa sobre el resto de la tabla.
CREATE INDEX idx_lots_cost_pending ON lots (product_id, received_at) WHERE cost_pending;
