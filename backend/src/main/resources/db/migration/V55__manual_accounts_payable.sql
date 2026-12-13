-- V55: deudas a proveedores sin orden de compra.
--
-- Hasta aquí toda cuenta por pagar nacía de recibir una orden de compra, y la
-- columna lo imponía con NOT NULL. Eso deja fuera dos casos reales: los saldos
-- que ya se le deben a un proveedor cuando el sistema arranca, y las deudas
-- acordadas de palabra que nunca pasaron por una orden.
--
-- El índice único uq_ap_purchase_order no estorba: en Postgres los NULL son
-- distintos entre sí dentro de un índice único, así que pueden convivir
-- muchas deudas manuales.

ALTER TABLE accounts_payable
    ALTER COLUMN purchase_order_id DROP NOT NULL;

COMMENT ON COLUMN accounts_payable.purchase_order_id IS
    'Orden que originó la deuda. NULL cuando la deuda se registró a mano.';

-- ── Permiso ───────────────────────────────────────────────────────────────────
-- Abrir una deuda no es registrar un pago, así que no cabe en
-- FINANCE_PAYMENT_REGISTER: es crear un pasivo de la nada y merece su propio
-- permiso. El OPERADOR no lo recibe.

INSERT INTO permissions (code, description, module) VALUES
    ('FINANCE_PAYABLE_MANAGE', 'Registrar deudas a proveedores sin orden de compra', 'FINANCE');

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
CROSS JOIN permissions p
WHERE p.code = 'FINANCE_PAYABLE_MANAGE'
  AND r.name IN ('ADMIN', 'SUPERVISOR');
