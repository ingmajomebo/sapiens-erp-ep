-- V59: Historial de estados del pedido.
--
-- Hasta aquí `sales_orders` solo guardaba el estado ACTUAL. El cliente que
-- rastrea su pedido veía «en preparación» sin saber desde cuándo, y el negocio
-- no podía responder «¿a qué hora salió?». Cada cambio deja ahora una fila.
--
-- La tabla es de solo inserción, por el mismo motivo que los movimientos de
-- inventario: un historial que se puede editar no es un historial. No lleva
-- `deleted_at` ni `updated_at` a propósito.
CREATE TABLE sales_order_status_history (
    id             UUID         PRIMARY KEY,
    sales_order_id UUID         NOT NULL REFERENCES sales_orders(id),
    status         VARCHAR(20)  NOT NULL,
    -- Novedad del cambio. Hoy solo la cancelación trae una.
    note           TEXT,
    -- Email del usuario del ERP que lo movió; NULL cuando lo creó el cliente.
    changed_by     VARCHAR(150),
    changed_at     TIMESTAMP    NOT NULL
);

CREATE INDEX idx_sales_order_status_history_order
    ON sales_order_status_history (sales_order_id, changed_at);

-- Los pedidos que ya existen entran con su estado actual fechado en su
-- creación: es el único instante que se conoce con certeza para ellos, y es
-- preferible a dejar sin línea de tiempo a los pedidos vivos.
INSERT INTO sales_order_status_history (id, sales_order_id, status, changed_at)
SELECT gen_random_uuid(), id, status, created_at
FROM sales_orders
WHERE deleted_at IS NULL;
