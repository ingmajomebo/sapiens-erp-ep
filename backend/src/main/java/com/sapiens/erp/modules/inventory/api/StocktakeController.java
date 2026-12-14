package com.sapiens.erp.modules.inventory.api;

import com.sapiens.erp.modules.inventory.api.dto.StocktakeDtos.*;
import com.sapiens.erp.modules.inventory.application.StocktakeService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.net.URI;
import java.util.List;
import java.util.UUID;

/** Conteo físico del inventario. */
@RestController
@RequestMapping("/api/v1/inventory/stocktakes")
@RequiredArgsConstructor
public class StocktakeController {

    private final StocktakeService service;

    @GetMapping
    @PreAuthorize("hasAuthority('INVENTORY_VIEW')")
    public List<StocktakeResponse> listAll() {
        return service.listAll();
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAuthority('INVENTORY_VIEW')")
    public StocktakeResponse get(@PathVariable UUID id) {
        return service.get(id);
    }

    @PostMapping
    @PreAuthorize("hasAuthority('INVENTORY_STOCKTAKE')")
    public ResponseEntity<StocktakeResponse> open(@Valid @RequestBody OpenStocktakeRequest req) {
        StocktakeResponse body = service.open(req);
        return ResponseEntity.created(URI.create("/api/v1/inventory/stocktakes/" + body.id())).body(body);
    }

    @PostMapping("/{id}/lines")
    @PreAuthorize("hasAuthority('INVENTORY_STOCKTAKE')")
    public StocktakeResponse addLine(@PathVariable UUID id,
                                     @Valid @RequestBody AddStocktakeLineRequest req) {
        return service.addLine(id, req);
    }

    @PatchMapping("/{id}/lines/{lineId}")
    @PreAuthorize("hasAuthority('INVENTORY_STOCKTAKE')")
    public StocktakeResponse countLine(@PathVariable UUID id, @PathVariable UUID lineId,
                                       @Valid @RequestBody CountLineRequest req) {
        return service.countLine(id, lineId, req);
    }

    @DeleteMapping("/{id}/lines/{lineId}")
    @PreAuthorize("hasAuthority('INVENTORY_STOCKTAKE')")
    public StocktakeResponse removeLine(@PathVariable UUID id, @PathVariable UUID lineId) {
        return service.removeLine(id, lineId);
    }

    @PostMapping("/{id}/confirm")
    @PreAuthorize("hasAuthority('INVENTORY_STOCKTAKE')")
    public StocktakeResponse confirm(@PathVariable UUID id) {
        return service.confirm(id);
    }

    @PostMapping("/{id}/cancel")
    @PreAuthorize("hasAuthority('INVENTORY_STOCKTAKE')")
    public StocktakeResponse cancel(@PathVariable UUID id) {
        return service.cancel(id);
    }
}
