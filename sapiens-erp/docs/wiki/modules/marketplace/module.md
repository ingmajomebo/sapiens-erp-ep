---
tags: [modulo, marketplace, rappi, didi, domicilios, integracion]
fecha: 2026-12-21
---

# Módulo: Marketplace (Plataformas de domicilios)

## Responsabilidad

Recibe los pedidos que entran por **Rappi** y **DiDi Food**, los convierte en
pedidos de venta del ERP y le responde a la plataforma: aceptar con tiempo de
preparación, rechazar con motivo, o avisar que está listo.

No es un módulo de venta: no fija precios ni decide promociones. Traduce lo que
manda una plataforma a lo que el ERP ya sabe hacer.

## Por qué existe

Sin esto, un pedido de Rappi se atiende mirando la tableta de Rappi y se teclea
a mano en el ERP, o no se teclea. Lo segundo es lo que pasa cuando hay fila: el
inventario deja de cuadrar y nadie sabe en qué momento dejó de hacerlo.

## Piezas

| Pieza | Dónde | Qué hace |
|-------|-------|----------|
| `MarketplaceProvider` | `marketplace/domain/` | El puerto. Lo único que conoce el dominio |
| `IncomingOrder` | `marketplace/domain/` | Pedido normalizado, igual venga de quien venga |
| `MarketplaceOrder` | `marketplace/domain/` | Rastro de cada pedido y su cuerpo original |
| `ProductChannelMapping` | `marketplace/domain/` | Qué producto del catálogo es cada código de la plataforma |
| `RappiProvider` | `marketplace/infrastructure/` | Adaptador de Rappi (OAuth2 + consulta periódica) |
| `DidiProvider` | `marketplace/infrastructure/` | Adaptador de DiDi (webhook firmado) |
| `PayloadReader` | `marketplace/infrastructure/` | Lectura tolerante del JSON de cada plataforma |
| `MarketplaceConfig` | `marketplace/infrastructure/` | **Único** sitio que arma la lista de plataformas |
| `MarketplaceOrderService` | `marketplace/application/` | Registrar, aceptar, rechazar, reintentar |
| `MarketplacePollingJob` | `marketplace/application/` | Le pregunta a Rappi si hay pedidos nuevos |

Mismo patrón que [[modules/sales/facturacion-electronica]]: el dominio habla con
una interfaz, nunca con una plataforma concreta. Agregar una plataforma =
escribir su adaptador + un `case` en `MarketplaceConfig`.

## Cómo entra un pedido

Las dos plataformas no empujan igual, y eso no se puede disimular:

- **DiDi** empuja por webhook a `POST /api/v1/public/marketplace/didi/orders`.
  El endpoint es público, así que exige firma **HMAC-SHA256** del cuerpo con el
  secreto compartido. Sin ese secreto la plataforma **no se enciende**.
- **Rappi** se consulta cada `MARKETPLACE_POLL_SECONDS` desde
  `MarketplacePollingJob`.

Los dos caminos terminan en `MarketplaceOrderService.ingest`, que es
**idempotente**: el índice único `(platform, external_id)` impide que un
reintento de la plataforma cree dos ventas.

## Invariantes propios

1. **Aceptar descarga el inventario ANTES de responderle a la plataforma.**
   Si no alcanza el pescado no se promete nada; si la plataforma no responde,
   revierte todo junto y el pedido queda igual que estaba.
2. **Un producto sin equivalencia no se adivina.** El pedido queda `FAILED`,
   visible, con su cuerpo original guardado para reintentarlo. Elegir «el
   producto más parecido» sacaría de la nevera un pescado que nadie pidió, y
   nadie se enteraría hasta el reclamo.
3. **El cuerpo original se guarda siempre**, incluso cuando la conversión falla.
   Es la única verdad de lo que llegó cuando hay un reclamo.
4. **Rechazar exige motivo.** Sin motivo no se rechaza.
5. **El inventario de un pedido de plataforma lo repone quien lo sacó.** La
   factura no vuelve a descontarlo: `SalesOrder.stockDischargedAt` marca que ya
   salió. Ver [[modules/inventory/module]].

## Estados

```
RECEIVED ──aceptar──▶ ACCEPTED ──listo──▶ (sigue el pedido de venta)
    │
    ├──rechazar──▶ REJECTED        (la venta queda cancelada)
    ├──la plataforma cancela──▶ CANCELLED  (repone con ajuste positivo)
    └──no se pudo convertir──▶ FAILED ──reintentar──▶ RECEIVED
```

## Permisos

Sembrados en `V62__marketplace_permissions.sql`.

| Permiso | Quién | Para qué |
|---------|-------|----------|
| `MARKETPLACE_VIEW` | ADMIN, SUPERVISOR, OPERATOR | Ver pedidos y equivalencias |
| `MARKETPLACE_ORDER_RESPOND` | ADMIN, SUPERVISOR, OPERATOR | Aceptar, rechazar, marcar listo |
| `MARKETPLACE_MAPPING_MANAGE` | ADMIN, SUPERVISOR | Gestionar equivalencias |

El del mostrador contesta los pedidos: es quien está ahí cuando entran. Las
equivalencias las deja a un supervisor, porque una equivalencia mal hecha
vende el producto equivocado en silencio.

## Configuración

Todo por variables de entorno; **ninguna credencial en la base de datos**. Una
credencial guardada en la base queda en los respaldos y en los registros de
cambios. Ver `deploy/env/*.env.example`.

```
MARKETPLACE_RAPPI_ENABLED=false
MARKETPLACE_RAPPI_CLIENTID=
MARKETPLACE_RAPPI_CLIENTSECRET=
MARKETPLACE_RAPPI_BASEURL=          # el dominio cambia por país
MARKETPLACE_RAPPI_STOREID=

MARKETPLACE_DIDI_ENABLED=false
MARKETPLACE_DIDI_APPID=
MARKETPLACE_DIDI_APPSECRET=
MARKETPLACE_DIDI_STOREID=
MARKETPLACE_DIDI_WEBHOOKSECRET=     # sin esto DiDi no se enciende
```

Sin configurar, el ERP funciona igual y la pantalla avisa que no hay ninguna
plataforma conectada. Una plataforma con configuración incompleta queda fuera
con un aviso en el registro, **sin tumbar el arranque**.

## Pendiente de verificar

⚠️ **Los nombres de campo y las rutas de las dos APIs no están contrastados con
la documentación oficial**: ninguno de los dos portales se abre sin contrato de
aliado firmado. Se construyeron con lo que las plataformas publican en abierto.

Por eso `PayloadReader` acepta varios nombres y varias formas del mismo dato
(el destinatario puede venir anidado, plano o como cadena suelta), y por eso el
cuerpo original se guarda entero.

**Antes de apuntar a producción hay que contrastarlos con la cuenta de aliado
real.** Contactos: portal `dev-portal.rappi.com` para Rappi;
`didiOpenApiSupport@didiglobal.com` para DiDi Food.

## Relacionado

- [[modules/sales/module]] — el pedido de venta que se crea, y el canal
- [[modules/inventory/module]] — la descarga y la reposición de stock
- [[modules/sales/facturacion-electronica]] — el mismo patrón de proveedor externo
