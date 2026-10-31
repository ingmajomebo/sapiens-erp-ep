-- Ficha de especie en la tienda: los datos que explican QUÉ es el producto.
--
-- Hasta ahora la ficha decía el nombre, el precio y poco más. Quien no conoce
-- un pescado no tiene cómo saber si le va a gustar, de dónde viene, ni cómo
-- cocinarlo.
--
-- No se crea una tabla nueva para esos datos: `storefront_product_attributes`
-- de la V47 ya guarda pares clave-valor por producto, y sus definiciones ya
-- traen etiqueta y orden. Lo único que faltaba era poder separar los atributos
-- que son FILTRO de categoría de los que son FICHA del producto. Inventar una
-- segunda tabla con la misma forma obligaría a mantener dos caminos para
-- cargar lo mismo.

-- ── 1. A qué parte de la tienda pertenece cada atributo ──────────────────────
-- FILTRO: aparece en el panel lateral de la categoría (presentación, talla…).
-- FICHA : aparece en la ficha del producto (nombre científico, temporada…).
--
-- El valor por defecto es FILTRO porque es lo que había: los atributos que ya
-- existen siguen comportándose igual sin tocarlos.
ALTER TABLE storefront_attribute_definitions
    ADD COLUMN group_key VARCHAR(20) NOT NULL DEFAULT 'FILTRO';

ALTER TABLE storefront_attribute_definitions
    ADD CONSTRAINT ck_attribute_definitions_group
        CHECK (group_key IN ('FILTRO', 'FICHA'));

-- ── 2. Valores más largos ────────────────────────────────────────────────────
-- 80 caracteres alcanzaban para "Filete" o "Bahía Solano". No alcanzan para
-- "Producido en una planta que también procesa pescado y mariscos", que es
-- justo la clase de dato que lleva una ficha.
ALTER TABLE storefront_product_attributes
    ALTER COLUMN attribute_value TYPE VARCHAR(300);

-- ── 3. Cómo prepararlo ───────────────────────────────────────────────────────
-- `conservation` ya existía y ya se pinta como acordeón. Le falta su pareja:
-- qué hacer con el pescado una vez descongelado. Va en su propia columna y no
-- como atributo porque es prosa, no un dato de tabla.
ALTER TABLE storefront_products
    ADD COLUMN preparation TEXT;

COMMENT ON COLUMN storefront_attribute_definitions.group_key IS
    'FILTRO: panel lateral de la categoría. FICHA: tabla de datos del producto.';
COMMENT ON COLUMN storefront_products.preparation IS
    'Métodos de cocción sugeridos y punto de cocción. Prosa, se muestra como acordeón.';
