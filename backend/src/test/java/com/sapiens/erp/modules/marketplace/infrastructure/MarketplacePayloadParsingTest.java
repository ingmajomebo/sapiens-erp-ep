package com.sapiens.erp.modules.marketplace.infrastructure;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.sapiens.erp.modules.marketplace.domain.IncomingOrder;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.web.client.RestClient;

import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Lectura del cuerpo que mandan Rappi y DiDi.
 *
 * <p>Los nombres de campo de las dos plataformas NO están verificados contra su
 * documentación de aliado: el portal no se abre sin contrato. Por eso el lector
 * acepta varios nombres y varias formas del mismo dato. Lo que se fija aquí es
 * que el destinatario y la dirección se lean vengan anidados, planos o como una
 * cadena suelta: leer mal la dirección manda el pescado a otra parte.
 */
class MarketplacePayloadParsingTest {

    private final ObjectMapper json = new ObjectMapper();

    private DidiProvider didi() {
        MarketplaceProperties.Didi config = new MarketplaceProperties.Didi();
        config.setBaseUrl("https://example.invalid");
        return new DidiProvider(RestClient.builder(), config, json);
    }

    private RappiProvider rappi() {
        MarketplaceProperties.Rappi config = new MarketplaceProperties.Rappi();
        config.setBaseUrl("https://example.invalid");
        config.setAuthUrl("https://example.invalid");
        return new RappiProvider(RestClient.builder(), config, json);
    }

    @Test
    @DisplayName("DiDi: destinatario y dirección anidados")
    void didiAnidado() {
        Optional<IncomingOrder> leido = didi().parseStored("""
                {"data":{"order_id":"a-1","total_amount":50000,
                  "customer":{"name":"Ana Restrepo","phone":"3011234567"},
                  "address":{"detail":"Carrera 70 #44-10"},
                  "items":[{"sku":"S-1","quantity":1,"price":50000}]}}""");

        assertThat(leido).isPresent();
        assertThat(leido.get().customerName()).isEqualTo("Ana Restrepo");
        assertThat(leido.get().customerPhone()).isEqualTo("3011234567");
        assertThat(leido.get().deliveryAddress()).isEqualTo("Carrera 70 #44-10");
    }

    @Test
    @DisplayName("DiDi: los mismos datos planos, y la dirección como una cadena")
    void didiPlano() {
        Optional<IncomingOrder> leido = didi().parseStored("""
                {"data":{"order_id":"a-2","total_amount":50000,
                  "customer_name":"Ana Restrepo","customer_phone":"3011234567",
                  "address":"Carrera 70 #44-10",
                  "items":[{"sku":"S-1","quantity":1,"price":50000}]}}""");

        assertThat(leido).isPresent();
        assertThat(leido.get().customerName()).isEqualTo("Ana Restrepo");
        assertThat(leido.get().customerPhone()).isEqualTo("3011234567");
        assertThat(leido.get().deliveryAddress()).isEqualTo("Carrera 70 #44-10");
    }

    @Test
    @DisplayName("Rappi: anidado y plano dan lo mismo")
    void rappiLasDosFormas() {
        Optional<IncomingOrder> anidado = rappi().parseStored("""
                {"id":"r-1","total_value":50000,
                 "client":{"name":"Ana Restrepo","phone":"3011234567"},
                 "address":{"address":"Carrera 70 #44-10"},
                 "items":[{"sku":"S-1","quantity":1,"unit_price":50000}]}""");
        Optional<IncomingOrder> plano = rappi().parseStored("""
                {"id":"r-2","total_value":50000,
                 "client_name":"Ana Restrepo","client_phone":"3011234567",
                 "address":"Carrera 70 #44-10",
                 "items":[{"sku":"S-1","quantity":1,"unit_price":50000}]}""");

        for (Optional<IncomingOrder> leido : java.util.List.of(anidado, plano)) {
            assertThat(leido).isPresent();
            assertThat(leido.get().customerName()).isEqualTo("Ana Restrepo");
            assertThat(leido.get().customerPhone()).isEqualTo("3011234567");
            assertThat(leido.get().deliveryAddress()).isEqualTo("Carrera 70 #44-10");
        }
    }

    @Test
    @DisplayName("lo que no viene queda nulo, no se inventa")
    void loQueFaltaQuedaNulo() {
        Optional<IncomingOrder> leido = didi().parseStored("""
                {"data":{"order_id":"a-3","total_amount":50000,
                  "items":[{"sku":"S-1","quantity":1,"price":50000}]}}""");

        assertThat(leido).isPresent();
        assertThat(leido.get().customerName()).isNull();
        assertThat(leido.get().customerPhone()).isNull();
        assertThat(leido.get().deliveryAddress()).isNull();
    }
}
