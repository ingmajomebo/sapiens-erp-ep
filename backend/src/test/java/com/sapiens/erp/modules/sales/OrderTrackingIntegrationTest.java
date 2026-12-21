package com.sapiens.erp.modules.sales;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.sapiens.erp.modules.catalog.api.dto.ProductRequest;
import com.sapiens.erp.modules.catalog.domain.ProductType;
import com.sapiens.erp.modules.catalog.domain.UnitOfMeasure;
import com.sapiens.erp.modules.identity.domain.PermissionRepository;
import com.sapiens.erp.modules.sales.api.dto.SalesOrderDtos.LineRequest;
import com.sapiens.erp.modules.sales.api.dto.SalesOrderDtos.PublicCreateRequest;
import com.sapiens.erp.modules.sales.domain.DeliveryMethod;
import com.sapiens.erp.support.TestSecurity;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.RequestPostProcessor;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/**
 * Seguimiento del pedido por el enlace público: el cliente consulta su pedido
 * sin cuenta y ve la hora de cada hito.
 *
 * Lo que se prueba aquí no lo cubría nada: antes de la V59 solo existía el
 * estado actual, así que «en preparación» no venía con una hora detrás.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Transactional
@DisplayName("Ventas — seguimiento del pedido público")
class OrderTrackingIntegrationTest {

    @Autowired MockMvc mockMvc;
    @Autowired ObjectMapper mapper;
    @Autowired PermissionRepository permissionRepository;

    private RequestPostProcessor admin;

    @BeforeEach
    void setUp() {
        admin = TestSecurity.admin(permissionRepository);
    }

    // ── helpers ──────────────────────────────────────────────────────────────

    private UUID createProduct() throws Exception {
        MvcResult cat = mockMvc.perform(post("/api/v1/categories")
                        .with(admin).param("name", "Pescados-" + UUID.randomUUID()))
                .andExpect(status().isCreated()).andReturn();
        UUID catId = UUID.fromString(json(cat).get("id").asText());

        ProductRequest req = new ProductRequest("Pargo-" + UUID.randomUUID(), catId, null,
                UnitOfMeasure.KG, BigDecimal.ZERO, null, null, null, ProductType.RAW_MATERIAL,
                null, new BigDecimal("50000"), true, "main", null, null, null, null, null, null);
        MvcResult res = mockMvc.perform(post("/api/v1/products").with(admin)
                        .contentType(MediaType.APPLICATION_JSON).content(mapper.writeValueAsString(req)))
                .andExpect(status().isCreated()).andReturn();
        return UUID.fromString(json(res).get("id").asText());
    }

    private String createLink() throws Exception {
        MvcResult res = mockMvc.perform(post("/api/v1/sales-order-links").with(admin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"label\":\"prueba de seguimiento\"}"))
                .andExpect(status().isCreated()).andReturn();
        return json(res).get("token").asText();
    }

    /** Crea el pedido por el enlace público y devuelve la respuesta completa. */
    private JsonNode placeOrder(String linkToken, UUID productId) throws Exception {
        PublicCreateRequest req = new PublicCreateRequest(
                "Cliente de prueba", null, "3001234567", null,
                DeliveryMethod.DELIVERY, "Carrera 43A # 1-50, Medellín",
                List.of(new LineRequest(productId, new BigDecimal("1.5"), null)));
        MvcResult res = mockMvc.perform(post("/api/v1/public/orders/" + linkToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(req)))
                .andExpect(status().isCreated()).andReturn();
        return json(res);
    }

    private JsonNode track(String trackingToken) throws Exception {
        MvcResult res = mockMvc.perform(get("/api/v1/public/orders/track/" + trackingToken))
                .andExpect(status().isOk()).andReturn();
        return json(res);
    }

    private void moveTo(UUID orderId, String status) throws Exception {
        mockMvc.perform(patch("/api/v1/sales-orders/" + orderId + "/status")
                        .with(admin).param("status", status))
                .andExpect(status().isOk());
    }

    private JsonNode json(MvcResult res) throws Exception {
        return mapper.readTree(res.getResponse().getContentAsString());
    }

    // ── tests ────────────────────────────────────────────────────────────────

    @Test
    @DisplayName("el pedido del enlace público nace con token de seguimiento")
    void pedidoPublicoTraeTokenDeSeguimiento() throws Exception {
        JsonNode order = placeOrder(createLink(), createProduct());

        assertThat(order.get("trackingToken").isNull())
                .as("sin token el cliente no puede volver a su pedido")
                .isFalse();
        assertThat(order.get("trackingToken").asText()).isNotBlank();
    }

    @Test
    @DisplayName("el seguimiento se consulta sin autenticación y trae el primer hito")
    void seguimientoSinAutenticacion() throws Exception {
        JsonNode order = placeOrder(createLink(), createProduct());

        JsonNode estado = track(order.get("trackingToken").asText());

        assertThat(estado.get("number").asText()).isEqualTo(order.get("orderNumber").asText());
        assertThat(estado.get("status").asText()).isEqualTo("RECEIVED");
        assertThat(estado.get("deliveryMethod").asText()).isEqualTo("DELIVERY");
        assertThat(estado.get("deliveryAddress").asText()).contains("Carrera 43A");
        assertThat(estado.get("contactPhone").asText()).isEqualTo("3001234567");
        assertThat(estado.get("timeline")).hasSize(1);
        assertThat(estado.get("timeline").get(0).get("status").asText()).isEqualTo("RECEIVED");
        assertThat(estado.get("timeline").get(0).get("at").isNull())
                .as("el hito sin hora no sirve para nada").isFalse();
    }

    @Test
    @DisplayName("cada cambio de estado suma un hito con su hora, en orden")
    void cadaCambioSumaUnHito() throws Exception {
        JsonNode order = placeOrder(createLink(), createProduct());
        UUID id = UUID.fromString(order.get("id").asText());

        moveTo(id, "PREPARING");
        moveTo(id, "DISPATCHED");

        JsonNode timeline = track(order.get("trackingToken").asText()).get("timeline");

        assertThat(timeline).hasSize(3);
        assertThat(timeline.get(0).get("status").asText()).isEqualTo("RECEIVED");
        assertThat(timeline.get(1).get("status").asText()).isEqualTo("PREPARING");
        assertThat(timeline.get(2).get("status").asText()).isEqualTo("DISPATCHED");
        // El orden lo da la hora, no el azar de la consulta.
        assertThat(timeline.get(0).get("at").asText())
                .isLessThanOrEqualTo(timeline.get(2).get("at").asText());
    }

    @Test
    @DisplayName("la cancelación deja su novedad en la línea de tiempo")
    void cancelacionDejaNovedad() throws Exception {
        JsonNode order = placeOrder(createLink(), createProduct());
        UUID id = UUID.fromString(order.get("id").asText());

        mockMvc.perform(patch("/api/v1/sales-orders/" + id + "/cancel").with(admin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"reason\":\"El cliente ya no lo necesita\"}"))
                .andExpect(status().isOk());

        JsonNode estado = track(order.get("trackingToken").asText());

        assertThat(estado.get("status").asText()).isEqualTo("CANCELLED");
        JsonNode ultimo = estado.get("timeline").get(estado.get("timeline").size() - 1);
        assertThat(ultimo.get("status").asText()).isEqualTo("CANCELLED");
        assertThat(ultimo.get("note").asText()).isEqualTo("El cliente ya no lo necesita");
    }

    @Test
    @DisplayName("un token de seguimiento que no existe no revela nada")
    void tokenInexistente() throws Exception {
        mockMvc.perform(get("/api/v1/public/orders/track/noexiste"))
                .andExpect(status().is4xxClientError());
    }
}
