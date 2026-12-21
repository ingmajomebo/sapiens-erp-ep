package com.sapiens.erp.modules.marketplace;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.sapiens.erp.modules.catalog.api.dto.ProductRequest;
import com.sapiens.erp.modules.catalog.domain.ProductType;
import com.sapiens.erp.modules.catalog.domain.UnitOfMeasure;
import com.sapiens.erp.modules.identity.domain.PermissionRepository;
import com.sapiens.erp.modules.inventory.api.dto.EntryRequest;
import com.sapiens.erp.modules.marketplace.application.MarketplaceOrderService;
import com.sapiens.erp.modules.marketplace.domain.*;
import com.sapiens.erp.support.FakeMarketplaceProvider;
import com.sapiens.erp.support.TestSecurity;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.web.servlet.request.RequestPostProcessor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/**
 * Pedidos que llegan de Rappi y DiDi.
 *
 * <p>Lo que se comprueba aquí es lo que puede costar plata: que un pedido no se
 * registre dos veces cuando la plataforma reintenta, que aceptar saque el
 * pescado de la nevera una sola vez, y que un producto sin equivalencia deje el
 * pedido parado y visible en vez de vender otra cosa.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Transactional
@DisplayName("Plataformas — pedidos de Rappi y DiDi")
class MarketplaceOrderIntegrationTest {

    @Autowired MockMvc mockMvc;
    @Autowired ObjectMapper mapper;
    @Autowired PermissionRepository permissionRepository;
    @Autowired MarketplaceOrderService orderService;
    @Autowired Map<MarketplacePlatform, MarketplaceProvider> providers;
    @Autowired JdbcTemplate jdbcTemplate;

    private RequestPostProcessor admin;
    private FakeMarketplaceProvider rappi;
    private FakeMarketplaceProvider didi;

    /**
     * Sustituye las plataformas reales por las de mentira. El mapa es un bean
     * propio y no una colección que Spring arme sola, así que basta con marcar
     * este como primario.
     */
    @TestConfiguration
    static class PlataformasDeMentira {
        @Bean
        @Primary
        Map<MarketplacePlatform, MarketplaceProvider> marketplaceProvidersDePrueba() {
            Map<MarketplacePlatform, MarketplaceProvider> m = new EnumMap<>(MarketplacePlatform.class);
            m.put(MarketplacePlatform.RAPPI, new FakeMarketplaceProvider(MarketplacePlatform.RAPPI));
            m.put(MarketplacePlatform.DIDI, new FakeMarketplaceProvider(MarketplacePlatform.DIDI));
            return m;
        }
    }

    @BeforeEach
    void setUp() {
        admin = TestSecurity.admin(permissionRepository);
        rappi = (FakeMarketplaceProvider) providers.get(MarketplacePlatform.RAPPI);
        didi = (FakeMarketplaceProvider) providers.get(MarketplacePlatform.DIDI);
        rappi.aceptados.clear();
        rappi.rechazados.clear();
        rappi.listos.clear();
    }

    // ── ayudantes ────────────────────────────────────────────────────────────

    private UUID categoria() throws Exception {
        MvcResult res = mockMvc.perform(post("/api/v1/categories")
                        .with(admin).param("name", "Pescados-" + UUID.randomUUID()))
                .andExpect(status().isCreated()).andReturn();
        return UUID.fromString(json(res).get("id").asText());
    }

    private UUID producto(String nombre, String precioVenta) throws Exception {
        ProductRequest req = new ProductRequest(nombre + "-" + UUID.randomUUID(), categoria(), null,
                UnitOfMeasure.KG, BigDecimal.ZERO, null, null, null, ProductType.RAW_MATERIAL,
                null, new BigDecimal(precioVenta), true, "main", null, null, null, null, null, null);
        MvcResult res = mockMvc.perform(post("/api/v1/products").with(admin)
                        .contentType(MediaType.APPLICATION_JSON).content(mapper.writeValueAsString(req)))
                .andExpect(status().isCreated()).andReturn();
        return UUID.fromString(json(res).get("id").asText());
    }

    private void entrada(UUID productId, String cantidad) throws Exception {
        EntryRequest req = new EntryRequest(productId, new BigDecimal(cantidad), new BigDecimal("20000"),
                LocalDate.now(), null, "COMPRA-TEST", null, "test", null);
        mockMvc.perform(post("/api/v1/inventory/entries").with(admin)
                        .contentType(MediaType.APPLICATION_JSON).content(mapper.writeValueAsString(req)))
                .andExpect(status().isCreated());
    }

    private BigDecimal stock(UUID productId) throws Exception {
        MvcResult res = mockMvc.perform(get("/api/v1/inventory/stock/" + productId).with(admin))
                .andExpect(status().isOk()).andReturn();
        return new BigDecimal(json(res).get("currentStock").asText());
    }

    private void equivalencia(MarketplacePlatform plataforma, String sku, UUID productId) throws Exception {
        String body = mapper.writeValueAsString(Map.of(
                "platform", plataforma.name(), "externalSku", sku, "productId", productId.toString()));
        mockMvc.perform(post("/api/v1/marketplace/mappings").with(admin)
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isOk());
    }

    private IncomingOrder pedido(MarketplacePlatform plataforma, String externalId,
                                 String sku, String cantidad, String precio) {
        return new IncomingOrder(plataforma, externalId, "A-12", "tienda-1", Instant.now(),
                true, "Cliente de prueba", "3001234567", "Calle 10 # 43-20", null,
                new BigDecimal(precio).multiply(new BigDecimal(cantidad)),
                List.of(new IncomingOrder.IncomingLine(sku, "Pargo", new BigDecimal(cantidad),
                        new BigDecimal(precio), null)));
    }

    private JsonNode json(MvcResult res) throws Exception {
        return mapper.readTree(res.getResponse().getContentAsString());
    }

    // ── pruebas ──────────────────────────────────────────────────────────────

    @Test
    @DisplayName("un pedido de la plataforma se convierte en venta con su canal y su precio")
    void elPedidoSeConvierteEnVenta() throws Exception {
        UUID pargo = producto("Pargo", "50000");
        equivalencia(MarketplacePlatform.RAPPI, "RAPPI-PARGO", pargo);

        // La plataforma lo cobró a 62.000, por encima del precio de mostrador.
        MarketplaceOrder registrado = orderService.ingest(
                pedido(MarketplacePlatform.RAPPI, "ext-1", "RAPPI-PARGO", "2", "62000"), "{}");

        assertThat(registrado.getStatus()).isEqualTo(MarketplaceOrderStatus.RECEIVED);
        assertThat(registrado.getSalesOrderId()).isNotNull();

        MvcResult venta = mockMvc.perform(get("/api/v1/sales-orders/" + registrado.getSalesOrderId()).with(admin))
                .andExpect(status().isOk()).andReturn();
        assertThat(json(venta).get("channel").asText()).isEqualTo("RAPPI");
        assertThat(new BigDecimal(json(venta).get("total").asText()))
                .as("se guarda lo que el cliente pagó en la app, no el precio de lista")
                .isEqualByComparingTo(new BigDecimal("124000"));
    }

    @Test
    @DisplayName("el mismo pedido dos veces no crea dos ventas")
    void elMismoPedidoNoSeDuplica() throws Exception {
        UUID pargo = producto("Pargo", "50000");
        equivalencia(MarketplacePlatform.RAPPI, "RAPPI-PARGO", pargo);
        IncomingOrder entrante = pedido(MarketplacePlatform.RAPPI, "ext-repetido", "RAPPI-PARGO", "1", "50000");

        MarketplaceOrder primera = orderService.ingest(entrante, "{}");
        MarketplaceOrder segunda = orderService.ingest(entrante, "{}");

        assertThat(segunda.getId()).isEqualTo(primera.getId());
        assertThat(segunda.getSalesOrderId()).isEqualTo(primera.getSalesOrderId());
    }

    @Test
    @DisplayName("un producto sin equivalencia deja el pedido parado, no lo pierde")
    void sinEquivalenciaElPedidoQuedaFallido() {
        MarketplaceOrder registrado = orderService.ingest(
                pedido(MarketplacePlatform.RAPPI, "ext-sin-mapa", "DESCONOCIDO", "1", "50000"),
                "{\"id\":\"ext-sin-mapa\"}");

        assertThat(registrado.getStatus()).isEqualTo(MarketplaceOrderStatus.FAILED);
        assertThat(registrado.getSalesOrderId()).isNull();
        assertThat(registrado.getFailureReason()).contains("DESCONOCIDO");
        assertThat(registrado.getRawPayload())
                .as("el cuerpo original se conserva para poder reintentarlo")
                .contains("ext-sin-mapa");
    }

    @Test
    @DisplayName("aceptar descuenta inventario y se lo dice a la plataforma")
    void aceptarDescuentaInventario() throws Exception {
        UUID pargo = producto("Pargo", "50000");
        entrada(pargo, "10.000");
        equivalencia(MarketplacePlatform.RAPPI, "RAPPI-PARGO", pargo);
        MarketplaceOrder registrado = orderService.ingest(
                pedido(MarketplacePlatform.RAPPI, "ext-aceptar", "RAPPI-PARGO", "3", "60000"), "{}");

        mockMvc.perform(post("/api/v1/marketplace/orders/" + registrado.getId() + "/accept").with(admin))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("ACCEPTED"));

        assertThat(stock(pargo)).isEqualByComparingTo(new BigDecimal("7.000"));
        assertThat(rappi.aceptados).containsExactly("ext-aceptar");
    }

    @Test
    @DisplayName("si no alcanza el pescado, aceptar falla y el pedido sigue sin responder")
    void sinStockNoSeAcepta() throws Exception {
        UUID pargo = producto("Pargo", "50000");
        entrada(pargo, "1.000");
        equivalencia(MarketplacePlatform.RAPPI, "RAPPI-PARGO", pargo);
        MarketplaceOrder registrado = orderService.ingest(
                pedido(MarketplacePlatform.RAPPI, "ext-sin-stock", "RAPPI-PARGO", "5", "60000"), "{}");

        mockMvc.perform(post("/api/v1/marketplace/orders/" + registrado.getId() + "/accept").with(admin))
                .andExpect(status().isUnprocessableEntity());

        assertThat(rappi.aceptados)
                .as("no se le promete al cliente un pescado que no hay")
                .isEmpty();
    }

    @Test
    @DisplayName("rechazar exige decir por qué y cancela la venta")
    void rechazarExigeMotivo() throws Exception {
        UUID pargo = producto("Pargo", "50000");
        equivalencia(MarketplacePlatform.RAPPI, "RAPPI-PARGO", pargo);
        MarketplaceOrder registrado = orderService.ingest(
                pedido(MarketplacePlatform.RAPPI, "ext-rechazo", "RAPPI-PARGO", "1", "60000"), "{}");

        mockMvc.perform(post("/api/v1/marketplace/orders/" + registrado.getId() + "/reject").with(admin)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"reason\":\"\"}"))
                .andExpect(status().isBadRequest());

        mockMvc.perform(post("/api/v1/marketplace/orders/" + registrado.getId() + "/reject").with(admin)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"reason\":\"Se acabó el pargo\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("REJECTED"))
                .andExpect(jsonPath("$.salesOrderStatus").value("CANCELLED"));

        assertThat(rappi.rechazados).containsExactly("ext-rechazo");
    }

    @Test
    @DisplayName("si la plataforma cancela un pedido aceptado, el pescado vuelve al inventario")
    void cancelarDesdeLaPlataformaRepone() throws Exception {
        UUID pargo = producto("Pargo", "50000");
        entrada(pargo, "10.000");
        equivalencia(MarketplacePlatform.DIDI, "DIDI-PARGO", pargo);
        MarketplaceOrder registrado = orderService.ingest(
                pedido(MarketplacePlatform.DIDI, "ext-cancelado", "DIDI-PARGO", "4", "60000"), "{}");
        orderService.accept(registrado.getId(), 15);
        assertThat(stock(pargo)).isEqualByComparingTo(new BigDecimal("6.000"));

        orderService.cancelFromPlatform(MarketplacePlatform.DIDI, "ext-cancelado", "El cliente se arrepintió");

        assertThat(stock(pargo))
                .as("se repone con un ajuste positivo; el egreso no se borra")
                .isEqualByComparingTo(new BigDecimal("10.000"));
    }

    @Test
    @DisplayName("reintentar después de crear la equivalencia que faltaba")
    void reintentarDespuesDeCrearLaEquivalencia() throws Exception {
        UUID pargo = producto("Pargo", "50000");
        IncomingOrder entrante = pedido(MarketplacePlatform.RAPPI, "ext-reintento", "RAPPI-NUEVO", "2", "60000");
        MarketplaceOrder fallido = orderService.ingest(entrante, "{}");
        assertThat(fallido.getStatus()).isEqualTo(MarketplaceOrderStatus.FAILED);

        equivalencia(MarketplacePlatform.RAPPI, "RAPPI-NUEVO", pargo);
        rappi.webhookDevuelve = entrante;   // lo que devolverá al releer el cuerpo guardado

        mockMvc.perform(post("/api/v1/marketplace/orders/" + fallido.getId() + "/retry").with(admin))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("RECEIVED"))
                .andExpect(jsonPath("$.salesOrderId").isNotEmpty());
    }

    @Test
    @DisplayName("el webhook sin firma válida se rechaza")
    void webhookSinFirmaValida() throws Exception {
        didi.firmaInvalida = true;
        try {
            mockMvc.perform(post("/api/v1/public/marketplace/didi/orders")
                            .contentType(MediaType.APPLICATION_JSON).content("{\"order_id\":\"x\"}"))
                    .andExpect(status().isUnauthorized());
        } finally {
            didi.firmaInvalida = false;
        }
    }

    @Test
    @DisplayName("el webhook firmado registra el pedido")
    void webhookFirmadoRegistraElPedido() throws Exception {
        UUID pargo = producto("Pargo", "50000");
        equivalencia(MarketplacePlatform.DIDI, "DIDI-PARGO", pargo);
        didi.webhookDevuelve = pedido(MarketplacePlatform.DIDI, "ext-webhook", "DIDI-PARGO", "1", "60000");
        try {
            mockMvc.perform(post("/api/v1/public/marketplace/didi/orders")
                            .contentType(MediaType.APPLICATION_JSON).content("{\"order_id\":\"ext-webhook\"}"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.status").value("received"));

            assertThat(orderService.list(MarketplacePlatform.DIDI, null))
                    .extracting(MarketplaceOrder::getExternalId)
                    .contains("ext-webhook");
        } finally {
            didi.webhookDevuelve = null;
        }
    }

    @Test
    @DisplayName("la diferencia entre lo que cobró la plataforma y lo que suma el ERP se muestra")
    void seMuestraLaDiferenciaDeTotales() throws Exception {
        UUID pargo = producto("Pargo", "50000");
        equivalencia(MarketplacePlatform.RAPPI, "RAPPI-PARGO", pargo);
        // La plataforma dice que cobró 70.000 pero las líneas suman 60.000:
        // la diferencia es su domicilio o su comisión, y hay que verla.
        IncomingOrder entrante = new IncomingOrder(MarketplacePlatform.RAPPI, "ext-brecha", "B-1",
                "tienda-1", Instant.now(), true, "Cliente", "3001234567", "Calle 10", null,
                new BigDecimal("70000"),
                List.of(new IncomingOrder.IncomingLine("RAPPI-PARGO", "Pargo",
                        BigDecimal.ONE, new BigDecimal("60000"), null)));
        MarketplaceOrder registrado = orderService.ingest(entrante, "{}");

        MvcResult res = mockMvc.perform(
                        get("/api/v1/marketplace/orders/" + registrado.getId()).with(admin))
                .andExpect(status().isOk()).andReturn();

        assertThat(new BigDecimal(json(res).get("totalGap").asText()))
                .isEqualByComparingTo(new BigDecimal("10000"));
    }

    /**
     * Esta prueba existe por un fallo real: el controlador se protegió con
     * {@code hasAnyRole(...)} y pasó verde, porque {@link TestSecurity#admin} añade
     * {@code ROLE_ADMIN} además de los permisos. Por HTTP el token solo lleva códigos
     * de permiso, así que la pantalla devolvía 403 a todo el mundo. Aquí el usuario
     * lleva únicamente los códigos, como en producción.
     */
    @Test
    @DisplayName("la pantalla se abre con los permisos de la base, sin ningún ROLE_")
    void losPermisosDeLaBaseAbrenLaPantalla() throws Exception {
        for (String codigo : List.of("MARKETPLACE_VIEW", "MARKETPLACE_ORDER_RESPOND",
                "MARKETPLACE_MAPPING_MANAGE")) {
            assertThat(permissionRepository.findAll())
                    .as("permiso %s sembrado por una migración", codigo)
                    .anyMatch(perm -> codigo.equals(perm.getCode()));
        }

        RequestPostProcessor soloPermisos = user("mostrador")
                .authorities(new SimpleGrantedAuthority("MARKETPLACE_VIEW"),
                        new SimpleGrantedAuthority("MARKETPLACE_ORDER_RESPOND"));

        mockMvc.perform(get("/api/v1/marketplace/status").with(soloPermisos))
                .andExpect(status().isOk());
        mockMvc.perform(get("/api/v1/marketplace/orders").with(soloPermisos))
                .andExpect(status().isOk());

        // Y sin permiso no se abre: el filtro de verdad filtra.
        mockMvc.perform(get("/api/v1/marketplace/orders").with(TestSecurity.sinPermisos()))
                .andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("el del mostrador no toca las equivalencias")
    void elOperadorNoGestionaEquivalencias() throws Exception {
        RequestPostProcessor mostrador = user("mostrador")
                .authorities(new SimpleGrantedAuthority("MARKETPLACE_VIEW"),
                        new SimpleGrantedAuthority("MARKETPLACE_ORDER_RESPOND"));

        mockMvc.perform(post("/api/v1/marketplace/mappings").with(mostrador)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"platform\":\"RAPPI\",\"externalSku\":\"X\",\"productId\":\""
                                + UUID.randomUUID() + "\"}"))
                .andExpect(status().isForbidden());
    }

    /**
     * La pantalla, pedida como la pide el navegador: sin transacción abierta.
     *
     * <p>El resto de la clase va dentro de una transacción, que deja la sesión de
     * Hibernate abierta y disimula los accesos perezosos. Así se coló un
     * {@code LazyInitializationException} al leer las líneas de la venta: verde en
     * las pruebas, 500 en el navegador. Esta prueba no tiene esa red, y por eso
     * limpia a mano lo que crea.
     */
    @Test
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    @DisplayName("el listado y el detalle se sirven sin transacción abierta")
    void laPantallaSeSirveSinTransaccion() throws Exception {
        UUID producto = null;
        UUID registrado = null;
        try {
            producto = producto("Pargo sin tx " + UUID.randomUUID(), "50000");
            equivalencia(MarketplacePlatform.DIDI, "SIN-TX-" + producto, producto);

            final UUID sku = producto;
            MarketplaceOrder orden = orderService.ingest(new IncomingOrder(
                    MarketplacePlatform.DIDI, "sin-tx-" + producto, "ST-1", "tienda-1",
                    Instant.now(), true, "Cliente", "3001234567", "Calle 10", null,
                    new BigDecimal("50000"),
                    List.of(new IncomingOrder.IncomingLine("SIN-TX-" + sku, "Pargo",
                            BigDecimal.ONE, new BigDecimal("50000"), null))), "{}");
            registrado = orden.getId();
            assertThat(orden.getSalesOrderId()).as("la venta se creó").isNotNull();

            MvcResult lista = mockMvc.perform(get("/api/v1/marketplace/orders").with(admin))
                    .andExpect(status().isOk()).andReturn();
            JsonNode propio = null;
            for (JsonNode n : json(lista)) {
                if (registrado.toString().equals(n.get("id").asText())) propio = n;
            }
            assertThat(propio).as("el pedido aparece en el listado").isNotNull();
            assertThat(new BigDecimal(propio.get("ownTotal").asText()))
                    .as("el total de la venta se leyó, no reventó")
                    .isEqualByComparingTo(new BigDecimal("50000"));

            mockMvc.perform(get("/api/v1/marketplace/orders/" + registrado).with(admin))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.salesOrderNumber").isNotEmpty())
                    .andExpect(jsonPath("$.customerName").value("Cliente"));

            // Las equivalencias leen el nombre del producto, que también es perezoso.
            mockMvc.perform(get("/api/v1/marketplace/mappings").with(admin))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$[0].productName").isNotEmpty());
        } finally {
            limpiar(registrado, producto);
        }
    }

    /** Borra lo que dejó la prueba sin transacción. No toca movimientos de inventario: no los crea. */
    private void limpiar(UUID marketplaceOrderId, UUID productoId) {
        if (marketplaceOrderId != null) {
            UUID ventaId = jdbcTemplate.query(
                    "SELECT sales_order_id FROM marketplace_orders WHERE id = ?",
                    rs -> rs.next() ? rs.getObject(1, UUID.class) : null, marketplaceOrderId);
            jdbcTemplate.update("DELETE FROM marketplace_orders WHERE id = ?", marketplaceOrderId);
            if (ventaId != null) {
                UUID clienteId = jdbcTemplate.query(
                        "SELECT customer_id FROM sales_orders WHERE id = ?",
                        rs -> rs.next() ? rs.getObject(1, UUID.class) : null, ventaId);
                jdbcTemplate.update(
                        "DELETE FROM sales_order_status_history WHERE sales_order_id = ?", ventaId);
                jdbcTemplate.update("DELETE FROM sales_order_lines WHERE sales_order_id = ?", ventaId);
                jdbcTemplate.update("DELETE FROM sales_orders WHERE id = ?", ventaId);
                if (clienteId != null) {
                    jdbcTemplate.update("DELETE FROM customers WHERE id = ?", clienteId);
                }
            }
        }
        if (productoId != null) {
            jdbcTemplate.update("DELETE FROM marketplace_product_mappings WHERE product_id = ?", productoId);
            // Borrado lógico: si la prueba registró una entrada, el producto tiene
            // movimientos de inventario, y esos no se borran nunca (invariante 2).
            jdbcTemplate.update("UPDATE products SET deleted_at = NOW() WHERE id = ?", productoId);
        }
    }

    /**
     * La plataforma no contesta al aceptar.
     *
     * <p>Como el inventario se descarga antes de responderle, todo tiene que
     * revertir junto: ni sale pescado ni el pedido queda como aceptado. Y el
     * mensaje tiene que decir qué pasó, no «Internal server error»: el 500 crudo
     * del cliente HTTP se escapaba hasta la pantalla.
     */
    @Test
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    @DisplayName("si la plataforma no responde, no se descuenta nada y se dice por qué")
    void siLaPlataformaNoRespondeNoSeDescuentaNada() throws Exception {
        UUID pargo = null;
        UUID registrado = null;
        try {
            pargo = producto("Pargo sin respuesta " + UUID.randomUUID(), "50000");
            entrada(pargo, "10.000");
            String sku = "RAPPI-SIN-RESPUESTA-" + pargo;
            equivalencia(MarketplacePlatform.RAPPI, sku, pargo);
            registrado = orderService.ingest(
                    pedido(MarketplacePlatform.RAPPI, "ext-sin-respuesta-" + pargo, sku, "3", "60000"),
                    "{}").getId();

            rappi.noResponde = true;
            try {
                mockMvc.perform(post("/api/v1/marketplace/orders/" + registrado + "/accept").with(admin))
                        .andExpect(status().isBadGateway())
                        .andExpect(jsonPath("$.message").value(
                                org.hamcrest.Matchers.containsString("la plataforma no respondió")));
            } finally {
                rappi.noResponde = false;
            }

            assertThat(stock(pargo)).as("no salió pescado")
                    .isEqualByComparingTo(new BigDecimal("10.000"));
            assertThat(orderService.find(registrado).getStatus())
                    .as("el pedido sigue esperando respuesta")
                    .isEqualTo(MarketplaceOrderStatus.RECEIVED);
        } finally {
            limpiar(registrado, pargo);
        }
    }
}
