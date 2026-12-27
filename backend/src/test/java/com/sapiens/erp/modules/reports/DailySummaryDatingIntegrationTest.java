package com.sapiens.erp.modules.reports;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.sapiens.erp.modules.catalog.api.dto.ProductRequest;
import com.sapiens.erp.modules.catalog.domain.ProductType;
import com.sapiens.erp.modules.catalog.domain.UnitOfMeasure;
import com.sapiens.erp.modules.identity.domain.PermissionRepository;
import com.sapiens.erp.modules.inventory.api.dto.EntryRequest;
import com.sapiens.erp.support.TestSecurity;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.RequestPostProcessor;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/**
 * El resumen del día fecha cada cifra por el documento que la originó.
 *
 * <p>Las facturas no siempre se cargan el día que se vendió: llegan en papel y
 * alguien se sienta a ponerse al día. Si el ingreso se fecha por la factura
 * pero su costo por el momento de teclearlo, el día de la venta sale con 100%
 * de margen y el día de la captura con un margen negativo que nunca ocurrió.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Transactional
@DisplayName("Reportes — el resumen del día se fecha por el documento")
class DailySummaryDatingIntegrationTest {

    @Autowired MockMvc mockMvc;
    @Autowired ObjectMapper mapper;
    @Autowired PermissionRepository permissionRepository;
    @Autowired JdbcTemplate jdbc;

    private RequestPostProcessor admin;

    /**
     * El reporte agrupa por el día del negocio, no por el del reloj de la
     * máquina. En el runner de CI, que corre en UTC, «hoy» empieza cinco
     * horas antes que en la pescadería: tomar aquí {@code LocalDate.now()}
     * haría fallar la prueba cada noche entre las 7 y la medianoche.
     */
    @Value("${app.business.zone:America/Bogota}")
    private String businessZone;

    private LocalDate hoy;
    private LocalDate anteayer;

    @BeforeEach
    void setUp() {
        admin = TestSecurity.admin(permissionRepository);
        hoy = LocalDate.now(ZoneId.of(businessZone));
        anteayer = hoy.minusDays(2);
    }

    // ── helpers ──────────────────────────────────────────────────────────────

    private JsonNode json(MvcResult res) throws Exception {
        return mapper.readTree(res.getResponse().getContentAsString());
    }

    private UUID categoria() throws Exception {
        return UUID.fromString(json(mockMvc.perform(post("/api/v1/categories")
                .with(admin).param("name", "Pescados-" + UUID.randomUUID()))
                .andExpect(status().isCreated()).andReturn()).get("id").asText());
    }

    private UUID producto(String precioVenta) throws Exception {
        ProductRequest req = new ProductRequest("Pargo-" + UUID.randomUUID(), categoria(), null,
                UnitOfMeasure.KG, BigDecimal.ZERO, null, null, null, ProductType.RAW_MATERIAL,
                null, new BigDecimal(precioVenta), true, "main", null, null, null, null, null, null);
        return UUID.fromString(json(mockMvc.perform(post("/api/v1/products").with(admin)
                .contentType(MediaType.APPLICATION_JSON).content(mapper.writeValueAsString(req)))
                .andExpect(status().isCreated()).andReturn()).get("id").asText());
    }

    private void entrada(UUID productId, String cantidad, String costo) throws Exception {
        EntryRequest req = new EntryRequest(productId, new BigDecimal(cantidad), new BigDecimal(costo),
                LocalDate.now(), null, "COMPRA-TEST", null, "test", null);
        mockMvc.perform(post("/api/v1/inventory/entries").with(admin)
                        .contentType(MediaType.APPLICATION_JSON).content(mapper.writeValueAsString(req)))
                .andExpect(status().isCreated());
    }

    /** Vende y factura hoy; devuelve el id de la factura emitida. */
    private UUID venderYFacturar(UUID productId, String cantidad) throws Exception {
        String pedido = mapper.writeValueAsString(Map.of(
                "contactName", "Cliente de prueba",
                "deliveryMethod", "PICKUP",
                "lines", List.of(Map.of("productId", productId.toString(), "quantity", cantidad))));
        UUID orderId = UUID.fromString(json(mockMvc.perform(post("/api/v1/sales-orders").with(admin)
                .contentType(MediaType.APPLICATION_JSON).content(pedido))
                .andExpect(status().isCreated()).andReturn()).get("id").asText());

        for (String estado : List.of("PREPARING", "DISPATCHED", "DELIVERED")) {
            mockMvc.perform(patch("/api/v1/sales-orders/" + orderId + "/status")
                    .with(admin).param("status", estado)).andExpect(status().isOk());
        }
        UUID invoiceId = UUID.fromString(json(mockMvc.perform(post("/api/v1/sales-orders/" + orderId + "/invoice")
                .with(admin).contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isCreated()).andReturn()).get("id").asText());

        mockMvc.perform(patch("/api/v1/sales-invoices/" + invoiceId + "/emit").with(admin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"paymentForm\":\"CASH\",\"creditTermDays\":0,\"paymentMethod\":\"CASH\"}"))
                .andExpect(status().isOk());
        return invoiceId;
    }

    /** La factura pasa a ser de anteayer; el movimiento de inventario NO se toca. */
    private void fecharFacturaAnteayer(UUID invoiceId) {
        jdbc.update("UPDATE sales_invoices SET issued_at = issued_at - INTERVAL '2 days' WHERE id = ?",
                invoiceId);
    }

    private JsonNode resumen(LocalDate dia) throws Exception {
        return json(mockMvc.perform(get("/api/v1/reports/daily-summary")
                .with(admin).param("date", dia.toString()))
                .andExpect(status().isOk()).andReturn());
    }

    // ── tests ────────────────────────────────────────────────────────────────

    @Test
    @DisplayName("una venta cargada después lleva su costo al día de la factura, no al de la carga")
    void elCostoSigueALaFactura() throws Exception {
        UUID p = producto("50000");
        entrada(p, "10", "30000");
        UUID factura = venderYFacturar(p, "2");   // 2 kg: vende 100.000, cuesta 60.000
        fecharFacturaAnteayer(factura);           // el movimiento se queda con fecha de hoy

        JsonNode diaDeLaVenta = resumen(anteayer);
        assertThat(diaDeLaVenta.get("salesTotal").decimalValue()).isEqualByComparingTo("100000");
        assertThat(diaDeLaVenta.get("salesCost").decimalValue())
                .as("el costo tiene que viajar con su factura")
                .isEqualByComparingTo("60000");
        assertThat(diaDeLaVenta.get("grossMargin").decimalValue()).isEqualByComparingTo("40000");
        assertThat(diaDeLaVenta.get("marginPct").decimalValue()).isEqualByComparingTo("40.00");

        JsonNode diaDeLaCarga = resumen(hoy);
        assertThat(diaDeLaCarga.get("salesCost").decimalValue())
                .as("el día en que se tecleó no carga con un costo sin venta")
                .isEqualByComparingTo("0");
    }

    @Test
    @DisplayName("el rango suma los días que abarca y los desglosa uno a uno")
    void elRangoSumaYDesglosa() throws Exception {
        UUID p = producto("50000");
        entrada(p, "20", "30000");
        UUID vieja = venderYFacturar(p, "2");   // 100.000 de venta, 60.000 de costo
        fecharFacturaAnteayer(vieja);
        venderYFacturar(p, "1");                // 50.000 de venta, 30.000 de costo, hoy

        MvcResult res = mockMvc.perform(get("/api/v1/reports/period-summary").with(admin)
                        .param("from", anteayer.toString()).param("to", hoy.toString()))
                .andExpect(status().isOk()).andReturn();
        JsonNode r = json(res);

        assertThat(r.get("days").asInt()).isEqualTo(3);
        assertThat(r.get("netSales").decimalValue()).isEqualByComparingTo("150000");
        assertThat(r.get("salesCost").decimalValue()).isEqualByComparingTo("90000");
        assertThat(r.get("grossMargin").decimalValue()).isEqualByComparingTo("60000");
        assertThat(r.get("dailyAverage").decimalValue())
                .as("la venta neta repartida entre los 3 días del rango")
                .isEqualByComparingTo("50000.00");

        JsonNode dias = r.get("breakdown");
        assertThat(dias).hasSize(2);   // el día sin ventas no aparece
        assertThat(dias.get(0).get("date").asText()).isEqualTo(anteayer.toString());
        assertThat(dias.get(0).get("netSales").decimalValue()).isEqualByComparingTo("100000");
        assertThat(dias.get(0).get("salesCost").decimalValue()).isEqualByComparingTo("60000");
        assertThat(dias.get(1).get("date").asText()).isEqualTo(hoy.toString());
        assertThat(dias.get(1).get("netSales").decimalValue()).isEqualByComparingTo("50000");
    }

    @Test
    @DisplayName("el resumen de un día da lo mismo que el rango de ese día contra sí mismo")
    void elDiaEsElRangoDeUnDia() throws Exception {
        UUID p = producto("50000");
        entrada(p, "10", "30000");
        venderYFacturar(p, "2");

        JsonNode dia = resumen(hoy);
        JsonNode rango = json(mockMvc.perform(get("/api/v1/reports/period-summary").with(admin)
                        .param("from", hoy.toString()).param("to", hoy.toString()))
                .andExpect(status().isOk()).andReturn());

        for (String campo : List.of("salesTotal", "netSales", "salesCost", "grossMargin",
                                    "marginPct", "averageTicket", "netResult")) {
            assertThat(rango.get(campo).decimalValue())
                    .as("el campo %s no puede discrepar entre las dos vistas", campo)
                    .isEqualByComparingTo(dia.get(campo).decimalValue());
        }
    }

    @Test
    @DisplayName("una factura anulada no deja ni su venta ni su costo en el día")
    void laFacturaAnuladaNoDejaRastroEnElDia() throws Exception {
        UUID p = producto("50000");
        entrada(p, "10", "30000");
        UUID factura = venderYFacturar(p, "2");

        mockMvc.perform(patch("/api/v1/sales-invoices/" + factura + "/cancel").with(admin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"reason\":\"Se factura de nuevo con el producto correcto\"}"))
                .andExpect(status().isOk());

        JsonNode r = resumen(hoy);
        assertThat(r.get("salesTotal").decimalValue()).isEqualByComparingTo("0");
        assertThat(r.get("salesCost").decimalValue())
                .as("si la venta no cuenta, su costo tampoco")
                .isEqualByComparingTo("0");
        assertThat(r.get("returnsTotal").decimalValue())
                .as("anular para refacturar no es una devolución del cliente")
                .isEqualByComparingTo("0");
        assertThat(r.get("netSales").decimalValue())
                .as("restar la nota crédito de una factura ya excluida la descontaría dos veces")
                .isEqualByComparingTo("0");
    }
}
