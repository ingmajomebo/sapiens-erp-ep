-- Pedidos que llegan desde Rappi y DiDi Food.
--
-- El pedido de la plataforma y el pedido del ERP se guardan por separado a
-- propósito. Son dos documentos distintos: el suyo es lo que el cliente compró
-- y pagó en su app, y el nuestro es lo que sale de la bodega. Mezclarlos haría
-- imposible responder un reclamo —«ellos dicen que pidió 2 kg»— sin adivinar.

CREATE TABLE marketplace_orders (
    id                 UUID          PRIMARY KEY,
    platform           VARCHAR(20)   NOT NULL,
    -- Identificador del pedido en la plataforma. Único por plataforma: es lo
    -- que impide que un reintento suyo nos cree el pedido dos veces.
    external_id        VARCHAR(120)  NOT NULL,
    -- Código corto que el cliente y el domiciliario ven en la app.
    external_code      VARCHAR(60),
    external_store_id  VARCHAR(120),
    status             VARCHAR(20)   NOT NULL,
    sales_order_id     UUID          REFERENCES sales_orders(id),
    -- Lo que la plataforma dice que el cliente pagó. Se guarda aparte del
    -- total del pedido del ERP porque pueden no coincidir: ellos cobran precio
    -- cerrado y nosotros vendemos por peso.
    reported_total     NUMERIC(14,2),
    placed_at          TIMESTAMP,
    responded_at       TIMESTAMP,
    -- Motivo por el que no se pudo convertir en pedido del ERP (producto sin
    -- equivalencia, stock insuficiente). Es lo primero que se mira al revisar.
    failure_reason     TEXT,
    -- El cuerpo tal como llegó, sin tocar. Sin esto, un reclamo de la
    -- plataforma dentro de un mes no se puede contrastar con nada.
    raw_payload        TEXT          NOT NULL,
    created_at         TIMESTAMP     NOT NULL,
    updated_at         TIMESTAMP     NOT NULL,
    deleted_at         TIMESTAMP
);

CREATE UNIQUE INDEX uq_marketplace_orders_external
    ON marketplace_orders (platform, external_id);
CREATE INDEX idx_marketplace_orders_status
    ON marketplace_orders (status, created_at DESC);
CREATE INDEX idx_marketplace_orders_sales_order
    ON marketplace_orders (sales_order_id);

-- Equivalencia entre el código de un producto en la plataforma y el producto
-- del ERP. Sin esta tabla no hay integración posible: ellos mandan su propio
-- identificador y nosotros no tenemos por qué usar el mismo.
CREATE TABLE marketplace_product_mappings (
    id           UUID          PRIMARY KEY,
    platform     VARCHAR(20)   NOT NULL,
    external_sku VARCHAR(120)  NOT NULL,
    product_id   UUID          NOT NULL REFERENCES products(id),
    created_at   TIMESTAMP     NOT NULL,
    updated_at   TIMESTAMP     NOT NULL,
    deleted_at   TIMESTAMP
);

-- Un código de la plataforma apunta a un solo producto. El índice es parcial
-- para que al borrar lógicamente una equivalencia se pueda crear otra.
CREATE UNIQUE INDEX uq_marketplace_mapping_sku
    ON marketplace_product_mappings (platform, external_sku)
    WHERE deleted_at IS NULL;
CREATE INDEX idx_marketplace_mapping_product
    ON marketplace_product_mappings (product_id);

-- Marca el momento en que la venta ya descargó inventario.
--
-- Hasta ahora solo la factura descargaba stock, así que bastaba con mirar si
-- había factura. Los pedidos de Rappi y DiDi no se facturan uno a uno —la
-- plataforma le factura al cliente— pero sí sacan pescado de la nevera, y sin
-- esta marca un pedido aceptado y luego facturado descontaría dos veces.
ALTER TABLE sales_orders ADD COLUMN stock_discharged_at TIMESTAMP;

COMMENT ON COLUMN sales_orders.stock_discharged_at IS
    'Cuándo esta venta descargó inventario. NULL = todavía no. Impide descontar dos veces.';

-- El canal ya existía con PUBLIC y ADMIN; ahora caben RAPPI y DIDI.
ALTER TABLE sales_orders ALTER COLUMN channel TYPE VARCHAR(20);
