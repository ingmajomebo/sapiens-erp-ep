package com.sapiens.erp.modules.marketplace.application;

import com.sapiens.erp.modules.marketplace.domain.MarketplacePlatform;
import com.sapiens.erp.modules.marketplace.domain.MarketplaceProvider;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.Map;

/**
 * Pregunta cada tanto por pedidos nuevos a las plataformas que no empujan.
 *
 * <p>Corre sola y no depende de que alguien tenga la pantalla abierta: Rappi
 * cancela el pedido si nadie responde dentro de su plazo, y a esa hora puede
 * que no haya nadie frente al computador.
 *
 * <p>Cuando no hay ninguna plataforma de consulta configurada no hace nada ni
 * escribe en el log: un ERP sin integración no tiene por qué llenar el disco de
 * mensajes cada minuto.
 */
@Component
@RequiredArgsConstructor
@Slf4j
public class MarketplacePollingJob {

    private final Map<MarketplacePlatform, MarketplaceProvider> providers;
    private final MarketplaceOrderService orderService;

    @Scheduled(fixedDelayString = "${marketplace.poll-seconds:60}000")
    public void poll() {
        if (providers.isEmpty()) return;
        for (MarketplaceProvider provider : providers.values()) {
            try {
                List<MarketplaceProvider.Fetched> nuevos = provider.fetchNewOrders();
                for (MarketplaceProvider.Fetched f : nuevos) {
                    // Cada pedido en su propia transacción: que uno sin
                    // equivalencia falle no puede arrastrar a los demás.
                    try {
                        orderService.ingest(f.order(), f.rawPayload());
                    } catch (Exception e) {
                        log.error("No se pudo registrar el pedido {} de {}: {}",
                                f.order().externalId(), f.order().platform(), e.getMessage());
                    }
                }
            } catch (Exception e) {
                log.warn("Fallo consultando pedidos de {}: {}", provider.platform(), e.getMessage());
            }
        }
    }
}
