-- Permisos del módulo de domicilios (Rappi y DiDi).
--
-- Desde la V35 los endpoints se protegen con permisos, no con roles: el token
-- solo lleva códigos de permiso como autoridades. Sin estas filas la pantalla
-- de Plataformas devuelve 403 a todo el mundo, incluido el ADMIN.

INSERT INTO permissions (code, description, module) VALUES
    ('MARKETPLACE_VIEW',            'Ver pedidos de plataformas de domicilios',        'MARKETPLACE'),
    ('MARKETPLACE_ORDER_RESPOND',   'Aceptar, rechazar y marcar listos esos pedidos',  'MARKETPLACE'),
    ('MARKETPLACE_MAPPING_MANAGE',  'Gestionar las equivalencias de producto',         'MARKETPLACE');

-- ADMIN y SUPERVISOR: los tres.
INSERT INTO role_permissions (role_id, permission_id)
SELECT '00000000-0000-0000-0000-000000000001', id
FROM permissions WHERE module = 'MARKETPLACE';

INSERT INTO role_permissions (role_id, permission_id)
SELECT '00000000-0000-0000-0000-000000000002', id
FROM permissions WHERE module = 'MARKETPLACE';

-- OPERATOR: ve los pedidos y los contesta — es quien está en el mostrador
-- cuando entra el pedido. Las equivalencias las deja a un supervisor.
INSERT INTO role_permissions (role_id, permission_id)
SELECT '00000000-0000-0000-0000-000000000003', id
FROM permissions WHERE code IN ('MARKETPLACE_VIEW', 'MARKETPLACE_ORDER_RESPOND');
