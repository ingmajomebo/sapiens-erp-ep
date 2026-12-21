package com.sapiens.erp.modules.marketplace.infrastructure;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.sapiens.erp.modules.marketplace.domain.MarketplacePlatform;
import com.sapiens.erp.modules.marketplace.domain.MarketplaceProvider;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.web.client.RestClient;

import java.util.EnumMap;
import java.util.Map;

/**
 * Arma las plataformas de domicilios al arrancar.
 *
 * <p>Este es el único punto del sistema que conoce la lista de plataformas.
 * Agregar una es escribir su clase y añadir una línea aquí; nada más cambia.
 *
 * <p>Una plataforma apagada o incompleta no tumba el arranque: queda fuera del
 * mapa y se avisa en el log. El resto del ERP funciona sin ella, y caerse al
 * inicio dejaría el negocio entero parado por una variable mal escrita.
 */
@Configuration
@EnableScheduling
@Slf4j
public class MarketplaceConfig {

    @Bean
    public Map<MarketplacePlatform, MarketplaceProvider> marketplaceProviders(
            RestClient.Builder builder, MarketplaceProperties properties, ObjectMapper json) {

        Map<MarketplacePlatform, MarketplaceProvider> providers = new EnumMap<>(MarketplacePlatform.class);

        register(providers, new RappiProvider(builder, properties.getRappi(), json),
                properties.getRappi().isEnabled(), properties.getRappi().missingFields());
        register(providers, new DidiProvider(builder, properties.getDidi(), json),
                properties.getDidi().isEnabled(), properties.getDidi().missingFields());

        if (providers.isEmpty()) {
            log.info("Plataformas de domicilios: ninguna activa. "
                    + "Se encienden con MARKETPLACE_RAPPI_ENABLED o MARKETPLACE_DIDI_ENABLED.");
        }
        return providers;
    }

    private void register(Map<MarketplacePlatform, MarketplaceProvider> providers,
                          MarketplaceProvider provider, boolean enabled, String missing) {
        if (!enabled) return;
        if (!provider.isEnabled()) {
            log.warn("{} está encendida pero incompleta: falta {}. Queda fuera hasta que se configure.",
                    provider.platform(), missing);
            return;
        }
        providers.put(provider.platform(), provider);
        log.info("Plataforma de domicilios activa: {}", provider.platform());
    }
}
