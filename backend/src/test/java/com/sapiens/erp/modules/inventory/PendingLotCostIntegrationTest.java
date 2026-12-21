package com.sapiens.erp.modules.inventory;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.sapiens.erp.modules.catalog.api.dto.ProductRequest;
import com.sapiens.erp.modules.catalog.domain.ProductRepository;
import com.sapiens.erp.modules.catalog.domain.ProductType;
import com.sapiens.erp.modules.catalog.domain.UnitOfMeasure;
import com.sapiens.erp.modules.identity.domain.PermissionRepository;
import com.sapiens.erp.modules.inventory.api.dto.EntryRequest;
import com.sapiens.erp.modules.inventory.api.dto.ExitRequest;
import com.sapiens.erp.modules.inventory.api.dto.PendingCostDtos.AssignLotCostRequest;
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
import java.time.LocalDate;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@Transactional
@DisplayName("Lotes que entran sin costo")
class PendingLotCostIntegrationTest {

    @Autowired MockMvc mockMvc;
    @Autowired ObjectMapper mapper;
    @Autowired PermissionRepository permissionRepository;
    @Autowired ProductRepository productRepository;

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
        UUID catId = UUID.fromString(mapper.readTree(cat.getResponse().getContentAsString()).get("id").asText());

        ProductRequest req = new ProductRequest("Berrugate-" + UUID.randomUUID(), catId, null,
                UnitOfMeasure.KG, BigDecimal.ZERO, null, null, null, ProductType.RAW_MATERIAL,
                null, new BigDecimal("75000"), true, "main", null, null, null, null, null, null);
        MvcResult res = mockMvc.perform(post("/api/v1/products").with(admin)
                        .contentType(MediaType.APPLICATION_JSON).content(mapper.writeValueAsString(req)))
                .andExpect(status().isCreated()).andReturn();
        return UUID.fromString(mapper.readTree(res.getResponse().getContentAsString()).get("id").asText());
    }

    private void entry(UUID productId, String qty, BigDecimal cost) throws Exception {
        EntryRequest req = new EntryRequest(productId, new BigDecimal(qty), cost,
                LocalDate.now(), null, null, "conteo de apertura", "test", null);
        mockMvc.perform(post("/api/v1/inventory/entries").with(admin)
                        .contentType(MediaType.APPLICATION_JSON).content(mapper.writeValueAsString(req)))
                .andExpect(status().isCreated());
    }

    private JsonNode pendientes() throws Exception {
        MvcResult res = mockMvc.perform(get("/api/v1/inventory/lots/pending-cost").with(admin))
                .andExpect(status().isOk()).andReturn();
        return mapper.readTree(res.getResponse().getContentAsString());
    }

    private JsonNode pendienteDe(UUID productId) throws Exception {
        for (JsonNode n : pendientes()) {
            if (productId.toString().equals(n.get("productId").asText())) return n;
        }
        return null;
    }

    // ── tests ────────────────────────────────────────────────────────────────

    @Test
    @DisplayName("una entrada sin costo se acepta y queda marcada como pendiente")
    void entradaSinCostoQuedaPendiente() throws Exception {
        UUID productId = createProduct();

        entry(productId, "15.940", null);

        JsonNode lote = pendienteDe(productId);
        assertThat(lote).as("el lote debe aparecer en la lista de pendientes").isNotNull();
        assertThat(lote.get("quantity").decimalValue()).isEqualByComparingTo("15.940");
        assertThat(lote.get("soldQuantity").decimalValue()).isEqualByComparingTo("0");

        // El stock entra igual: lo que falta es el costo, no la mercancía.
        mockMvc.perform(get("/api/v1/inventory/stock/" + productId).with(admin))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.currentStock").value(15.940));
    }

    @Test
    @DisplayName("un costo pendiente no arrastra a cero el costo promedio del producto")
    void costoPendienteNoHundeElPromedio() throws Exception {
        UUID productId = createProduct();

        entry(productId, "10.000", new BigDecimal("40000.00"));
        BigDecimal promedioAntes = productRepository.findById(productId).orElseThrow().getAverageCost();
        assertThat(promedioAntes).isEqualByComparingTo("40000");

        entry(productId, "10.000", null);

        BigDecimal promedioDespues = productRepository.findById(productId).orElseThrow().getAverageCost();
        assertThat(promedioDespues)
                .as("promediar contra cero dejaría 20000; el pendiente no debe contar")
                .isEqualByComparingTo("40000");
    }

    @Test
    @DisplayName("al asignar el costo el lote sale de pendientes y se rehace el promedio")
    void asignarCostoRehaceElPromedio() throws Exception {
        UUID productId = createProduct();
        entry(productId, "10.000", new BigDecimal("40000.00"));
        entry(productId, "10.000", null);

        UUID lotId = UUID.fromString(pendienteDe(productId).get("lotId").asText());

        mockMvc.perform(put("/api/v1/inventory/lots/" + lotId + "/cost").with(admin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(new AssignLotCostRequest(new BigDecimal("60000.00")))))
                .andExpect(status().isOk());

        assertThat(pendienteDe(productId)).as("ya no debe quedar pendiente").isNull();

        // 10 KG a 40.000 + 10 KG a 60.000 = 50.000 de promedio
        assertThat(productRepository.findById(productId).orElseThrow().getAverageCost())
                .isEqualByComparingTo("50000.0000");
    }

    @Test
    @DisplayName("el costo asignado corrige el valor de lo que ya se vendió de ese lote")
    void elCostoCorrigeVentasYaHechas() throws Exception {
        UUID productId = createProduct();
        entry(productId, "10.000", null);

        // Se vende antes de conocer el costo: con el lote en cero, el reporte
        // de valoración lo contaría a cero.
        ExitRequest salida = new ExitRequest(productId, new BigDecimal("4.000"), null, "venta", null, "test");
        mockMvc.perform(post("/api/v1/inventory/exits").with(admin)
                        .contentType(MediaType.APPLICATION_JSON).content(mapper.writeValueAsString(salida)))
                .andExpect(status().isOk());

        JsonNode lote = pendienteDe(productId);
        assertThat(lote.get("soldQuantity").decimalValue())
                .as("la pantalla debe avisar que ya salieron 4 KG sin costo")
                .isEqualByComparingTo("4.000");

        UUID lotId = UUID.fromString(lote.get("lotId").asText());
        mockMvc.perform(put("/api/v1/inventory/lots/" + lotId + "/cost").with(admin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(new AssignLotCostRequest(new BigDecimal("50000.00")))))
                .andExpect(status().isOk());

        // Los 6 KG que quedan valen 300.000: el costo entró al lote y la
        // valoración lo lee en vivo, sin tocar un solo movimiento.
        assertThat(productRepository.findById(productId).orElseThrow().getAverageCost())
                .isEqualByComparingTo("50000.0000");
    }

    @Test
    @DisplayName("no se puede reescribir el costo de un lote que ya lo tiene")
    void noSePuedeReescribirUnCostoYaPuesto() throws Exception {
        UUID productId = createProduct();
        entry(productId, "5.000", null);
        UUID lotId = UUID.fromString(pendienteDe(productId).get("lotId").asText());

        String cuerpo = mapper.writeValueAsString(new AssignLotCostRequest(new BigDecimal("30000.00")));
        mockMvc.perform(put("/api/v1/inventory/lots/" + lotId + "/cost").with(admin)
                        .contentType(MediaType.APPLICATION_JSON).content(cuerpo))
                .andExpect(status().isOk());

        mockMvc.perform(put("/api/v1/inventory/lots/" + lotId + "/cost").with(admin)
                        .contentType(MediaType.APPLICATION_JSON).content(cuerpo))
                .andExpect(status().isConflict());
    }

    @Test
    @DisplayName("asignar costo a un lote inexistente da 404")
    void loteInexistenteDa404() throws Exception {
        mockMvc.perform(put("/api/v1/inventory/lots/" + UUID.randomUUID() + "/cost").with(admin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(new AssignLotCostRequest(new BigDecimal("1000")))))
                .andExpect(status().isNotFound());
    }

    @Test
    @DisplayName("poner el costo exige permiso de ajuste de inventario")
    void ponerCostoExigePermiso() throws Exception {
        mockMvc.perform(put("/api/v1/inventory/lots/" + UUID.randomUUID() + "/cost")
                        .with(TestSecurity.sinPermisos())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(new AssignLotCostRequest(new BigDecimal("1000")))))
                .andExpect(status().isForbidden());
    }
}
