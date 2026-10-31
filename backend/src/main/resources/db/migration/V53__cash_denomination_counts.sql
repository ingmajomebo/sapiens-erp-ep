-- Conteo de billetes y monedas en la caja.
--
-- opening_base      : efectivo contado en el cierre anterior — lo que el cajero
--                     debe encontrar al abrir (0 cuando no hay cierre previo).
-- opening_variance  : diferencia real del conteo de apertura contra esa base.
-- opening_breakdown : detalle {denominación: cantidad} contado al abrir.
-- closing_breakdown : detalle {denominación: cantidad} contado al cerrar
--                     (opcional: el arqueo puede cerrarse con el total a mano).

ALTER TABLE cash_sessions
    ADD COLUMN opening_base      NUMERIC(14,4),
    ADD COLUMN opening_variance  NUMERIC(14,4),
    ADD COLUMN opening_breakdown JSONB,
    ADD COLUMN closing_breakdown JSONB;
