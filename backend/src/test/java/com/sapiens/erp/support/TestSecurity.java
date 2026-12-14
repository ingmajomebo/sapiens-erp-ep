package com.sapiens.erp.support;

import com.sapiens.erp.modules.identity.domain.PermissionRepository;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.web.servlet.request.RequestPostProcessor;

import java.util.ArrayList;
import java.util.List;

import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;

/**
 * Usuarios simulados para las pruebas de integración.
 *
 * <p>Desde V35 los endpoints se protegen con permisos ({@code hasAuthority('INVENTORY_...')}),
 * no con roles. Poner solo {@code roles("ADMIN")} devuelve 403 en todo, así que el admin
 * de prueba carga los permisos reales de la base: si una migración añade uno nuevo, el
 * usuario de prueba lo tiene sin tocar este archivo.
 */
public final class TestSecurity {

    private TestSecurity() {}

    /** ADMIN con todos los permisos sembrados. */
    public static RequestPostProcessor admin(PermissionRepository permissionRepository) {
        List<GrantedAuthority> authorities = new ArrayList<>();
        authorities.add(new SimpleGrantedAuthority("ROLE_ADMIN"));
        permissionRepository.findAll().forEach(p -> authorities.add(new SimpleGrantedAuthority(p.getCode())));
        return user("admin").authorities(authorities);
    }

    /** Usuario sin ningún permiso: sirve para comprobar que un endpoint sí filtra. */
    public static RequestPostProcessor sinPermisos() {
        return user("pelado").authorities(new SimpleGrantedAuthority("ROLE_OPERATOR"));
    }
}
