package com.sapiens.erp.shared.security;

import com.sapiens.erp.modules.identity.domain.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;

import java.util.UUID;

/**
 * Quién está haciendo la operación, para los documentos que deben decirlo.
 *
 * <p>El principal que guarda el token es el id del usuario; aquí se traduce al
 * correo porque un UUID en la columna «registrado por» no le sirve a nadie que
 * audite una merma.
 *
 * <p>Devuelve {@code null} cuando no hay sesión del ERP (tienda pública, tareas
 * programadas, arranque). Quien llame decide con qué rellenar ese caso.
 */
@Component
@RequiredArgsConstructor
public class CurrentUser {

    private final UserRepository userRepository;

    public String emailOrNull() {
        var auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !auth.isAuthenticated() || "anonymousUser".equals(auth.getName())) {
            return null;
        }
        try {
            return userRepository.findById(UUID.fromString(auth.getName()))
                    .map(u -> u.getEmail())
                    .orElse(auth.getName());
        } catch (IllegalArgumentException e) {
            // El principal no es un UUID (pruebas, autenticación básica): sirve tal cual.
            return auth.getName();
        }
    }

    /**
     * El usuario autenticado manda sobre lo que venga en el cuerpo de la
     * petición: ese campo es falsificable y no puede ser la fuente de la
     * trazabilidad. El valor declarado solo se usa cuando no hay sesión.
     */
    public String resolve(String declarado) {
        String actual = emailOrNull();
        return actual != null ? actual : declarado;
    }
}
