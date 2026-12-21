package com.sapiens.erp.modules.catalog;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.sapiens.erp.modules.catalog.api.dto.ProductRequest;
import com.sapiens.erp.modules.catalog.domain.Conservation;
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
 * Fresco o congelado en la ficha del producto, y cómo llega a la página de
 * venta. Antes la página estampaba «FRESCO HOY» en todo, también en el
 * congelado y en el aceite de coco.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Transactional
@DisplayName("Catálogo — conservación del producto")
class ProductConservationIntegrationTest {

    @Autowired MockMvc mockMvc;
    @Autowired ObjectMapper mapper;
    @Autowired PermissionRepository permissionRepository;

    private RequestPostProcessor admin;

    @BeforeEach
    void setUp() {
        admin = TestSecurity.admin(permissionRepository);
    }

    // ── helpers ──────────────────────────────────────────────────────────────

    private UUID categoria() throws Exception {
        MvcResult res = mockMvc.perform(post("/api/v1/categories")
                        .with(admin).param("name", "Pescados-" + UUID.randomUUID()))
                .andExpect(status().isCreated()).andReturn();
        return UUID.fromString(json(res).get("id").asText());
    }

    private ProductRequest peticion(String nombre, Conservation conservation) throws Exception {
        return new ProductRequest(nombre, categoria(), null,
                UnitOfMeasure.KG, BigDecimal.ZERO, null, null, null, ProductType.RAW_MATERIAL,
                null, new BigDecimal("50000"), true, "main", null, null, null, null, null,
                conservation);
    }

    private JsonNode crear(ProductRequest req) throws Exception {
        MvcResult res = mockMvc.perform(post("/api/v1/products").with(admin)
                        .contentType(MediaType.APPLICATION_JSON).content(mapper.writeValueAsString(req)))
                .andExpect(status().isCreated()).andReturn();
        return json(res);
    }

    private JsonNode catalogoPublico() throws Exception {
        MvcResult link = mockMvc.perform(post("/api/v1/sales-order-links").with(admin)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"label\":\"prueba\"}"))
                .andExpect(status().isCreated()).andReturn();
        String token = json(link).get("token").asText();
        MvcResult res = mockMvc.perform(get("/api/v1/public/orders/" + token))
                .andExpect(status().isOk()).andReturn();
        return json(res).get("products");
    }

    private JsonNode enElCatalogo(JsonNode productos, String id) {
        for (JsonNode p : productos) if (id.equals(p.get("id").asText())) return p;
        return null;
    }

    private JsonNode json(MvcResult res) throws Exception {
        return mapper.readTree(res.getResponse().getContentAsString());
    }

    // ── tests ────────────────────────────────────────────────────────────────

    @Test
    @DisplayName("la ficha guarda y devuelve si es fresco o congelado")
    void fichaGuardaLaConservacion() throws Exception {
        JsonNode congelado = crear(peticion("Langostino-" + UUID.randomUUID(), Conservation.FROZEN));
        JsonNode fresco = crear(peticion("Pargo-" + UUID.randomUUID(), Conservation.FRESH));

        assertThat(congelado.get("conservation").asText()).isEqualTo("FROZEN");
        assertThat(fresco.get("conservation").asText()).isEqualTo("FRESH");
    }

    @Test
    @DisplayName("lo que no es pescado tal cual se queda sin etiqueta")
    void sinEtiquetaCuandoNoAplica() throws Exception {
        JsonNode aceite = crear(peticion("Aceite de coco-" + UUID.randomUUID(), null));

        assertThat(aceite.get("conservation").isNull())
                .as("un aceite no es ni fresco ni congelado").isTrue();
    }

    @Test
    @DisplayName("la etiqueta llega al catálogo de la página de venta")
    void laEtiquetaLlegaAlCatalogoPublico() throws Exception {
        String congelado = crear(peticion("Calamar-" + UUID.randomUUID(), Conservation.FROZEN)).get("id").asText();
        String sinEtiqueta = crear(peticion("Extracto-" + UUID.randomUUID(), null)).get("id").asText();

        JsonNode productos = catalogoPublico();

        assertThat(enElCatalogo(productos, congelado).get("conservation").asText()).isEqualTo("FROZEN");
        assertThat(enElCatalogo(productos, sinEtiqueta).get("conservation").isNull()).isTrue();
    }

    @Test
    @DisplayName("una etiqueta puesta por error se puede quitar")
    void laEtiquetaSePuedeQuitar() throws Exception {
        JsonNode creado = crear(peticion("Sierra-" + UUID.randomUUID(), Conservation.FRESH));
        UUID id = UUID.fromString(creado.get("id").asText());

        ProductRequest sinEtiqueta = peticion(creado.get("name").asText(), null);
        MvcResult res = mockMvc.perform(put("/api/v1/products/" + id).with(admin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(sinEtiqueta)))
                .andExpect(status().isOk()).andReturn();

        assertThat(json(res).get("conservation").isNull())
                .as("sin esto, un producto mal marcado se queda así para siempre")
                .isTrue();
    }
}
