package com.sapiens.erp.support;

import com.sapiens.erp.modules.marketplace.domain.IncomingOrder;
import com.sapiens.erp.modules.marketplace.domain.MarketplacePlatform;
import com.sapiens.erp.modules.marketplace.domain.MarketplaceProvider;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;

/**
 * Plataforma de mentira para las pruebas.
 *
 * <p>Anota lo que se le pidió en vez de llamar a Rappi o DiDi. Sirve para
 * comprobar lo que de verdad importa —que aceptar descuenta inventario, que el
 * mismo pedido no se registra dos veces— sin depender de la red ni de
 * credenciales que no existen en integración continua.
 */
public class FakeMarketplaceProvider implements MarketplaceProvider {

    private final MarketplacePlatform platform;

    public final List<String> aceptados = new ArrayList<>();
    public final List<String> rechazados = new ArrayList<>();
    public final List<String> listos = new ArrayList<>();
    public Integer ultimosMinutos;

    /** Pedidos que devolverá la próxima consulta. */
    public final List<Fetched> porEntregar = new ArrayList<>();

    /** Cuando es true, parseWebhook se comporta como si la firma no cuadrara. */
    public boolean firmaInvalida = false;

    /** Lo que parseWebhook devolverá cuando la firma sea buena. */
    public IncomingOrder webhookDevuelve;

    /** Cuando es true, la plataforma no contesta: igual que un DNS caído o un timeout. */
    public boolean noResponde = false;

    public FakeMarketplaceProvider(MarketplacePlatform platform) {
        this.platform = platform;
    }

    @Override public MarketplacePlatform platform() { return platform; }

    @Override public boolean isEnabled() { return true; }

    @Override
    public List<Fetched> fetchNewOrders() {
        List<Fetched> copia = List.copyOf(porEntregar);
        porEntregar.clear();
        return copia;
    }

    @Override
    public Optional<IncomingOrder> parseWebhook(String body, Map<String, String> headers) {
        if (firmaInvalida) throw new SecurityException("firma de mentira");
        return Optional.ofNullable(webhookDevuelve);
    }

    @Override
    public Optional<IncomingOrder> parseStored(String rawPayload) {
        return Optional.ofNullable(webhookDevuelve);
    }

    @Override
    public void acceptOrder(String externalId, int prepMinutes) {
        seCae();
        aceptados.add(externalId);
        ultimosMinutos = prepMinutes;
    }

    @Override
    public void rejectOrder(String externalId, String reason) {
        seCae();
        rechazados.add(externalId);
    }

    @Override
    public void markReady(String externalId) {
        seCae();
        listos.add(externalId);
    }

    private void seCae() {
        if (noResponde) {
            throw new org.springframework.web.client.ResourceAccessException("plataforma no responde");
        }
    }
}
