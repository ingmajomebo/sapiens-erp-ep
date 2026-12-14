-- Conteo físico, devolución a proveedor y devolución parcial de cliente.
--
-- Los tres son documentos: se arman en borrador, se confirman y solo entonces
-- generan movimientos de inventario. Nunca tocan el stock directamente.

-- ── Conteo físico ────────────────────────────────────────────────────────────

CREATE TABLE stocktakes (
    id                UUID         PRIMARY KEY,
    stocktake_number  VARCHAR(20)  NOT NULL UNIQUE,
    warehouse_id      UUID         REFERENCES warehouses(id),
    status            VARCHAR(20)  NOT NULL DEFAULT 'DRAFT'
                          CHECK (status IN ('DRAFT','CONFIRMED','CANCELLED')),
    count_date        DATE         NOT NULL,
    notes             TEXT,
    created_by        VARCHAR(100),
    confirmed_by      VARCHAR(100),
    confirmed_at      TIMESTAMPTZ,
    created_at        TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at        TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    deleted_at        TIMESTAMPTZ
);

-- expected_quantity se congela al abrir la línea: es la foto contra la que se
-- compara el conteo. Si se recalculara al confirmar, la diferencia cambiaría
-- sola mientras la gente cuenta.
CREATE TABLE stocktake_lines (
    id                 UUID           PRIMARY KEY,
    stocktake_id       UUID           NOT NULL REFERENCES stocktakes(id) ON DELETE CASCADE,
    product_id         UUID           NOT NULL REFERENCES products(id),
    expected_quantity  NUMERIC(10,3)  NOT NULL,
    counted_quantity   NUMERIC(10,3),
    unit_cost          NUMERIC(12,2),
    notes              TEXT,
    created_at         TIMESTAMPTZ    NOT NULL DEFAULT NOW(),
    updated_at         TIMESTAMPTZ    NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_stocktake_product UNIQUE (stocktake_id, product_id)
);

CREATE INDEX idx_stocktakes_status ON stocktakes(status) WHERE deleted_at IS NULL;
CREATE INDEX idx_stocktake_lines_stocktake ON stocktake_lines(stocktake_id);

-- ── Devolución a proveedor ───────────────────────────────────────────────────

CREATE TABLE purchase_returns (
    id                 UUID          PRIMARY KEY,
    return_number      VARCHAR(20)   NOT NULL UNIQUE,
    supplier_id        UUID          NOT NULL REFERENCES suppliers(id),
    purchase_order_id  UUID          REFERENCES purchase_orders(id),
    warehouse_id       UUID          REFERENCES warehouses(id),
    status             VARCHAR(20)   NOT NULL DEFAULT 'DRAFT'
                           CHECK (status IN ('DRAFT','CONFIRMED','CANCELLED')),
    return_date        DATE          NOT NULL,
    reason             TEXT          NOT NULL,
    total              NUMERIC(14,4) NOT NULL DEFAULT 0,
    -- Qué se hizo con la plata: bajar la deuda o pedir reposición de mercancía.
    settlement         VARCHAR(20)   NOT NULL DEFAULT 'CREDIT_NOTE'
                           CHECK (settlement IN ('CREDIT_NOTE','REPLACEMENT')),
    notes              TEXT,
    created_by         VARCHAR(100),
    confirmed_by       VARCHAR(100),
    confirmed_at       TIMESTAMPTZ,
    created_at         TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
    updated_at         TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
    deleted_at         TIMESTAMPTZ
);

CREATE TABLE purchase_return_lines (
    id                  UUID           PRIMARY KEY,
    purchase_return_id  UUID           NOT NULL REFERENCES purchase_returns(id) ON DELETE CASCADE,
    product_id          UUID           NOT NULL REFERENCES products(id),
    quantity            NUMERIC(10,3)  NOT NULL CHECK (quantity > 0),
    unit_cost           NUMERIC(12,2)  NOT NULL CHECK (unit_cost >= 0),
    line_total          NUMERIC(14,4)  NOT NULL,
    created_at          TIMESTAMPTZ    NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_purchase_returns_supplier ON purchase_returns(supplier_id) WHERE deleted_at IS NULL;
CREATE INDEX idx_purchase_return_lines_return ON purchase_return_lines(purchase_return_id);

-- ── Devolución parcial de cliente ────────────────────────────────────────────

-- Hasta ahora la nota crédito solo nacía al anular la factura entera. Con
-- líneas, una devolución de 2 de 10 kilos deja de obligar a anular la venta.
ALTER TABLE credit_notes
    ADD COLUMN kind VARCHAR(20) NOT NULL DEFAULT 'TOTAL'
        CHECK (kind IN ('TOTAL','PARTIAL')),
    ADD COLUMN restocked BOOLEAN NOT NULL DEFAULT TRUE,
    ADD COLUMN created_by VARCHAR(100);

COMMENT ON COLUMN credit_notes.kind IS
    'TOTAL: anulación de la factura completa. PARTIAL: devolución de algunas líneas.';
COMMENT ON COLUMN credit_notes.restocked IS
    'Si la mercancía volvió al inventario. Falso cuando llegó en mal estado.';

CREATE TABLE credit_note_lines (
    id             UUID           PRIMARY KEY,
    credit_note_id UUID           NOT NULL REFERENCES credit_notes(id) ON DELETE CASCADE,
    product_id     UUID           REFERENCES products(id),
    description    VARCHAR(255)   NOT NULL,
    quantity       NUMERIC(14,4)  NOT NULL CHECK (quantity > 0),
    unit_price     NUMERIC(14,4)  NOT NULL,
    line_total     NUMERIC(14,4)  NOT NULL,
    created_at     TIMESTAMPTZ    NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_credit_note_lines_note ON credit_note_lines(credit_note_id);

-- ── Permisos ─────────────────────────────────────────────────────────────────

INSERT INTO permissions (code, description, module) VALUES
    ('INVENTORY_STOCKTAKE',   'Abrir y confirmar conteos físicos',        'INVENTORY'),
    ('PROCUREMENT_RETURN',    'Devolver mercancía a un proveedor',        'PROCUREMENT'),
    ('SALES_CREDIT_NOTE',     'Emitir notas crédito por devoluciones',    'SALES');

-- ADMIN y SUPERVISOR las tres; el operario cuenta pero no devuelve.
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r CROSS JOIN permissions p
WHERE p.code IN ('INVENTORY_STOCKTAKE','PROCUREMENT_RETURN','SALES_CREDIT_NOTE')
  AND r.name IN ('ADMIN','SUPERVISOR');

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r CROSS JOIN permissions p
WHERE p.code = 'INVENTORY_STOCKTAKE' AND r.name = 'OPERATOR';
