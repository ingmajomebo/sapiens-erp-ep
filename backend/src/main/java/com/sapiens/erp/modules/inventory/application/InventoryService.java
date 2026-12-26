package com.sapiens.erp.modules.inventory.application;

import com.sapiens.erp.modules.catalog.domain.Product;
import com.sapiens.erp.modules.catalog.domain.ProductRepository;
import com.sapiens.erp.modules.catalog.domain.Warehouse;
import com.sapiens.erp.modules.catalog.domain.WarehouseRepository;
import com.sapiens.erp.modules.catalog.domain.exception.ProductNotFoundException;
import com.sapiens.erp.modules.inventory.api.dto.*;
import com.sapiens.erp.modules.inventory.domain.*;
import com.sapiens.erp.modules.inventory.domain.exception.*;
import com.sapiens.erp.shared.security.CurrentUser;
import jakarta.persistence.EntityManager;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Slf4j
public class InventoryService {

    private final ProductRepository productRepository;
    private final LotRepository lotRepository;
    private final InventoryMovementRepository movementRepository;
    private final MovementLotRepository movementLotRepository;
    private final WarehouseRepository warehouseRepository;
    private final StorageLocationService storageLocationService;
    private final LotLocationCorrectionService lotLocationCorrectionService;
    private final EntityManager entityManager;
    private final CurrentUser currentUser;

    // ── Stock queries ──────────────────────────────────────────────────────────

    @Transactional(readOnly = true)
    public StockResponse getStock(UUID productId) {
        Product product = requireProduct(productId);
        BigDecimal stock = movementRepository.calculateCurrentStock(productId);
        return StockResponse.of(product, stock, warehouseStocksFor(productId));
    }

    @Transactional(readOnly = true)
    public Page<StockResponse> listStock(Pageable pageable) {
        return productRepository.findAllByDeletedAtIsNull(pageable)
                .map(p -> StockResponse.of(p, movementRepository.calculateCurrentStock(p.getId()),
                        warehouseStocksFor(p.getId())));
    }

    private List<StockResponse.WarehouseStock> warehouseStocksFor(UUID productId) {
        return movementRepository.stockAllLocations(productId).stream()
                .map(row -> new StockResponse.WarehouseStock(
                        UUID.fromString(row[0].toString()),
                        row[1].toString(),
                        new BigDecimal(row[2].toString())))
                .collect(Collectors.toList());
    }

    @Transactional(readOnly = true)
    public List<LotResponse> getLots(UUID productId) {
        requireProduct(productId);
        return lotRepository.findByProductIdOrderByReceivedAtDesc(productId)
                .stream()
                .map(lot -> {
                    BigDecimal available = lotRepository.calculateAvailableQuantity(lot.getId());
                    return LotResponse.of(lot, available != null ? available : BigDecimal.ZERO);
                })
                .toList();
    }

    @Transactional(readOnly = true)
    public List<LotResponse> getExpiringLots(int days) {
        java.time.LocalDate threshold = java.time.LocalDate.now().plusDays(days);
        return lotRepository.findExpiringLots(threshold).stream()
                .map(lot -> {
                    BigDecimal available = lotRepository.calculateAvailableQuantity(lot.getId());
                    return LotResponse.of(lot, available != null ? available : BigDecimal.ZERO);
                })
                .filter(lr -> lr.availableQuantity().compareTo(BigDecimal.ZERO) > 0)
                .toList();
    }

    @Transactional(readOnly = true)
    public Page<MovementResponse> getMovements(UUID productId, Pageable pageable) {
        if (productId != null) {
            requireProduct(productId);
            return movementRepository.findByProductIdOrderByCreatedAtDesc(productId, pageable)
                    .map(MovementResponse::of);
        }
        return movementRepository.findAllByOrderByCreatedAtDesc(pageable)
                .map(MovementResponse::of);
    }

    @Transactional(readOnly = true)
    public Page<MovementResponse> getTransfers(Pageable pageable) {
        return movementRepository.findByMovementTypeOrderByCreatedAtDesc(MovementType.TRANSFER, pageable)
                .map(MovementResponse::of);
    }

    // ── ENTRY: receive goods, create lot, recalculate average cost ───────────

    @Transactional
    public MovementResponse registerEntry(EntryRequest req) {
        return registerEntry(req, null, null);
    }

    /** Igual, dejando dicho qué documento lo originó (recepción, devolución). */
    @Transactional
    public MovementResponse registerEntry(EntryRequest req, MovementSourceType origen, UUID documentoId) {
        Product product = requireProduct(req.productId());

        Warehouse warehouse = resolveToLocation(req.warehouseId());

        Lot lot = Lot.create(
                product,
                req.quantity(),
                req.purchasePrice(),
                req.receivedAt(),
                req.expiresAt(),
                req.invoiceNumber(),
                req.notes(),
                warehouse
        );
        lotRepository.save(lot);

        // Un costo pendiente no entra al promedio: promediar contra cero lo
        // hundiría, y el promedio hundido se arrastra a todo lo que venga
        // después. El promedio se recalcula cuando el lote reciba su costo.
        BigDecimal prevAvg = null;
        if (!lot.isCostPending()) {
            BigDecimal stockBefore = movementRepository.calculateCurrentStock(req.productId());
            prevAvg = product.applyEntryAndRecalculateCost(stockBefore, req.quantity(), req.purchasePrice());
            productRepository.save(product);
        }

        InventoryMovement movement = InventoryMovement.create(
                product, MovementType.ENTRY,
                req.quantity(), req.purchasePrice(),
                prevAvg, lot.isCostPending() ? null : product.getAverageCost(),
                null, warehouse,
                null, req.notes(), currentUser.resolve(req.createdBy())
        );
        if (origen != null) movement.linkTo(origen, documentoId);
        movementRepository.save(movement);

        return MovementResponse.of(movement);
    }

    // ── EXIT: consume stock FIFO ───────────────────────────────────────────────

    @Transactional
    public MovementResponse registerExit(ExitRequest req) {
        return registerExit(req, null, null);
    }

    /** Igual, dejando dicho qué documento lo originó (venta, devolución a proveedor). */
    @Transactional
    public MovementResponse registerExit(ExitRequest req, MovementSourceType origen, UUID documentoId) {
        return registerExit(req, origen, documentoId, false);
    }

    /**
     * Igual, pudiendo registrar una salida mayor que la existencia.
     *
     * <p>Solo para capturar una venta que ya ocurrió. El invariante «stock no
     * negativo» protege la operación del día: en el mostrador, un faltante es
     * un error que hay que resolver antes de cobrar. Pero cuando la factura se
     * carga días después, la mercancía ya salió; rechazar el registro no la
     * devuelve, solo deja la venta sin registrar y el inventario mintiendo por
     * partida doble.
     *
     * <p>La existencia negativa que queda es la señal de que hace falta un
     * conteo, y por eso se registra como advertencia en vez de esconderse.
     */
    @Transactional
    public MovementResponse registerExit(ExitRequest req, MovementSourceType origen, UUID documentoId,
                                         boolean allowNegativeStock) {
        Product product = requireProduct(req.productId());
        Warehouse fromLocation = resolveFromLocation(req.fromLocationId());

        List<LotConsumption> consumptions = allowNegativeStock
                ? consumeAllowingNegative(product, req.quantity(), "Salida de " + product.getName())
                : fromLocation != null
                ? consumeFIFOAtLocation(product, req.quantity(), fromLocation)
                : consumeFIFO(product, req.quantity());

        InventoryMovement movement = InventoryMovement.create(
                product, MovementType.EXIT,
                req.quantity(), null,
                null, null,
                fromLocation, null,
                req.reason(), req.notes(), currentUser.resolve(req.createdBy())
        );
        if (origen != null) movement.linkTo(origen, documentoId);
        movementRepository.save(movement);
        saveMovementLots(movement, consumptions);

        return MovementResponse.of(movement);
    }

    // ── WASTE: merma requires reason, consumes FIFO ───────────────────────────

    @Transactional
    public MovementResponse registerWaste(WasteRequest req) {
        Product product = requireProduct(req.productId());
        Warehouse fromLocation = resolveFromLocation(req.fromLocationId());

        List<LotConsumption> consumptions = fromLocation != null
                ? consumeFIFOAtLocation(product, req.quantity(), fromLocation)
                : consumeFIFO(product, req.quantity());

        InventoryMovement movement = InventoryMovement.create(
                product, MovementType.WASTE,
                req.quantity(), null,
                null, null,
                fromLocation, null,
                req.reason(), req.notes(), currentUser.resolve(req.createdBy())
        );
        movementRepository.save(movement);
        saveMovementLots(movement, consumptions);

        return MovementResponse.of(movement);
    }

    // ── ADJUSTMENT ─────────────────────────────────────────────────────────────

    @Transactional
    public MovementResponse registerAdjustment(AdjustmentRequest req) {
        return registerAdjustment(req, null, null);
    }

    /** Igual, dejando dicho qué documento lo originó (conteo físico, anulación). */
    @Transactional
    public MovementResponse registerAdjustment(AdjustmentRequest req, MovementSourceType origen, UUID documentoId) {
        Product product = requireProduct(req.productId());

        Warehouse fromLocation = null;
        Warehouse toLocation = null;

        if (req.type() == MovementType.NEGATIVE_ADJUSTMENT) {
            BigDecimal current = movementRepository.calculateCurrentStock(req.productId());
            if (current.compareTo(req.quantity()) < 0) {
                throw new InsufficientStockException(req.productId(), current, req.quantity());
            }
            fromLocation = resolveFromLocation(req.fromLocationId());
        } else if (req.type() == MovementType.POSITIVE_ADJUSTMENT) {
            toLocation = resolveToLocation(req.toLocationId());
        }

        BigDecimal prevAvg = null;
        if (req.type() == MovementType.POSITIVE_ADJUSTMENT && req.unitCost() != null) {
            BigDecimal stockBefore = movementRepository.calculateCurrentStock(req.productId());
            prevAvg = product.applyEntryAndRecalculateCost(stockBefore, req.quantity(), req.unitCost());
            productRepository.save(product);
        }

        InventoryMovement movement = InventoryMovement.create(
                product, req.type(),
                req.quantity(), req.unitCost(),
                prevAvg, prevAvg != null ? product.getAverageCost() : null,
                fromLocation, toLocation,
                req.reason(), req.notes(), currentUser.resolve(req.createdBy())
        );
        if (origen != null) movement.linkTo(origen, documentoId);
        movementRepository.save(movement);
        return MovementResponse.of(movement);
    }

    // ── ASSIGN LOT LOCATION (historical correction) ───────────────────────────

    @Transactional
    public LotResponse assignLotLocation(UUID lotId, UUID targetLocationId, String reason) {
        Lot lot = lotRepository.findById(lotId)
                .orElseThrow(() -> new IllegalArgumentException("Lote no encontrado: " + lotId));

        if (lot.getWarehouse() != null) {
            throw new IllegalArgumentException(
                    "El lote ya tiene ubicación asignada: " + lot.getWarehouse().getName());
        }

        Warehouse location = warehouseRepository.findByIdAndDeletedAtIsNull(targetLocationId)
                .orElseThrow(() -> new LocationNotFoundException(targetLocationId));

        String invoiceNumber = lot.getInvoiceNumber();
        if (invoiceNumber == null) {
            throw new IllegalArgumentException("El lote no tiene número de factura para vincular el movimiento");
        }

        UUID productId = lot.getProduct().getId();
        lotLocationCorrectionService.correctLotAndMovement(
                lotId, location.getId(), productId, invoiceNumber);

        // JdbcTemplate bypasses Hibernate's first-level cache; refresh to see the updated state
        entityManager.refresh(lot);
        BigDecimal available = lotRepository.calculateAvailableQuantity(lotId);
        return LotResponse.of(lot, available != null ? available : BigDecimal.ZERO);
    }

    // ── TRANSFER ──────────────────────────────────────────────────────────────

    @Transactional
    public MovementResponse registerTransfer(TransferRequest req) {
        if (req.fromLocationId().equals(req.toLocationId())) {
            throw new SameLocationTransferException();
        }

        Product product = requireProduct(req.productId());

        Warehouse fromLocation = warehouseRepository.findByIdAndDeletedAtIsNull(req.fromLocationId())
                .orElseThrow(() -> new LocationNotFoundException(req.fromLocationId()));
        Warehouse toLocation = warehouseRepository.findByIdAndDeletedAtIsNull(req.toLocationId())
                .orElseThrow(() -> new LocationNotFoundException(req.toLocationId()));

        List<LotConsumption> consumptions;
        if (req.lotId() != null) {
            // Specific lot requested
            Lot lot = lotRepository.findById(req.lotId())
                    .orElseThrow(() -> new IllegalArgumentException("Lot not found: " + req.lotId()));
            BigDecimal available = lotRepository.calculateAvailableAtLocation(req.lotId(), req.fromLocationId());
            if (available == null || available.compareTo(req.quantity()) < 0) {
                BigDecimal avail = available != null ? available : BigDecimal.ZERO;
                throw new InsufficientStockAtLocationException(
                        product.getId(), fromLocation.getName(), avail, req.quantity());
            }
            consumptions = List.of(new LotConsumption(lot, req.quantity()));
        } else {
            consumptions = consumeFIFOAtLocation(product, req.quantity(), fromLocation);
        }

        InventoryMovement movement = InventoryMovement.createTransfer(
                product, req.quantity(), fromLocation, toLocation,
                req.reason(), req.notes(), currentUser.resolve(req.createdBy())
        );
        movementRepository.save(movement);
        saveMovementLots(movement, consumptions);

        return MovementResponse.of(movement);
    }

    // ── Consumo para transformaciones ──────────────────────────────────────────

    /**
     * Consume lotes FIFO SIN bloquear cuando el stock registrado no alcanza.
     *
     * <p>Existe aparte de {@link #registerExit} a propósito. El invariante
     * "stock no negativo" sigue vigente para ventas y mermas: ahí un faltante
     * es un error que hay que resolver antes de facturar. En producción no:
     * si se procesaron 10 kg y el sistema solo tenía 8 registrados, el pescado
     * ya está cortado. Detener la captura no devuelve el pescado; solo impide
     * registrar lo que ocurrió.
     *
     * <p>La existencia negativa resultante es la señal de que hay que hacer un
     * conteo, y por eso se informa como advertencia en vez de esconderse.
     *
     * @return los lotes efectivamente consumidos, que pueden sumar MENOS que
     *         la cantidad pedida cuando no había suficiente.
     */
    @Transactional
    public List<LotConsumption> consumeForTransformation(Product product, BigDecimal required,
                                                          Warehouse location) {
        return consumeAllowingNegative(product, required, "Transformación");
    }

    /**
     * Consume lotes FIFO hasta donde alcancen, sin exigir que alcancen.
     *
     * <p>Lo comparten la transformación y la carga de ventas ya ocurridas: en
     * los dos casos el pescado ya se movió y lo único que falta es anotarlo.
     *
     * @return los lotes efectivamente consumidos, que pueden sumar MENOS que
     *         la cantidad pedida cuando no había suficiente.
     */
    @Transactional
    public List<LotConsumption> consumeAllowingNegative(Product product, BigDecimal required,
                                                         String contexto) {
        List<Lot> lots = lotRepository.findAvailableByProductFIFO(product.getId());

        List<LotConsumption> consumptions = new ArrayList<>();
        BigDecimal remaining = required;

        for (Lot lot : lots) {
            if (remaining.compareTo(BigDecimal.ZERO) <= 0) break;
            BigDecimal available = lotRepository.calculateAvailableQuantity(lot.getId());
            if (available == null || available.compareTo(BigDecimal.ZERO) <= 0) continue;
            BigDecimal toConsume = available.min(remaining);
            consumptions.add(new LotConsumption(lot, toConsume));
            remaining = remaining.subtract(toConsume);
        }

        if (remaining.compareTo(BigDecimal.ZERO) > 0) {
            log.warn("{} consume {} de {} pero solo había {} en lotes: la existencia queda negativa",
                    contexto, required, product.getName(), required.subtract(remaining));
        }
        return consumptions;
    }

    /** Persiste el vínculo movimiento-lote. Expuesto para las transformaciones. */
    @Transactional
    public void linkMovementLots(InventoryMovement movement, List<LotConsumption> consumptions) {
        saveMovementLots(movement, consumptions);
    }

    // ── FIFO helpers ───────────────────────────────────────────────────────────

    /** Global FIFO across all locations (backward-compatible). */
    private List<LotConsumption> consumeFIFO(Product product, BigDecimal required) {
        BigDecimal currentStock = movementRepository.calculateCurrentStock(product.getId());
        if (currentStock.compareTo(required) < 0) {
            throw new InsufficientStockException(product.getId(), currentStock, required);
        }

        List<Lot> lots = lotRepository.findAvailableByProductFIFO(product.getId());
        List<LotConsumption> consumptions = new ArrayList<>();
        BigDecimal remaining = required;

        for (Lot lot : lots) {
            if (remaining.compareTo(BigDecimal.ZERO) <= 0) break;
            BigDecimal available = lotRepository.calculateAvailableQuantity(lot.getId());
            if (available == null || available.compareTo(BigDecimal.ZERO) <= 0) continue;
            BigDecimal toConsume = available.min(remaining);
            consumptions.add(new LotConsumption(lot, toConsume));
            remaining = remaining.subtract(toConsume);
        }

        return consumptions;
    }

    /** Location-aware FIFO — only consumes lots available at the given location. */
    private List<LotConsumption> consumeFIFOAtLocation(Product product, BigDecimal required,
                                                        Warehouse location) {
        BigDecimal stockAtLocation = movementRepository.calculateStockAtLocation(
                product.getId(), location.getId());
        if (stockAtLocation.compareTo(required) < 0) {
            throw new InsufficientStockAtLocationException(
                    product.getId(), location.getName(), stockAtLocation, required);
        }

        List<Object[]> rows = lotRepository.findAvailableByProductAndLocationFIFO(
                product.getId(), location.getId());
        List<LotConsumption> consumptions = new ArrayList<>();
        BigDecimal remaining = required;

        for (Object[] row : rows) {
            if (remaining.compareTo(BigDecimal.ZERO) <= 0) break;
            UUID lotId = row[0] instanceof UUID ? (UUID) row[0] : UUID.fromString(row[0].toString());
            BigDecimal available = new BigDecimal(row[3].toString());
            if (available.compareTo(BigDecimal.ZERO) <= 0) continue;
            Lot lot = lotRepository.findById(lotId)
                    .orElseThrow(() -> new IllegalStateException("Lot not found: " + lotId));
            BigDecimal toConsume = available.min(remaining);
            consumptions.add(new LotConsumption(lot, toConsume));
            remaining = remaining.subtract(toConsume);
        }

        return consumptions;
    }

    /** Resolve fromLocationId: explicit > default > null (falls back to global FIFO). */
    /**
     * Ubicación donde entra la mercancía.
     *
     * <p>Sin decir ubicación entra a la predeterminada, igual que
     * {@link #resolveFromLocation} saca de ella. Si una entrada quedara sin
     * ubicación mientras la salida sí la busca, el stock existiría en el total
     * del producto pero no en la bodega, y la venta se caería con 422 por
     * "stock insuficiente" teniendo el pescado en la nevera.
     */
    private Warehouse resolveToLocation(UUID toLocationId) {
        if (toLocationId != null) {
            return warehouseRepository.findByIdAndDeletedAtIsNull(toLocationId)
                    .orElseThrow(() -> new LocationNotFoundException(toLocationId));
        }
        return storageLocationService.findDefault().orElse(null);
    }

    private Warehouse resolveFromLocation(UUID fromLocationId) {
        if (fromLocationId != null) {
            return warehouseRepository.findByIdAndDeletedAtIsNull(fromLocationId)
                    .orElseThrow(() -> new LocationNotFoundException(fromLocationId));
        }
        return storageLocationService.findDefault().orElse(null);
    }

    private void saveMovementLots(InventoryMovement movement, List<LotConsumption> consumptions) {
        consumptions.forEach(c ->
                movementLotRepository.save(MovementLot.create(movement, c.lot(), c.quantity()))
        );
    }

    private Product requireProduct(UUID productId) {
        return productRepository.findByIdAndDeletedAtIsNull(productId)
                .orElseThrow(() -> new ProductNotFoundException(productId));
    }

    public record LotConsumption(Lot lot, BigDecimal quantity) {}
}
