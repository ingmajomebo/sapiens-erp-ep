-- V64: precio de oferta del producto.
--
-- La página de pedidos muestra un carrusel de ofertas: el precio de oferta en
-- grande y el normal tachado. NULL es «no está en oferta». Mientras tenga un
-- valor, el pedido por el enlace público se cobra a ese precio; se quita
-- dejándolo vacío en la ficha.
--
-- Que sea menor que el precio de venta lo valida el servicio y no la base: el
-- precio de venta admite NULL en productos viejos y la comparación con un NULL
-- dejaría pasar cualquier cosa sin avisar.
ALTER TABLE products ADD COLUMN offer_price NUMERIC(14,4);

ALTER TABLE products ADD CONSTRAINT ck_products_offer_price_positive
    CHECK (offer_price IS NULL OR offer_price > 0);

COMMENT ON COLUMN products.offer_price IS
    'Precio de oferta en la página de pedidos. NULL = sin oferta. Menor que sale_price.';
