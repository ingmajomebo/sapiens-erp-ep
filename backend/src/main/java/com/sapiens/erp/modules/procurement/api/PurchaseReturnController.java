package com.sapiens.erp.modules.procurement.api;

import com.sapiens.erp.modules.procurement.api.dto.PurchaseReturnDtos.*;
import com.sapiens.erp.modules.procurement.application.PurchaseReturnService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.net.URI;
import java.util.List;
import java.util.UUID;

/** Devoluciones de mercancía a proveedores. */
@RestController
@RequestMapping("/api/v1/purchase-returns")
@RequiredArgsConstructor
public class PurchaseReturnController {

    private final PurchaseReturnService service;

    @GetMapping
    @PreAuthorize("hasAuthority('PROCUREMENT_VIEW')")
    public List<PurchaseReturnResponse> listAll() {
        return service.listAll();
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAuthority('PROCUREMENT_VIEW')")
    public PurchaseReturnResponse get(@PathVariable UUID id) {
        return service.get(id);
    }

    @PostMapping
    @PreAuthorize("hasAuthority('PROCUREMENT_RETURN')")
    public ResponseEntity<PurchaseReturnResponse> create(@Valid @RequestBody CreateReturnRequest req) {
        PurchaseReturnResponse body = service.create(req);
        return ResponseEntity.created(URI.create("/api/v1/purchase-returns/" + body.id())).body(body);
    }

    @PostMapping("/{id}/lines")
    @PreAuthorize("hasAuthority('PROCUREMENT_RETURN')")
    public PurchaseReturnResponse addLine(@PathVariable UUID id,
                                          @Valid @RequestBody AddReturnLineRequest req) {
        return service.addLine(id, req);
    }

    @DeleteMapping("/{id}/lines/{lineId}")
    @PreAuthorize("hasAuthority('PROCUREMENT_RETURN')")
    public PurchaseReturnResponse removeLine(@PathVariable UUID id, @PathVariable UUID lineId) {
        return service.removeLine(id, lineId);
    }

    @PostMapping("/{id}/confirm")
    @PreAuthorize("hasAuthority('PROCUREMENT_RETURN')")
    public PurchaseReturnResponse confirm(@PathVariable UUID id) {
        return service.confirm(id);
    }

    @PostMapping("/{id}/cancel")
    @PreAuthorize("hasAuthority('PROCUREMENT_RETURN')")
    public PurchaseReturnResponse cancel(@PathVariable UUID id) {
        return service.cancel(id);
    }
}
