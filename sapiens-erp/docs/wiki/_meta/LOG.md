# Log del Wiki

> Registro cronológico append-only.
> Formato de entrada: `## [YYYY-MM-DD] tipo | descripción`
> Tipos: `init` | `ingest` | `update` | `refactor` | `query` | `lint` | `decision`

---

## [2026-12-26] feat | «Cómo nos fue» acepta un rango de fechas

- La pestaña del resumen era de **un solo día**. Ahora toma un rango, con
  atajos de Hoy, Ayer, 7 días y Este mes, más dos campos de fecha libres.
- Un día suelto no dice si el negocio va bien: el martes se vende poco y el
  sábado mucho. El rango es lo que se puede comparar.
- Endpoint nuevo `GET /api/v1/reports/period-summary?from=&to=`, permiso
  `REPORTS_VIEW`. Devuelve los mismos totales que el resumen del día más
  `dailyAverage` y `breakdown`, el día a día para la tabla.
- `dailySummary(date)` pasa a **delegar** en `periodSummary(date, date)`: una
  sola cuenta, para que las dos vistas no puedan discrepar. Una prueba lo
  fija campo por campo.
- El desglose diario sale de **una consulta** por concepto, no de un resumen
  completo por día: un mes serían 31 resúmenes de diez consultas cada uno.
- La zona horaria del agrupamiento sale de `app.business.zone`, no escrita a
  mano en el SQL.
- De paso, el error de `react-hooks/purity` que arrastraba «Rentabilidad»
  desde el commit 2dfccb7: la fecha inicial se calculaba en el cuerpo del
  componente en vez de dentro del inicializador de `useState`.

---

## [2026-12-26] fix | El resumen del día y la rentabilidad fechan por el documento

- El **costo de ventas** se fechaba por `inventory_movements.created_at` —
  cuándo se tecleó— mientras el ingreso iba por `sales_invoices.issued_at`.
  Cargar una factura de días atrás dejaba el ingreso en su día y el costo en
  el de la captura: el 24 de diciembre marcaba **100% de margen** y el 26,
  **−398%**. Ahora el costo viaja con su factura.
- Las **facturas anuladas** no descontaban su costo, aunque su venta sí se
  excluía. Ahora se excluyen las dos puntas.
- Una **anulación para refacturar no es una devolución**. El reporte restaba
  la nota crédito de una factura que ya estaba fuera de las ventas, así que la
  descontaba dos veces: el 26 mostró $157.020 de ventas en vez de $478.560.
  Ahora solo cuentan las notas crédito de facturas vivas, que son las
  devoluciones de verdad.
- Lo mismo en **Rentabilidad por producto**, que arrastraba los tres defectos.
- Dos pruebas nuevas lo fijan: una venta cargada dos días después lleva su
  costo al día de la factura, y una factura anulada no deja ni venta ni costo
  ni devolución.
- **Sigue pendiente**: la merma y las compras se fechan por `created_at`
  porque no tienen fecha propia de documento — `purchase_order_receipts` solo
  guarda `created_at`. Registrar una merma de ayer la cuenta hoy.

---

## [2026-12-26] decision | La existencia puede quedar negativa al cargar una venta pasada

- Emitir una factura con `allowNegativeStock` ya no exige que alcance la
  existencia: consume los lotes que haya y deja el resto en negativo, con una
  advertencia en el registro. Sin la bandera no cambia nada y se sigue
  respondiendo `422`.
- Sale de cargar cuatro facturas del 24 y el 26 de diciembre: tres líneas
  pedían más de lo anotado (1,19 kg de calamar pota, 0,08 de hueso, 0,01 de
  dorado) y el pescado se había entregado dos días antes. Rechazarlas dejaba
  dos datos falsos en vez de uno — un inventario que dice tener lo que ya no
  está, y unas ventas que no registran lo que sí pasó.
- Reutiliza `consumeAllowingNegative`, que es lo que las transformaciones ya
  hacían desde antes por el mismo motivo.
- La excepción queda escrita en INV-003 y razonada en
  [[decisions/adr-006-negative-stock-for-past-sales]].
- Una existencia negativa es una orden de conteo, no un estado estable.

---

## [2026-12-23] feat | Reportes tiene «Márgenes por producto»

- Pestaña nueva en Reportes que lista **todos** los productos del catálogo con
  su costo, su precio y el margen que dejan, y marca con un chip los que están
  mal configurados: `Pierde`, `Sin precio`, `Sin costo`, `Margen cero` y
  `Margen bajo` (por debajo del 15%).
- Es distinta de «Rentabilidad», y a propósito. Aquella mide **lo que se
  vendió**; esta mide **cómo está puesta la ficha**. Un producto con el precio
  mal que todavía no se ha vendido no aparece en ningún reporte de ventas, y es
  justo el que hay que encontrar antes de que se venda.
- El costo es el **promedio ponderado de lo realmente pagado**
  (`products.average_cost`), no el de la ficha. Cuando el producto aún no tiene
  compras no hay promedio y se usa el de la ficha, avisándolo con la marca
  «ficha» junto a la cifra: decir «sin costo» cuando la ficha sí lo trae
  escondería el dato, y usarlo callando lo haría pasar por real.
- El orden por defecto pone lo que más duele arriba: primero lo que pierde
  plata, después lo que no se puede cobrar, después lo que no se sabe cuánto
  cuesta. Las columnas se reordenan al hacer clic.
- Endpoint `GET /api/v1/reports/product-margins`, permiso `REPORTS_VIEW`.
- Al estrenarlo, 15 de 45 productos salieron mal configurados: 4 que pierden
  plata (el Agua de Coco a −275%), 9 sin costo y 2 sin precio o a margen cero.

## [2026-12-22] feat | La página de venta tiene ficha de producto

- Tocar la foto o el nombre de un producto abre su **ficha**, al estilo de Rappi
  y DiDi: foto grande, marca de conservación, descripción y las opciones de cómo
  lo quiere el cliente. Los botones +/− de la tarjeta se quedan donde estaban:
  quien solo quiere más kilos no tiene que abrir nada.
- Las opciones no son texto libre sino dos grupos cerrados, que es como se vende
  en el mostrador: **tamaño de la pieza** (250 g, 500 g, 1 kg o peso libre) y
  **presentación** (en bandeja o empacado al vacío). Con un gramaje elegido el
  contador cuenta piezas y la ficha traduce a kilos; con peso libre vuelve a
  contar de medio kilo en medio kilo.
- Los grupos solo salen en lo que se vende al peso (`unitOfMeasure === 'KG'`).
  Un producto por unidad enseña la ficha sin ellos.
- Lo elegido viaja con la línea, no con el pedido: `sales_order_lines.notes`
  (migración **V63**). Quien pide pargo y merluza a la vez quiere el uno en
  postas y la otra en filetes, y la nota del pedido no sabe distinguirlos.
- La indicación se ve donde hace falta: en «Qué empacar» del panel del ERP, en
  el resumen de confirmación y en el rastreo del cliente.
- Los botones +/− **no borran** las opciones ya elegidas: solo hablan de cuánto.
- Textos nuevos editables desde Ajustes › Página de venta: `opt_size_*`,
  `opt_piece_one` / `opt_piece_many`, `opt_pack_*` y `sheet_add` /
  `sheet_update` / `sheet_remove`.

## [2026-12-22] refactor | Los iconos de la página de venta salen de Lucide

- `pedidoIconos.tsx` deja de dibujar trazados a mano y pasa a envolver iconos de
  **Lucide** (licencia ISC), que comparte la retícula de 24, el trazo con
  `currentColor` y las terminaciones redondeadas que ya usaba la página.
- Corrige defectos reales de los dibujos anteriores: el pez tenía la cola
  encima de la cabeza y el cuchillo se leía como un rectángulo.
- El trazo se fija con `absoluteStrokeWidth`, así que mide 1,7 px reales tanto
  en el icono de 13 px como en el de 46. Antes el grande salía al doble de
  grueso que el pequeño.
- El barco hacía de tres cosas sin relación —propuesta de valor, enlace
  inválido y pedido en curso—. Se queda solo en la primera; las otras dos
  estrenan `IconoEnlaceRoto` e `IconoPedido`.
- La pantalla no nombra a Lucide: `pedidoIconos.tsx` es la única tabla de
  equivalencias entre significado y dibujo.
- Coste: +4,6 kB en el bundle (2,6 kB comprimido); solo viajan los 13 iconos
  usados.

## [2026-12-21] feat | La página de venta tiene carrito

- `/pedido/{token}` pasa de barra de total a carrito de verdad: la barra abre un
  panel —cajón lateral en pantalla ancha, hoja inferior en el teléfono— donde se
  corrigen cantidades y se sacan productos sin volver a buscarlos en la rejilla
- El carrito **sobrevive al refresco**: `useCarrito` lo guarda en el navegador
  del cliente (`encanto:carrito`), atado al token del enlace y con 18 h de vida.
  Se vacía al confirmar el pedido y se poda contra el catálogo del día
- El paso 1 del asistente y el carrito comparten `LineaDelPedido`: una sola
  lista, vista desde dos sitios
- Textos nuevos editables desde Ajustes › Página de venta: `cart_title`,
  `cart_empty`, `cart_continue`, `cart_keep`, `cart_browse`, `order_weight_note`

---

## [2026-12-21] feat | Pedidos de Rappi y DiDi entran al ERP

- Módulo **Marketplace** nuevo: [[modules/marketplace/module]]
- Pantalla «Plataformas»: pedidos, aceptar/rechazar, equivalencias de producto
- `V61__marketplace_orders.sql` — tablas, índice único `(platform, external_id)`,
  `sales_orders.stock_discharged_at`
- `V62__marketplace_permissions.sql` — `MARKETPLACE_VIEW`,
  `MARKETPLACE_ORDER_RESPOND`, `MARKETPLACE_MAPPING_MANAGE`
- `SalesChannel` gana `RAPPI` y `DIDI`; `MovementSourceType` gana
  `MARKETPLACE_ORDER` y `MARKETPLACE_ORDER_CANCELLATION`
- La factura ya no descuenta dos veces: `stockDischargedAt` marca si el stock
  ya salió al aceptar el pedido
- **Pendiente**: contrastar nombres de campo y rutas de las dos APIs contra la
  documentación de la cuenta de aliado antes de apuntar a producción

### Tres fallos que las pruebas tapaban

- `hasAnyRole(...)` en el controlador: desde la V35 el token lleva códigos de
  permiso, no roles. `TestSecurity.admin` añade `ROLE_ADMIN` además de los
  permisos, así que pasaba en pruebas y daba 403 por HTTP
- DTOs armados en el controlador: `LazyInitializationException` al leer las
  líneas de la venta. La clase de pruebas es `@Transactional` y lo disimulaba
- La excepción cruda del cliente HTTP salía como «Internal server error»

Se añadieron pruebas **sin transacción ambiente**, que es el hueco por el que
se colaron.

## [2026-08-28] ingest | Facturación electrónica DIAN con proveedor intercambiable

- **[[modules/sales/facturacion-electronica]]**: integración con MATIAS API,
  detrás de una interfaz para que el proveedor no quede amarrado.
- Configuración por variables de entorno (`EINVOICING_*`); sin configurar, el
  ERP funciona igual y no radica nada.
- Migración `V51`: tabla `electronic_invoice_documents`, con el estado ante la
  DIAN separado del estado de la factura.
- El envío ocurre DESPUÉS de confirmar la emisión, para no sostener la
  transacción que descuenta inventario durante una llamada HTTP.
- Hallazgo: el sistema **no guardaba datos del emisor**. El PDF llevaba
  `NIT 000.000.000-0` escrito en el código. Ahora salen de `EINVOICING_ISSUER_*`.
- 29 pruebas: aritmética del documento, mapeo del adquiriente, numeración
  fiscal, unidades y lectura del veredicto; 5 de ellas contra el sandbox real.
- Dos fallos que solo aparecieron llamando de verdad: `ErrorMessage.string`
  llega como texto y no como lista (una factura ACEPTADA se leía como ilegible),
  y una consulta de estado fallida marcaba como RECHAZADA una factura ya
  radicada.

## [2026-08-28] decision | Convenciones de interfaz del ERP

- **[[architecture/frontend-ui-kit]]**: fuente de verdad del aspecto del panel,
  sacada del código (`shared/helpers.tsx`) y no de un diseño previo.
- Motivo: la pantalla de Transformaciones se construyó con botones, tarjetas y
  chips propios, y con colores literales como `var(--pos, #0a7)` que rompen el
  modo oscuro. Además repetía el título que ya pone `Topbar`.
- **`frontend-structure.md` queda marcado como PROPUESTA**: describe una
  estructura por `components/` y `hooks/` que el código no sigue, y fue lo que
  despistó al construir la pantalla.
- Las reglas se copiaron a `CLAUDE.md` para que apliquen en cada sesión, con
  tres entradas nuevas en «Lo que NUNCA hacer».

## [2026-08-24] ingest | Guía de validación manual de una venta

- **[[guias/validar-venta-completa]]**: guion de aceptación para que alguien sin
  conocimientos técnicos verifique el recorrido completo en el ambiente de
  desarrollo. Seis pasos con casillas, resultado esperado en cada uno y el número
  a anotar para que la resta de inventario cuadre.
- Sección **Guías** nueva en el índice: documentos para hacer, no para consultar.
- Incluye los **defectos conocidos** por escrito (envío que no se factura, falta
  de botón «Emitir», bodega opcional al ingresar) para que quien pruebe no los
  reporte como hallazgos nuevos.
- Los textos de los botones se verificaron contra la interfaz real: el carrito no
  se abre solo al añadir y el botón dice «Ir a pagar», no «Finalizar compra».

## [2026-08-24] ingest | Flujo de venta tienda → inventario, verificado de punta a punta

- **Diagrama de secuencia** en [[architecture/flujo-venta-tienda]]: compra pública,
  despacho, factura, emisión y cobro, con las cinco fases y los dos caminos de la
  emisión (stock suficiente / 422).
- **El stock NO baja al entregar, baja al EMITIR la factura**
  (`SalesInvoiceService.emit` → `decrementStockForSale`). Un pedido puede llegar a
  DELIVERED sin mover una unidad. Es deliberado: el movimiento se ata al documento
  que respalda la venta, no al estado logístico, para que una anulación tenga
  contra qué reversarse.
- **Dos medidas de stock que no coinciden:** la tienda muestra disponibilidad con
  `calculateCurrentStock` (sin ubicación) y la factura descuenta con
  `calculateStockAtLocation` (con ubicación). Una entrada sin bodega suma al total
  y no pertenece a ninguna parte: se vende y luego no se puede facturar.
- **Caso real:** 7 entradas quedaron sin bodega porque `warehouseId` es opcional en
  `EntryRequest`. Síntoma: `422 INSUFFICIENT_STOCK_AT_LOCATION ... Available: 0`
  al cobrar. Reparado con `deploy/reparacion/entradas-sin-bodega.sql`.
- **Los movimientos no se pueden editar y no avisan:** las reglas
  `no_update_inventory_movements` / `no_delete_inventory_movements` descartan la
  operación en silencio (`UPDATE 0`, sin error). Toda corrección va con movimientos
  compensatorios. Los lotes sí se actualizan: son estado, no historia.
- **Deuda registrada:** el envío no llega a la factura (se factura por debajo de lo
  cobrado), no hay botón «Emitir» separado de «Cobrar», y `warehouseId` sigue
  siendo opcional al ingresar mercancía.

## [2026-07-06] update | CxC: gate de anulación y modal de pago con toggle

- **Regla 10 (nueva):** anular una factura cuya CxC tiene recibos ACTIVE se rechaza con
  409 `RECEIVABLE_HAS_ACTIVE_PAYMENTS` — el listener síncrono de finance lanza la
  excepción y revierte toda la transacción del cancel (incluida la nota crédito).
  Los recibos deben anularse primero con su rastro. `CANCELLED` en la CxC solo lo
  asigna el sistema al anularse la factura; no existe cancelación directa de CxC.
- **Modal unificado:** fila "Pagar" (única acción en PENDING/PARTIALLY_PAID) abre modo
  puntual con toggle "Pagar total" (default, monto bloqueado) | "Abono parcial"
  (validación en vivo; == saldo sugiere sin bloquear; > saldo bloquea). El flujo FIFO
  multi-factura se movió a la ficha del cliente ("$ Registrar abono"). Tres caminos,
  un solo recibo por el mismo endpoint — PAID/PARTIALLY_PAID se deriva solo del monto.

## [2026-07-06] ingest | Módulo Cuentas por Cobrar (V31)

- **CxC** (`accounts_receivable`, en finance junto a accounts_payable): 1 por factura
  (UNIQUE invoice_id), nace al emitir la factura y sale de cartera (CANCELLED) al
  anularla — integración por eventos síncronos de Spring para evitar ciclo de beans
  sales↔finance. Estados derivados PENDING/PARTIALLY_PAID/PAID, nunca asignados a mano.
- **Recibos de caja** (`payment_receipts` RC-NNNNNN por secuencia BD +
  `receipt_applications` multi-factura): documento de auditoría sin soft delete,
  se anulan con VOIDED + motivo/usuario/fecha. Un pago parcial nunca modifica la
  factura: el recibo se espeja vía SalesInvoiceService (única fuente de estados).
  Anular revierte CxC + factura y crea movimiento financiero inverso.
- Validaciones: suma de aplicaciones == monto, abono ≤ saldo
  (`PaymentExceedsBalanceException` → 422 PAYMENT_EXCEEDS_BALANCE), mismo cliente.
  Aging CURRENT/1-30/31-60/+60 sobre saldo pendiente y due_date original.
- Backfill V31: CxC por factura emitida existente + un recibo legado por cada pago
  previo (cartera 100% derivada de recibos ACTIVE desde el día uno).
- Endpoints SUPERVISOR/ADMIN; los legados de pago de facturación ahora generan RC.
- Frontend: página Cuentas por Cobrar (KPIs, cartera, aging) y RegisterPaymentModal
  compartido con Facturación (distribución FIFO editable).

## [2026-07-03] ingest | Facturación completa (V29) + Módulo Clientes (V30)

- **Facturación** (`sales_invoices` extendida): ciclo BORRADOR→EMITIDA→PAGO_PARCIAL→PAGADA,
  CANCELADA con nota crédito (NC-NNNNNN, `credit_notes` + secuencia); VENCIDA derivada
  (`dueDate` + estado abierto), nunca persistida. Líneas con descuento e IVA por tarifa
  (0/5/19%, default 0% pescado exento), pagos parciales (`sales_invoice_payments`),
  historial auditable (`sales_invoice_history`). Factura desde pedido nace en BORRADOR
  (decisión del usuario 2026-07-02); correo pospuesto.
- Filtros combinables server-side (`GET /sales-invoices/search` + `/summary` con KPIs
  filtrados), detalle completo, PDF con OpenPDF (`/{id}/pdf`, NC incluida) con pie
  "Documento no validado ante DIAN" mientras no haya CUFE.
- **Clientes** (`customers` extendida V30): documento fiscal único parcial
  (NIT/CC/CE/PASSPORT), razón social, ciudad, plazo de pago por defecto. Métricas al
  vuelo (compras, facturado, ticket, frecuencia, saldo) y segmentación
  NUEVO/RECURRENTE/EN_RIESGO/INACTIVO con umbrales en `app.customers.segmentation.*`.
- Frontend: página Facturación reescrita (filtros con chips/URL, detalle, pagos, PDF),
  nueva página Clientes (KPIs por segmento, ficha con gráfica 12 meses — Recharts),
  integraciones cruzadas factura↔cliente↔pedido con alta inline.
- Tests: ciclo de factura (totales/estados) y reglas de segmentación.

## [2026-07-03] ingest | Módulo Sales MVP: pedidos por canal público y administrativo (V27)

- Primer backend real del módulo Sales (REQ-VEN-001), patrón espejo de procurement:
  `customers` (anónimos/identificados), `sales_orders` (SO-NNNNNN), `sales_order_lines`
  (snapshot nombre+precio), `sales_order_links` (token administrado por la empresa)
- Dos canales, misma entidad y mismo estado inicial PENDING; transiciones validadas
  PENDING→CONFIRMED|CANCELLED, CONFIRMED→DELIVERED|CANCELLED (ciclo adoptado del
  prototipo — pendiente de Gherkin formal); sin descuento de stock en el MVP
- Canal público `/api/v1/public/orders/{token}` sin JWT (permitAll), validado por enlace activo
- Frontend: Sales.tsx con datos reales (sustituye el mock), gestión de enlace público,
  y página pública `/pedido/{token}` accesible sin login (excepción al gate de auth en App.tsx)
- created_by = email del usuario del ERP en canal admin; cliente anónimo válido en ambos

## [2026-07-03] ingest | Módulo Project: QA con trazabilidad completa (V22–V25, 5 etapas)

- **Etapa 1 (V22)**: ciclos de prueba `qa_test_runs` (RUN-NN, tipo, build, ambiente, OPEN/CLOSED) con alcance dinámico (TAG/EPIC/STORIES) materializado en items; snapshot JSONB inmutable del Gherkin en cada ejecución; `story_scenarios.version` (incrementa al editar), `tags text[]`, `is_active`
- **Etapa 2**: árbol de trazabilidad `GET /qa/test-runs/{id}/tree` (Run→Épica→Historia→Escenario→Ejecución), cobertura `GET /qa/coverage` (huecos de QA por épica), historial inverso `GET /user-stories/{id}/qa-history`; UI de ciclos en la pestaña QA + widget de cobertura; QaTab extraído a `components/`
- **Etapa 3 (V23/V24)**: máquina de estados de historias validada en backend (409 en transiciones inválidas; DONE solo por derivación de QA; BLOCKED recuerda estado previo; `force=true` administrativo); RNF REVIEW→DONE; reglas laxas en épicas/tasks; `executed_by_principal` = email del JWT; V24 fija `req_id` único solo entre activas
- **Etapa 4 (V25)**: evidencia adjunta PNG/JPEG/PDF ≤5MB (`qa_execution_attachments`, almacenamiento local `app.uploads.dir`); `ScenarioType.NFR_CHECK` autogenerable desde el criterio medible — los RNF recorren el mismo ciclo de QA
- **Etapa 5**: 34 tests del módulo (unit + integración MockMvc); paginación `page/size` y búsqueda `q` retrocompatibles en historias/tasks/ejecuciones; DashboardTab/ConfigTab extraídos + hook `useProjectData`
- Página [[modules/project/module]] actualizada con el nuevo modelo, API y deuda restante
- Verificación por etapa: 21+16+19+9 checks de API, 9 de paginación, Playwright sobre la UI

## [2026-07-03] update | Documentación completa del módulo Project + fix V21

- Creada página [[modules/project/module]] con el detalle completo del módulo de seguimiento de proyecto: modelo de datos (V14–V21), reglas de negocio de QA, API, pestañas del frontend, flujo del equipo y deuda técnica conocida
- INDEX.md actualizado con la fila del módulo Project
- Migración **V21**: la unicidad de `epics.code` pasa a índice parcial (solo épicas activas) — el UNIQUE global chocaba con soft delete y rompía la autogeneración de códigos EP-NN

## [2026-07-02] ingest | Módulo Project: Épicas como entidad + proceso de QA (migración V20)

- **Épicas** promovidas de texto libre (`user_stories.epic`) a entidad de primera clase: tabla `epics` con `code` (EP-NN autogenerado), `name`, `objective`, `success_criteria`, `module`, `priority`, `status` (PLANNED/IN_PROGRESS/DONE/ON_HOLD)
- Migración V20 convierte las épicas existentes automáticamente y vincula `user_stories.epic_id` (FK)
- **Tasks ↔ Historias**: nuevo FK `project_tasks.user_story_id` (antes solo texto `linked_requirement_id`, que se mantiene sincronizado por compatibilidad)
- **Proceso de QA** sobre los escenarios Gherkin (criterios de aceptación de cada historia):
  - Tabla `scenario_test_executions`: historial inmutable (solo INSERT) de ejecuciones PASS/FAIL/BLOCKED/SKIPPED con notas, ejecutor y task BUG opcional
  - `StoryStatus` extendido: `READY_FOR_QA`, `IN_QA`, `QA_FAILED` (además de los existentes)
  - Derivación automática de estado: FAIL → `QA_FAILED` (+ task BUG opcional asignada a dev); todos los escenarios con último resultado PASS → `DONE`; parcial → `IN_QA`
  - `TaskType` extendido con `BUG`
- API: `/api/v1/epics` (CRUD + PATCH status), `/api/v1/user-stories/{id}/test-executions` (GET historial, POST por escenario)
- Frontend: pestaña **QA** nueva en Project Tracker (KPIs, panel de ejecución por escenario, envío a QA); pestaña Requisitos reorganizada con tarjetas de épica (progreso historias done/total); modal de tarea ahora vincula historias por select
- Flujo del equipo: Manuel (DEV) desarrolla → "Enviar a QA" → Iskian (QA) ejecuta escenarios → FAIL crea BUG para Manuel → re-test → DONE automático

## [2026-06-24] update | HU-001 validado y corregido contra código real (flujo completo)

- Leídos `ProductRequest.java` y `GlobalExceptionHandler.java` para verificar comportamiento exacto
- Corrección crítica: `IllegalArgumentException` → HTTP **409 CONFLICT** (no 400); lo confirma el handler en `GlobalExceptionHandler`
- Validaciones `@NotBlank`/`@NotNull`/`@DecimalMin` fallidas → HTTP 400 `VALIDATION_ERROR` (vía `MethodArgumentNotValidException`)
- HU-001 reescrito con flujo UX completo (10 pasos de apertura → guardar exitoso; flujo de error)
- Agregada tabla de campos completa con columna de anotación backend real
- Agregada tabla de validaciones con HTTP codes exactos
- HU-002 corregido: HTTP 409 en todos los escenarios y en la tabla de comportamiento
- `description` documentado como "no expuesto en UI actual" (campo existe en backend pero se envía null)
- `purchaseCost` documentado como "no expuesto en UI" (se captura automáticamente en recepciones)

## [2026-06-24] update | HU-001 reescrito + HU-002 + HU-003 desde código real

- HU-001 reescrito basado en código real (`ProductController.java`, `ProductService.java`, `Drawer.tsx`):
  - Corregido rol: OPERADOR NO puede crear productos (solo SUPERVISOR y ADMIN)
  - Corregido HTTP code para nombre duplicado: es 400 (no 409) porque `IllegalArgumentException` → HTTP 400
  - Corregido: `purchaseCost` NO tiene campo en el formulario de creación; hay banner informativo en sección Precios
  - Corregido: imagen con archivo local es "solo vista previa" — no se persiste al servidor
  - Agregado: categoría fiscal deshabilitada (próximamente)
  - Agregado: creación inline de categoría documentada como flujo alternativo C
- Creado HU-002: rechazo por nombre duplicado — comportamiento real del backend y frontend
- Creado HU-003: crear categoría inline desde el Drawer — flujo UX real con autoFocus, Enter y manejo de errores
- INDEX actualizado con 3 user stories bajo Catalog

## [2026-06-24] ingest | HU-001 — Crear Producto

- Creado primer documento de historia de usuario en `modules/catalog/user-stories/HU-001-crear-producto.md`
- Cubre: precondiciones, 14 campos del formulario, flujo principal, 4 flujos alternativos, 10 criterios de aceptación, 8 reglas de negocio, validaciones API, diseño UX e implementación técnica
- Refleja los campos reales de `ProductRequest.java` y la lógica de costos de V9 (`purchase_cost_last`, `average_cost`)
- Creada estructura `modules/catalog/user-stories/` para futuras HU del módulo
- INDEX actualizado con sección "Historias de usuario"

## [2026-06-24] update | Valoración de inventario por Costo Promedio Ponderado

- Migración V9: columnas `purchase_cost_last` y `average_cost` en `products`; `previous_average_cost` y `new_average_cost` en `inventory_movements`
- `Product.java`: nuevos campos + método `applyEntryAndRecalculateCost()` con fórmula CPP
- `InventoryService`: `registerEntry()` y `registerAdjustment()` recalculan costo promedio en movimientos positivos
- `ProductResponse` y `MovementResponse` exponen los nuevos campos
- Frontend: `ProductDto` y `ProductDetailModal` muestran "Último costo de compra" y "Costo promedio ponderado"

## [2026-06-21] decision | Convención: nombres en código en inglés

- Todos los identificadores de código (tablas SQL, columnas, clases Java, campos, enums, DTOs) pasan a inglés
- Lenguaje ubicuo del negocio (documentación, comentarios) permanece en español
- Impacto: `Usuario` → `User`, `Producto` → `Product`, `TipoMovimiento` → `MovementType`, `OPERADOR` → `OPERATOR`, etc.
- Wiki actualizado: entities/user.md, entities/product.md, entities/movement.md, entities/lot.md, database.md, backend-layers.md
- CLAUDE.MD actualizado con la convención

## [2026-06-21] ingest | Backend Spring Boot inicializado

- Proyecto creado con Spring Boot 3.5.0 + Java 17 (Gradle Wrapper)
- Módulo Identity: `User`, `RefreshToken`, JWT auth (login/refresh/logout), BCrypt cost 12, `DataInitializer` (admin@sapiens.com)
- Módulo Catalog: `Product`, `Category`, CRUD completo con paginación y soft delete
- Módulo Inventory scaffolding: `MovementType`, `InsufficientStockException`
- Migraciones Flyway: V1 (identity schema), V2 (catalog schema)
- `docker-compose.yml` para PostgreSQL 16 en :5432
- Tests manuales verificados: health check, login, productos CRUD
- Build: `./gradlew build -x test` ✓, `./gradlew bootRun` ✓

## [2026-06-21] ingest | Implementación del frontend React

- Scaffolding completo del frontend en `frontend/` con Vite + React 18 + TypeScript + Zustand
- Stack alineado con `architecture/frontend-structure.md`: features por página, shared components, store, api/
- Dependencias: `zustand`, `@tanstack/react-query`, `axios`
- 8 vistas implementadas como UI prototype con datos mock:
  - Dashboard (KPIs, gráficos, top productos, stock bajo, vencimientos)
  - Inventory (tabla de productos con lotes, SKUs, estado de stock)
  - Purchases (órdenes de compra)
  - Sales (órdenes de venta)
  - Cash Register (sesión de caja, movimientos, métodos de pago)
  - Invoicing (facturas con AR, vencidas, cobradas)
  - Accounting (P&L, cashflow, AR/AP)
  - Expenses (gastos por categoría y método)
- Infraestructura de backend preparada: `api/client.ts` (Axios + JWT interceptor), `api/queryClient.ts`
- `shared/types.ts` con tipos compartidos del dominio (PaginatedResponse, ErrorResponse, enums)
- UI fiel al diseño `Marisqueria ERP.dc.html`: light/dark theme, multi-idioma (EN/ES/PT)
- **Nota**: INV-001 visible en formulario de producto (stock readonly, ajustar vía movimientos)

## [2026-06-21] refactor | Reestructuración completa del wiki

- Migración de estructura plana a estructura modular por Bounded Context (DDD)
- Creada jerarquía: `_meta/`, `overview/`, `modules/`, `architecture/`, `decisions/`
- Módulos definidos: Catalog, Inventory, Procurement, Sales, Finance, Reports, Identity
- Documentados 5 ADRs fundacionales
- Creado glosario de lenguaje ubicuo
- Creados flujos de integración entre módulos
- CLAUDE.MD reescrito como archivo de memoria del proyecto
- Documentación previa migrada a nueva estructura

## [2026-06-21] init | Creación inicial del wiki

- Estructura inicial plana: `domain/`, `architecture/`, `api/`, `decisions/`
- Entidades documentadas: Producto, Lote, MovimientoInventario, Proveedor, Venta, Alerta
- ADR-001: Gradle Wrapper registrado
