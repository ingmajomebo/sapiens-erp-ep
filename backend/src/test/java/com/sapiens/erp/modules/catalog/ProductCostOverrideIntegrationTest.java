package com.sapiens.erp.modules.catalog;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.sapiens.erp.modules.catalog.api.dto.ProductRequest;
import com.sapiens.erp.modules.catalog.domain.ProductRepository;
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
 * El costo escrito a mano en la ficha manda sobre el promedio.
 *
 * <p>Es la salida para una compra que entró con el costo equivocado: sin esto
 * el margen seguiría mintiendo hasta que entrara bastante mercancía nueva como
 * para diluir el error.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Transactional
@DisplayName("Catálogo — costo escrito a mano")
class ProductCostOverrideIntegrationTest {

    @Autowired MockMvc mockMvc;
    @Autowired ObjectMapper mapper;
    @Autowired PermissionRepository permissionRepository;
    @Autowired ProductRepository productRepository;

    private RequestPostProcessor admin;
    private UUID categoria;

    @BeforeEach
    void setUp() throws Exception {
        admin = TestSecurity.admin(permissionRepository);
        MvcResult res = mockMvc.perform(post("/api/v1/categories")
                        .with(admin).param("name", "Congelados-" + UUID.randomUUID()))
                .andExpect(status().isCreated()).andReturn();
        categoria = UUID.fromString(json(res).get("id").asText());
    }

    // ── helpers ──────────────────────────────────────────────────────────────

    private ProductRequest peticion(String nombre, String costo, String precio) {
        return new ProductRequest(nombre, categoria, null,
                UnitOfMeasure.PACKAGE, BigDecimal.ZERO, null, null, null, ProductType.RAW_MATERIAL,
                new BigDecimal(costo), new BigDecimal(precio), true, "main", null, null, null,
                null, null, null);
    }

    private JsonNode crear(ProductRequest req) throws Exception {
        MvcResult res = mockMvc.perform(post("/api/v1/products").with(admin)
                        .contentType(MediaType.APPLICATION_JSON).content(mapper.writeValueAsString(req)))
                .andExpect(status().isCreated()).andReturn();
        return json(res);
    }

    private void actualizar(String id, ProductRequest req) throws Exception {
        mockMvc.perform(put("/api/v1/products/" + id).with(admin)
                        .contentType(MediaType.APPLICATION_JSON).content(mapper.writeValueAsString(req)))
                .andExpect(status().isOk());
    }

    private BigDecimal promedioDe(String id) {
        return productRepository.findById(UUID.fromString(id)).orElseThrow().getAverageCost();
    }

    private JsonNode json(MvcResult res) throws Exception {
        return mapper.readTree(res.getResponse().getContentAsString());
    }

    // ── tests ────────────────────────────────────────────────────────────────

    @Test
    @DisplayName("cambiar el costo de la ficha reinicia el promedio en ese valor")
    void elCostoDeLaFichaReiniciaElPromedio() throws Exception {
        String nombre = "Chorizo-" + UUID.randomUUID();
        JsonNode p = crear(peticion(nombre, "35000", "32000"));
        String id = p.get("id").asText();

        // La compra quedó registrada con el costo equivocado.
        productRepository.findById(UUID.fromString(id)).ifPresent(prod -> {
            prod.applyEntryAndRecalculateCost(BigDecimal.ZERO, new BigDecimal("6"), new BigDecimal("35000"));
            productRepository.save(prod);
        });
        assertThat(promedioDe(id)).isEqualByComparingTo("35000");

        // Al corregir el costo en la ficha, el promedio arranca de ahí.
        actualizar(id, peticion(nombre, "16000", "32000"));
        assertThat(promedioDe(id)).isEqualByComparingTo("16000");
    }

    @Test
    @DisplayName("guardar la ficha sin tocar el costo deja el promedio de las compras intacto")
    void guardarSinCambiarElCostoNoBorraElPromedio() throws Exception {
        String nombre = "Pulpo-" + UUID.randomUUID();
        JsonNode p = crear(peticion(nombre, "30000", "50000"));
        String id = p.get("id").asText();

        // Dos compras a precios distintos dejan un promedio que no es el de la ficha.
        productRepository.findById(UUID.fromString(id)).ifPresent(prod -> {
            prod.applyEntryAndRecalculateCost(BigDecimal.ZERO, new BigDecimal("10"), new BigDecimal("30000"));
            prod.applyEntryAndRecalculateCost(new BigDecimal("10"), new BigDecimal("10"), new BigDecimal("40000"));
            productRepository.save(prod);
        });
        assertThat(promedioDe(id)).isEqualByComparingTo("35000");

        // Se guarda la ficha con el MISMO costo: el promedio no se toca.
        actualizar(id, peticion(nombre, "30000", "55000"));
        assertThat(promedioDe(id)).isEqualByComparingTo("35000");
    }

    @Test
    @DisplayName("tras corregirlo a mano, la compra siguiente vuelve a promediar desde ese valor")
    void laCompraSiguienteVuelveAPromediar() throws Exception {
        String nombre = "Calamar-" + UUID.randomUUID();
        JsonNode p = crear(peticion(nombre, "35000", "60000"));
        String id = p.get("id").asText();

        actualizar(id, peticion(nombre, "20000", "60000"));
        assertThat(promedioDe(id)).isEqualByComparingTo("20000");

        // 10 unidades a 20.000 (el valor corregido) más 10 a 30.000 → 25.000.
        productRepository.findById(UUID.fromString(id)).ifPresent(prod -> {
            prod.applyEntryAndRecalculateCost(new BigDecimal("10"), new BigDecimal("10"), new BigDecimal("30000"));
            productRepository.save(prod);
        });
        assertThat(promedioDe(id)).isEqualByComparingTo("25000");
    }
}
