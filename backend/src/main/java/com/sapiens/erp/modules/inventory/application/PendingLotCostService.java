package com.sapiens.erp.modules.inventory.application;

import com.sapiens.erp.modules.catalog.domain.Product;
import com.sapiens.erp.modules.catalog.domain.ProductRepository;
import com.sapiens.erp.modules.inventory.api.dto.PendingCostDtos.PendingCostLotResponse;
import com.sapiens.erp.modules.inventory.domain.Lot;
import com.sapiens.erp.modules.inventory.domain.LotRepository;
import com.sapiens.erp.modules.inventory.domain.exception.LotNotFoundException;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

/**
 * Lotes que entraron sin costo conocido.
 *
 * <p>Cargar el inventario de apertura es contar pescado mucho antes de tener la
 * factura del proveedor. Estos lotes entran marcados y después reciben su
 * costo.
 *
 * <p>No hace falta corregir ningún movimiento, y por eso siguen siendo
 * inmutables: tanto la valoración del inventario como el costo de las ventas se
 * calculan en vivo sobre {@code lots.purchase_price}, así que al escribir el
 * costo real quedan bien incluso las ventas que ya salieron del lote.
 */
@Service
@RequiredArgsConstructor
public class PendingLotCostService {

    private final LotRepository lotRepository;
    private final ProductRepository productRepository;

    @Transactional(readOnly = true)
    public List<PendingCostLotResponse> listPending() {
        return lotRepository.findPendingCost().stream()
                .map(lot -> PendingCostLotResponse.of(lot, consumido(lot)))
                .toList();
    }

    /**
     * Le pone el costo al lote y rehace el costo promedio del producto.
     *
     * @throws LotNotFoundException  si el lote no existe
     * @throws IllegalStateException si el lote ya tenía costo
     */
    @Transactional
    public PendingCostLotResponse assignCost(UUID lotId, BigDecimal purchasePrice) {
        Lot lot = lotRepository.findById(lotId).orElseThrow(() -> new LotNotFoundException(lotId));

        lot.assignPendingCost(purchasePrice);
        lotRepository.save(lot);

        // El promedio se reconstruye desde los lotes que quedan en bodega en vez
        // de rehacer la media móvil hacia atrás: esa depende del orden en que
        // entraron las cosas, y este lote se saltó su turno. Así además el
        // promedio coincide con lo que reporta la valoración de inventario.
        Product product = lot.getProduct();
        product.setAverageCost(lotRepository.calculateAverageCostFromLots(product.getId()));
        product.setPurchaseCostLast(purchasePrice);
        productRepository.save(product);

        return PendingCostLotResponse.of(lot, consumido(lot));
    }

    /** Cuánto se ha ido ya de este lote (ventas, mermas, ajustes). */
    private BigDecimal consumido(Lot lot) {
        BigDecimal disponible = lotRepository.calculateAvailableQuantity(lot.getId());
        if (disponible == null) return BigDecimal.ZERO;
        return lot.getQuantity().subtract(disponible).max(BigDecimal.ZERO);
    }
}
