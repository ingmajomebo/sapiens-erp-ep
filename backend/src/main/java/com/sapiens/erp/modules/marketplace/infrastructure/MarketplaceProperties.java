package com.sapiens.erp.modules.marketplace.infrastructure;

import lombok.Getter;
import lombok.Setter;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;

/**
 * Credenciales y ajustes de las plataformas de domicilios, desde variables de
 * entorno.
 *
 * <p>Mismo criterio que la facturación electrónica: ninguna credencial vive en
 * el código ni en la base de datos, y una plataforma recién instalada está
 * apagada hasta que alguien la encienda a propósito. Un ERP que arranca
 * intentando hablar con Rappi sin credenciales llenaría el log de errores cada
 * minuto sin que nadie lo haya pedido.
 */
@Component
@ConfigurationProperties(prefix = "marketplace")
@Getter
@Setter
public class MarketplaceProperties {

    /** Minutos de preparación que se le prometen a la plataforma al aceptar. */
    private int defaultPrepMinutes = 20;

    /** Cada cuántos segundos se preguntan pedidos nuevos a las que haya que consultar. */
    private int pollSeconds = 60;

    private final Rappi rappi = new Rappi();
    private final Didi didi = new Didi();

    @Getter
    @Setter
    public static class Rappi {
        private boolean enabled = false;
        private String clientId = "";
        private String clientSecret = "";
        /**
         * Dominio del país. Rappi publica uno por país y uno de desarrollo; se
         * deja explícito para no tener que tocar código al pasar a producción.
         */
        private String baseUrl = "https://microservices.dev.rappi.com";
        private String authUrl = "";
        private String storeId = "";
        private int timeoutSeconds = 30;

        public boolean isUsable() {
            return enabled && !clientId.isBlank() && !clientSecret.isBlank();
        }

        public String missingFields() {
            StringBuilder sb = new StringBuilder();
            if (clientId.isBlank()) sb.append("MARKETPLACE_RAPPI_CLIENTID, ");
            if (clientSecret.isBlank()) sb.append("MARKETPLACE_RAPPI_CLIENTSECRET, ");
            String s = sb.toString();
            return s.endsWith(", ") ? s.substring(0, s.length() - 2) : s;
        }
    }

    @Getter
    @Setter
    public static class Didi {
        private boolean enabled = false;
        private String appId = "";
        private String appSecret = "";
        private String baseUrl = "https://api.didi-food.com";
        private String storeId = "";
        /**
         * Secreto compartido con el que se verifica que un webhook viene de
         * DiDi. Sin él el endpoint queda abierto a cualquiera que adivine la
         * URL, así que la plataforma no se enciende sin este valor.
         */
        private String webhookSecret = "";
        private int timeoutSeconds = 30;

        public boolean isUsable() {
            return enabled && !appId.isBlank() && !appSecret.isBlank() && !webhookSecret.isBlank();
        }

        public String missingFields() {
            StringBuilder sb = new StringBuilder();
            if (appId.isBlank()) sb.append("MARKETPLACE_DIDI_APPID, ");
            if (appSecret.isBlank()) sb.append("MARKETPLACE_DIDI_APPSECRET, ");
            if (webhookSecret.isBlank()) sb.append("MARKETPLACE_DIDI_WEBHOOKSECRET, ");
            String s = sb.toString();
            return s.endsWith(", ") ? s.substring(0, s.length() - 2) : s;
        }
    }
}
