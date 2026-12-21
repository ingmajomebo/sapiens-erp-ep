-- V60: fresco o congelado en la ficha del producto.
--
-- La página de venta estampaba «FRESCO HOY» en todas las tarjetas, también en
-- la del producto congelado y en la del aceite de coco. Ahora lo dice la ficha.
--
-- Admite NULL: lo que no es pescado tal cual no es ni fresco ni congelado, y
-- esos productos salen sin distintivo en vez de con uno falso.
ALTER TABLE products ADD COLUMN conservation VARCHAR(20);

COMMENT ON COLUMN products.conservation IS
    'FRESH o FROZEN. NULL en lo que no aplica: extractos, aceites, procesados.';
