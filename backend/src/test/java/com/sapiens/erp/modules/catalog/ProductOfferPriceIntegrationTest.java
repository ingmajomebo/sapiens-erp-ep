package com.sapiens.erp.modules.catalog;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.sapiens.erp.modules.catalog.api.dto.ProductRequest;
import com.sapiens.erp.modules.catalog.domain.ProductType;
import com.sapiens.erp.modules.catalog.domain.UnitOfMeasure;
import com.sapiens.erp.modules.identity.domain.PermissionRepository;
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
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/**
 * Precio de oferta: lo pone la ficha, lo muestra el carrusel de ofertas de la
 * página de pedidos y es el que se cobra por el enlace público.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Transactional
@DisplayName("Catálogo — precio de oferta")
class ProductOfferPriceIntegrationTest {

    @Autowired MockMvc mockMvc;
    @Autowired ObjectMapper mapper;
    @Autowired PermissionRepository permissionRepository;

    private RequestPostProcessor admin;
    private UUID categoria;

    @BeforeEach
    void setUp() throws Exception {
        admin = TestSecurity.admin(permissionRepository);
        MvcResult res = mockMvc.perform(post("/api/v1/categories")
                        .with(admin).param("name", "Mariscos-" + UUID.randomUUID()))
                .andExpect(status().isCreated()).andReturn();
        categoria = UUID.fromString(json(res).get("id").asText());
    }

    // ── helpers ──────────────────────────────────────────────────────────────

    private ProductRequest peticion(String nombre, String precio, String oferta) {
        return new ProductRequest(nombre, categoria, null,
                UnitOfMeasure.KG, BigDecimal.ZERO, null, null, null, ProductType.RAW_MATERIAL,
                null, new BigDecimal(precio), true, "main", null, null, null, null, null,
                null, oferta == null ? null : new BigDecimal(oferta));
    }

    private JsonNode crear(ProductRequest req) throws Exception {
        MvcResult res = mockMvc.perform(post("/api/v1/products").with(admin)
                        .contentType(MediaType.APPLICATION_JSON).content(mapper.writeValueAsString(req)))
                .andExpect(status().isCreated()).andReturn();
        return json(res);
    }

    private String enlace() throws Exception {
        MvcResult link = mockMvc.perform(post("/api/v1/sales-order-links").with(admin)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"label\":\"prueba\"}"))
                .andExpect(status().isCreated()).andReturn();
        return json(link).get("token").asText();
    }

    private JsonNode enElCatalogo(String token, String id) throws Exception {
        MvcResult res = mockMvc.perform(get("/api/v1/public/orders/" + token))
                .andExpect(status().isOk()).andReturn();
        for (JsonNode p : json(res).get("products")) if (id.equals(p.get("id").asText())) return p;
        return null;
    }

    private JsonNode json(MvcResult res) throws Exception {
        return mapper.readTree(res.getResponse().getContentAsString());
    }

    // ── tests ────────────────────────────────────────────────────────────────

    @Test
    @DisplayName("la ficha guarda el precio de oferta y la página lo recibe con su categoría")
    void laOfertaLlegaALaPagina() throws Exception {
        JsonNode camaron = crear(peticion("Camarón-" + UUID.randomUUID(), "60000", "48000"));
        assertThat(camaron.get("offerPrice").decimalValue()).isEqualByComparingTo("48000");

        JsonNode enPagina = enElCatalogo(enlace(), camaron.get("id").asText());
        assertThat(enPagina.get("offerPrice").decimalValue()).isEqualByComparingTo("48000");
        assertThat(enPagina.get("salePrice").decimalValue()).isEqualByComparingTo("60000");
        assertThat(enPagina.get("categoryId").asText()).isEqualTo(categoria.toString());
        assertThat(enPagina.get("images").isArray()).isTrue();
    }

    @Test
    @DisplayName("una oferta que no rebaja el precio de venta se rechaza")
    void ofertaQueNoRebajaSeRechaza() throws Exception {
        mockMvc.perform(post("/api/v1/products").with(admin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(
                                peticion("Pulpo-" + UUID.randomUUID(), "50000", "50000"))))
                .andExpect(status().is4xxClientError());
    }

    @Test
    @DisplayName("la oferta se quita dejándola vacía")
    void laOfertaSeQuita() throws Exception {
        JsonNode creado = crear(peticion("Langostino-" + UUID.randomUUID(), "80000", "70000"));
        String id = creado.get("id").asText();

        MvcResult res = mockMvc.perform(put("/api/v1/products/" + id).with(admin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(
                                peticion(creado.get("name").asText(), "80000", null))))
                .andExpect(status().isOk()).andReturn();

        assertThat(json(res).get("offerPrice").isNull()).isTrue();
        assertThat(enElCatalogo(enlace(), id).get("offerPrice").isNull()).isTrue();
    }

    @Test
    @DisplayName("el pedido por el enlace se cobra al precio de oferta")
    void elPedidoSeCobraAlPrecioDeOferta() throws Exception {
        String id = crear(peticion("Calamar-" + UUID.randomUUID(), "40000", "30000")).get("id").asText();

        String body = """
                {"contactName":"Cliente web","deliveryMethod":"PICKUP",
                 "lines":[{"productId":"%s","quantity":2}]}
                """.formatted(id);
        MvcResult res = mockMvc.perform(post("/api/v1/public/orders/" + enlace())
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isCreated()).andReturn();

        JsonNode pedido = json(res);
        assertThat(pedido.get("lines").get(0).get("unitPrice").decimalValue()).isEqualByComparingTo("30000");
        assertThat(pedido.get("total").decimalValue()).isEqualByComparingTo("60000");
    }
}
