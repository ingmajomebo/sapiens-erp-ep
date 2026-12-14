package com.sapiens.erp.modules.inventory.application;

import com.sapiens.erp.modules.catalog.domain.Product;
import com.sapiens.erp.modules.catalog.domain.ProductRepository;
import com.sapiens.erp.modules.catalog.domain.Warehouse;
import com.sapiens.erp.modules.catalog.domain.WarehouseRepository;
import com.sapiens.erp.modules.inventory.api.dto.AdjustmentRequest;
import com.sapiens.erp.modules.inventory.api.dto.StocktakeDtos.*;
import com.sapiens.erp.modules.inventory.domain.*;
import com.sapiens.erp.shared.security.CurrentUser;
import jakarta.persistence.EntityNotFoundException;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.List;
import java.util.UUID;

/**
 * Conteo físico: se abre, se cuenta, se confirma.
 *
 * <p>Al confirmar genera un ajuste por cada línea cuya diferencia no sea cero,
 * con el número del conteo como motivo. Nunca escribe el stock: lo mueve con
 * ajustes, como todo lo demás.
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class StocktakeService {

    private final StocktakeRepository stocktakeRepository;
    private final ProductRepository productRepository;
    private final WarehouseRepository warehouseRepository;
    private final InventoryMovementRepository movementRepository;
    private final InventoryService inventoryService;
    private final CurrentUser currentUser;

    // ── Lectura ───────────────────────────────────────────────────────────────

    @Transactional(readOnly = true)
    public List<StocktakeResponse> listAll() {
        return stocktakeRepository.findAllByDeletedAtIsNullOrderByCountDateDescCreatedAtDesc()
                .stream().map(this::toResponse).toList();
    }

    @Transactional(readOnly = true)
    public StocktakeResponse get(UUID id) {
        return toResponse(require(id));
    }

    // ── Escritura ─────────────────────────────────────────────────────────────

    @Transactional
    public StocktakeResponse open(OpenStocktakeRequest req) {
        Warehouse warehouse = req.warehouseId() != null
                ? warehouseRepository.findById(req.warehouseId())
                    .orElseThrow(() -> new EntityNotFoundException("Almacén no encontrado: " + req.warehouseId()))
                : null;

        Stocktake st = Stocktake.open(
                String.format("CF-%06d", stocktakeRepository.nextNumber()),
                warehouse, req.countDate(), req.notes(), currentUser.emailOrNull());
        stocktakeRepository.save(st);

        if (Boolean.TRUE.equals(req.includeProductsWithStock())) {
            for (Product p : productRepository.findAllById(movementRepository.productIdsWithStock())) {
                if (!p.isActive() || p.getDeletedAt() != null) continue;
                if (!p.isInventoryTrackingEnabled()) continue;
                BigDecimal stock = stockOf(p.getId());
                if (stock.signum() <= 0) continue;
                st.getLines().add(StocktakeLine.of(st, p, stock, p.getPurchaseCost()));
            }
            stocktakeRepository.save(st);
        }
        return toResponse(st);
    }

    @Transactional
    public StocktakeResponse addLine(UUID id, AddStocktakeLineRequest req) {
        Stocktake st = require(id);
        st.requireDraft();
        boolean yaEsta = st.getLines().stream()
                .anyMatch(l -> l.getProduct().getId().equals(req.productId()));
        if (yaEsta) {
            throw new IllegalStateException("Ese producto ya está en el conteo " + st.getNumber());
        }
        Product p = productRepository.findById(req.productId())
                .orElseThrow(() -> new EntityNotFoundException("Producto no encontrado: " + req.productId()));
        st.getLines().add(StocktakeLine.of(st, p, stockOf(p.getId()), p.getPurchaseCost()));
        stocktakeRepository.save(st);
        return toResponse(st);
    }

    @Transactional
    public StocktakeResponse countLine(UUID id, UUID lineId, CountLineRequest req) {
        Stocktake st = require(id);
        st.requireDraft();
        if (req.countedQuantity().signum() < 0) {
            throw new IllegalArgumentException("La cantidad contada no puede ser negativa");
        }
        StocktakeLine line = st.getLines().stream()
                .filter(l -> l.getId().equals(lineId)).findFirst()
                .orElseThrow(() -> new EntityNotFoundException("Línea no encontrada: " + lineId));
        line.count(req.countedQuantity(), req.notes());
        stocktakeRepository.save(st);
        return toResponse(st);
    }

    @Transactional
    public StocktakeResponse removeLine(UUID id, UUID lineId) {
        Stocktake st = require(id);
        st.requireDraft();
        st.getLines().removeIf(l -> l.getId().equals(lineId));
        stocktakeRepository.save(st);
        return toResponse(st);
    }

    /**
     * Genera los ajustes. Todo o nada: si un producto falla, no queda medio
     * conteo aplicado con el documento diciendo que se confirmó.
     */
    @Transactional
    public StocktakeResponse confirm(UUID id) {
        Stocktake st = require(id);
        String quien = currentUser.emailOrNull();
        st.confirm(quien);

        UUID almacen = st.getWarehouse() != null ? st.getWarehouse().getId() : null;
        int ajustes = 0;
        for (StocktakeLine l : st.getLines()) {
            if (!l.isCounted()) continue;
            BigDecimal dif = l.difference();
            if (dif.signum() == 0) continue;

            boolean sobra = dif.signum() > 0;
            inventoryService.registerAdjustment(new AdjustmentRequest(
                    l.getProduct().getId(),
                    sobra ? MovementType.POSITIVE_ADJUSTMENT : MovementType.NEGATIVE_ADJUSTMENT,
                    dif.abs(),
                    l.getUnitCost(),
                    sobra ? null : almacen,
                    sobra ? almacen : null,
                    "Conteo físico " + st.getNumber()
                        + (sobra ? ": sobrante" : ": faltante")
                        + " de " + dif.abs().stripTrailingZeros().toPlainString(),
                    l.getNotes(), quien
            ), MovementSourceType.STOCKTAKE, st.getId());
            ajustes++;
        }
        stocktakeRepository.save(st);
        log.info("Conteo {} confirmado por {}: {} ajustes", st.getNumber(), quien, ajustes);
        return toResponse(st);
    }

    @Transactional
    public StocktakeResponse cancel(UUID id) {
        Stocktake st = require(id);
        st.cancel();
        stocktakeRepository.save(st);
        return toResponse(st);
    }

    // ── Apoyo ─────────────────────────────────────────────────────────────────

    private Stocktake require(UUID id) {
        return stocktakeRepository.findByIdAndDeletedAtIsNull(id)
                .orElseThrow(() -> new EntityNotFoundException("Conteo no encontrado: " + id));
    }

    private BigDecimal stockOf(UUID productId) {
        BigDecimal s = movementRepository.calculateCurrentStock(productId);
        return s != null ? s : BigDecimal.ZERO;
    }

    private StocktakeResponse toResponse(Stocktake st) {
        List<StocktakeLineResponse> lines = st.getLines().stream()
                .map(l -> {
                    BigDecimal dif = l.difference();
                    BigDecimal costo = l.getUnitCost() != null ? l.getUnitCost() : BigDecimal.ZERO;
                    return new StocktakeLineResponse(
                            l.getId(), l.getProduct().getId(), l.getProduct().getName(),
                            l.getProduct().getSku(), l.getProduct().getUnitOfMeasure().name(),
                            l.getExpectedQuantity(), l.getCountedQuantity(), dif, l.getUnitCost(),
                            dif.multiply(costo).setScale(2, RoundingMode.HALF_UP),
                            l.isCounted(), l.getNotes());
                })
                .sorted((a, b) -> a.productName().compareToIgnoreCase(b.productName()))
                .toList();

        BigDecimal totalDif = lines.stream()
                .map(StocktakeLineResponse::differenceValue)
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        return new StocktakeResponse(
                st.getId(), st.getNumber(), st.getStatus().name(),
                st.getWarehouse() != null ? st.getWarehouse().getId() : null,
                st.getWarehouse() != null ? st.getWarehouse().getName() : null,
                st.getCountDate(), st.getNotes(), st.getCreatedBy(),
                st.getConfirmedBy(), st.getConfirmedAt(), st.getCreatedAt(),
                lines.size(), (int) lines.stream().filter(StocktakeLineResponse::counted).count(),
                totalDif, lines);
    }
}
