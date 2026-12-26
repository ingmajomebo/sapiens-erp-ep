---
tags: [adr, inventory, sales]
fecha: 2026-12-26
estado: Aceptado
---

# ADR-006: La existencia puede quedar negativa al cargar una venta pasada

## Estado

Aceptado

## Contexto

El invariante INV-003 dice que ninguna operación puede dejar la existencia
negativa: antes de cada egreso se compara contra el stock y, si no alcanza, se
responde `422`. Esa regla protege la operación del día — en el mostrador, un
faltante es un error de registro que hay que resolver **antes** de cobrar.

Pero el ERP no solo registra ventas en vivo. También se cargan facturas de días
anteriores, que llegan en papel o en PDF cuando alguien se sienta a ponerse al
día. Ahí la regla se vuelve en contra: el 26 de diciembre se cargaron cuatro
facturas del 24 y del 26, y tres líneas pedían más de lo que el sistema tenía
anotado (1,19 kg de calamar pota, 0,08 kg de hueso, 0,01 kg de filete de
dorado). El pescado se había entregado dos días antes.

Rechazar esas facturas no devuelve la mercancía. Deja **dos** datos falsos en
vez de uno: un inventario que dice tener algo que ya no está, y unos ingresos
que no registran una venta que sí ocurrió.

El código ya reconocía el problema para otro caso: `consumeForTransformation`
consume lo que haya y advierte, con el comentario «si se procesaron 10 kg y el
sistema solo tenía 8 registrados, el pescado ya está cortado».

## Decisión

Extender ese mismo trato a la emisión de facturas, **solo cuando quien emite lo
pide expresamente**, con `allowNegativeStock` en `EmitRequest`.

Sin la bandera, nada cambia: se valida y se responde `422`. Es el camino por
defecto y el único que usa el mostrador.

Las dos rutas comparten `InventoryService.consumeAllowingNegative`, que consume
los lotes que existan, deja pasar el resto y escribe una advertencia con cuánto
faltó y en qué producto.

## Opciones consideradas

### Opción A: bandera explícita en la emisión ← Elegida

**Pros:**
- La protección del día a día queda intacta: un error de digitación en el
  mostrador sigue parándose en seco.
- Quien carga una venta pasada decide conscientemente; queda en la petición.
- Reutiliza la lógica que ya existía para transformaciones.

**Contras:**
- Un parámetro más en la API de emisión.

### Opción B: quitar la validación de las ventas

**Pros:**
- Nada que decidir en cada emisión.

**Contras:**
- Un error de digitación en el mostrador pasaría sin aviso y la existencia
  quedaría mal sin que nadie se entere.
- Desactiva la protección para el 99% de los casos por el 1%.

### Opción C: inventar una entrada de mercancía por el faltante

**Pros:**
- No toca el código.

**Contras:**
- Registra una compra que no ocurrió. El costo promedio y la valoración del
  inventario quedan mintiendo, que es peor que una existencia negativa visible.

## Consecuencias

**Positivas:**
- Las ventas pasadas se registran completas, con su monto real.
- La existencia negativa es visible y señala exactamente dónde hace falta
  contar.

**Negativas / Trade-offs:**
- Un producto puede aparecer en negativo en las pantallas de inventario. Es
  intencional, pero hay que saber leerlo.
- Los lotes quedan sin respaldar esa salida: el movimiento sale sin consumir
  lote por la parte que faltaba, igual que ya pasa con los ajustes de conteo.

**Riesgos:**
- Si la bandera se usara por costumbre para saltarse faltantes del día, el
  inventario dejaría de ser confiable. Por eso no se expone en el flujo normal
  del mostrador.

## Reglas derivadas

- `allowNegativeStock` solo se usa al cargar ventas ya ocurridas. Nunca en el
  punto de venta.
- Toda salida que deje la existencia negativa escribe una advertencia en el
  registro con el producto y el faltante.
- Una existencia negativa es una orden de conteo físico, no un estado estable.

---
_Relacionados: [[decisions/adr-004-stock-from-movements]]_
