-- Indicación del cliente para UNA línea del pedido.
--
-- Hasta aquí el pedido llevaba una sola nota para todo, y eso no basta en una
-- pescadería: quien pide pargo y merluza a la vez quiere el uno en postas y la
-- otra en filetes. La ficha de producto de la página pública compone aquí lo
-- que eligió —presentación, tamaño de la pieza— para que se lea al empacar.
--
-- TEXT y no VARCHAR: la API ya limita el largo, y el día que se añada otra
-- opción no hace falta otra migración.
ALTER TABLE sales_order_lines ADD COLUMN notes TEXT;
