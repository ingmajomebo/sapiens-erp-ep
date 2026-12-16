package com.sapiens.erp.modules.inventory.domain.exception;

import java.util.UUID;

public class LotNotFoundException extends RuntimeException {

    public LotNotFoundException(UUID id) {
        super("Lot not found: " + id);
    }
}
