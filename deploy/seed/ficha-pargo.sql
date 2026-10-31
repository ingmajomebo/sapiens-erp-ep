-- Ficha de especie del pargo rojo + definiciones de la ficha.
--
-- ATENCIÓN: los datos biológicos y de temporada son un BORRADOR redactado a
-- partir de fuentes generales sobre el pargo del Pacífico oriental. Deben
-- validarse contra el producto real antes de publicar en producción: en una
-- ficha de producto, un dato equivocado se lee como una promesa.

BEGIN;

-- ── 1. Las filas que puede tener una ficha de especie ────────────────────────
-- Se insertan como definiciones FICHA: no aparecen como filtros de categoría.
INSERT INTO storefront_attribute_definitions (attribute_key, label, filterable, sort_order, group_key)
VALUES
  ('nombre_cientifico', 'Nombre científico',  FALSE, 10, 'FICHA'),
  ('otros_nombres',     'Otros nombres',      FALSE, 20, 'FICHA'),
  ('zona_captura',      'Zona de captura',    FALSE, 30, 'FICHA'),
  ('metodo_captura',    'Método de captura',  FALSE, 40, 'FICHA'),
  ('temporada',         'Temporada',          FALSE, 50, 'FICHA'),
  ('sabor',             'Sabor',              FALSE, 60, 'FICHA'),
  ('textura',           'Textura',            FALSE, 70, 'FICHA'),
  ('color_carne',       'Color de la carne',  FALSE, 80, 'FICHA'),
  ('presentacion_corte','Cómo viene',         FALSE, 90, 'FICHA'),
  ('tallas',            'Tallas disponibles', FALSE, 100, 'FICHA'),
  ('ingredientes',      'Ingredientes',       FALSE, 110, 'FICHA'),
  ('alergenos',         'Alérgenos',          FALSE, 120, 'FICHA')
ON CONFLICT (attribute_key) DO UPDATE
  SET label = EXCLUDED.label,
      filterable = EXCLUDED.filterable,
      sort_order = EXCLUDED.sort_order,
      group_key = EXCLUDED.group_key;

-- ── 2. Los valores del pargo ─────────────────────────────────────────────────
-- Se aplican a TODAS las presentaciones del grupo "pargo": la especie es la
-- misma venga en filete o entero.
WITH pargo AS (
    SELECT product_id FROM storefront_products
    WHERE group_slug = 'pargo' AND deleted_at IS NULL
),
datos(attribute_key, attribute_value) AS (VALUES
    ('nombre_cientifico', 'Lutjanus peru'),
    ('otros_nombres',     'Pargo rojo'),
    ('otros_nombres',     'Huachinango'),
    ('otros_nombres',     'Pargo lunarejo'),
    ('zona_captura',      'Pacífico colombiano — Chocó'),
    ('metodo_captura',    'Pesca artesanal con línea'),
    ('temporada',         'Todo el año, con mayor disponibilidad entre enero y mayo'),
    ('sabor',             'Suave y limpio, poco pronunciado'),
    ('textura',           'Firme, en lascas gruesas que no se deshacen'),
    ('color_carne',       'Blanca cruda; blanca opaca al cocinarse'),
    ('presentacion_corte','Eviscerado y descamado, empacado al vacío'),
    ('tallas',            'Platero 350–600 g · Mediano 600–900 g · Grande 900 g–1,5 kg · Extra grande 1,5–2,5 kg · Jumbo más de 2,5 kg'),
    ('ingredientes',      'Pargo rojo'),
    ('alergenos',         'Contiene pescado. Empacado en una planta que también procesa pescado y mariscos')
)
INSERT INTO storefront_product_attributes (id, product_id, attribute_key, attribute_value)
SELECT gen_random_uuid(), p.product_id, d.attribute_key, d.attribute_value
FROM pargo p CROSS JOIN datos d
ON CONFLICT (product_id, attribute_key, attribute_value) DO NOTHING;

-- ── 3. Prosa: conservar y preparar ───────────────────────────────────────────
UPDATE storefront_products SET
    origin = COALESCE(origin, 'Bahía Solano'),
    description = COALESCE(description,
        'El pargo rojo es el pescado de mesa del Pacífico: carne blanca, firme y de sabor suave, '
        'que aguanta bien la plancha y el horno sin deshacerse. Lo compramos directo a pescadores '
        'artesanales del Chocó, que lo capturan con línea, y lo empacamos al vacío el mismo día.'),
    conservation = COALESCE(conservation,
        'Llega congelado a −18 °C y así debe guardarse hasta el día que lo vayas a cocinar. '
        'Para descongelar, pásalo a la nevera dentro de su empaque y déjalo entre 8 y 12 horas; '
        'nunca a temperatura ambiente ni bajo agua caliente. Una vez descongelado, consúmelo '
        'dentro de las 24 horas siguientes y no vuelvas a congelarlo.'),
    preparation = COALESCE(preparation,
        'Seca bien la superficie antes de cocinarlo: el pescado húmedo se cuece en su propio vapor '
        'en vez de dorarse. Va bien a la plancha, al horno, frito entero o en encocado. '
        'Está en su punto cuando la carne pasa de translúcida a blanca opaca y se separa en lascas '
        'al presionarla con un tenedor, alrededor de 63 °C en el centro.')
WHERE group_slug = 'pargo' AND deleted_at IS NULL;

COMMIT;
