package com.sapiens.erp.shared.api;

import com.sapiens.erp.modules.finance.domain.exception.ExpenseAlreadyReconciledException;
import com.sapiens.erp.modules.finance.domain.exception.InsufficientCashException;
import com.sapiens.erp.modules.finance.domain.exception.PaymentExceedsBalanceException;
import com.sapiens.erp.modules.finance.domain.exception.ReceivableHasActivePaymentsException;
import com.sapiens.erp.modules.inventory.domain.exception.InsufficientStockException;
import com.sapiens.erp.modules.marketplace.domain.exception.MarketplaceUnreachableException;
import com.sapiens.erp.modules.storefront.domain.exception.StorefrontAuthException;
import com.sapiens.erp.modules.storefront.domain.exception.StorefrontOutOfStockException;
import com.sapiens.erp.modules.inventory.domain.exception.InsufficientStockAtLocationException;
import com.sapiens.erp.modules.inventory.domain.exception.LocationHasStockException;
import com.sapiens.erp.modules.inventory.domain.exception.LocationNotFoundException;
import com.sapiens.erp.modules.inventory.domain.exception.LotNotFoundException;
import com.sapiens.erp.modules.inventory.domain.exception.SameLocationTransferException;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.validation.FieldError;
import org.springframework.web.HttpRequestMethodNotSupportedException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.MissingServletRequestParameterException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.servlet.resource.NoResourceFoundException;
import org.springframework.http.converter.HttpMessageNotReadableException;

import java.util.stream.Collectors;

@RestControllerAdvice
@Slf4j
public class GlobalExceptionHandler {

    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<ErrorResponse> handleValidation(MethodArgumentNotValidException ex) {
        String message = ex.getBindingResult().getFieldErrors().stream()
                .map(FieldError::getDefaultMessage)
                .collect(Collectors.joining(", "));
        return ResponseEntity.badRequest()
                .body(ErrorResponse.of(400, "VALIDATION_ERROR", message));
    }

    @ExceptionHandler(jakarta.persistence.EntityNotFoundException.class)
    public ResponseEntity<ErrorResponse> handleEntityNotFound(jakarta.persistence.EntityNotFoundException ex) {
        return ResponseEntity.status(HttpStatus.NOT_FOUND)
                .body(ErrorResponse.of(404, "NOT_FOUND", ex.getMessage()));
    }

    @ExceptionHandler(InsufficientStockException.class)
    public ResponseEntity<ErrorResponse> handleInsufficientStock(InsufficientStockException ex) {
        return ResponseEntity.status(HttpStatus.UNPROCESSABLE_ENTITY)
                .body(ErrorResponse.of(422, "INSUFFICIENT_STOCK", ex.getMessage()));
    }

    @ExceptionHandler(InsufficientStockAtLocationException.class)
    public ResponseEntity<ErrorResponse> handleInsufficientStockAtLocation(InsufficientStockAtLocationException ex) {
        return ResponseEntity.status(HttpStatus.UNPROCESSABLE_ENTITY)
                .body(ErrorResponse.of(422, "INSUFFICIENT_STOCK_AT_LOCATION", ex.getMessage()));
    }

    @ExceptionHandler(LocationNotFoundException.class)
    public ResponseEntity<ErrorResponse> handleLocationNotFound(LocationNotFoundException ex) {
        return ResponseEntity.status(HttpStatus.NOT_FOUND)
                .body(ErrorResponse.of(404, "LOCATION_NOT_FOUND", ex.getMessage()));
    }

    @ExceptionHandler(LotNotFoundException.class)
    public ResponseEntity<ErrorResponse> handleLotNotFound(LotNotFoundException ex) {
        return ResponseEntity.status(HttpStatus.NOT_FOUND)
                .body(ErrorResponse.of(404, "LOT_NOT_FOUND", ex.getMessage()));
    }

    @ExceptionHandler(LocationHasStockException.class)
    public ResponseEntity<ErrorResponse> handleLocationHasStock(LocationHasStockException ex) {
        return ResponseEntity.status(HttpStatus.CONFLICT)
                .body(ErrorResponse.of(409, "LOCATION_HAS_STOCK", ex.getMessage()));
    }

    @ExceptionHandler(SameLocationTransferException.class)
    public ResponseEntity<ErrorResponse> handleSameLocationTransfer(SameLocationTransferException ex) {
        return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                .body(ErrorResponse.of(400, "SAME_LOCATION_TRANSFER", ex.getMessage()));
    }

    @ExceptionHandler(ExpenseAlreadyReconciledException.class)
    public ResponseEntity<ErrorResponse> handleExpenseReconciled(ExpenseAlreadyReconciledException ex) {
        return ResponseEntity.status(HttpStatus.UNPROCESSABLE_ENTITY)
                .body(ErrorResponse.of(422, "EXPENSE_RECONCILED", ex.getMessage()));
    }

    @ExceptionHandler(ReceivableHasActivePaymentsException.class)
    public ResponseEntity<ErrorResponse> handleReceivableHasActivePayments(ReceivableHasActivePaymentsException ex) {
        return ResponseEntity.status(HttpStatus.CONFLICT)
                .body(ErrorResponse.of(409, "RECEIVABLE_HAS_ACTIVE_PAYMENTS", ex.getMessage()));
    }

    @ExceptionHandler(InsufficientCashException.class)
    public ResponseEntity<ErrorResponse> handleInsufficientCash(InsufficientCashException ex) {
        return ResponseEntity.status(HttpStatus.UNPROCESSABLE_ENTITY)
                .body(ErrorResponse.of(422, "INSUFFICIENT_CASH", ex.getMessage()));
    }

    @ExceptionHandler(PaymentExceedsBalanceException.class)
    public ResponseEntity<ErrorResponse> handlePaymentExceedsBalance(PaymentExceedsBalanceException ex) {
        return ResponseEntity.status(HttpStatus.UNPROCESSABLE_ENTITY)
                .body(ErrorResponse.of(422, "PAYMENT_EXCEEDS_BALANCE", ex.getMessage()));
    }

    @ExceptionHandler(BadCredentialsException.class)
    public ResponseEntity<ErrorResponse> handleBadCredentials(BadCredentialsException ex) {
        return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                .body(ErrorResponse.of(401, "UNAUTHORIZED", ex.getMessage()));
    }

    @ExceptionHandler(AccessDeniedException.class)
    public ResponseEntity<ErrorResponse> handleAccessDenied(AccessDeniedException ex) {
        return ResponseEntity.status(HttpStatus.FORBIDDEN)
                .body(ErrorResponse.of(403, "FORBIDDEN", "You do not have permission for this operation"));
    }

    /**
     * 502: el fallo es de la plataforma de domicilios, no nuestro.
     *
     * <p>Va antes del manejador genérico para que no salga como «Internal server
     * error»: quien está en el mostrador tiene que saber que no se descontó nada
     * y que puede volver a intentarlo.
     */
    @ExceptionHandler(MarketplaceUnreachableException.class)
    public ResponseEntity<ErrorResponse> handleMarketplaceUnreachable(
            MarketplaceUnreachableException ex) {
        return ResponseEntity.status(HttpStatus.BAD_GATEWAY)
                .body(ErrorResponse.of(502, "BAD_GATEWAY", ex.getMessage()));
    }

    @ExceptionHandler(IllegalArgumentException.class)
    public ResponseEntity<ErrorResponse> handleIllegalArgument(IllegalArgumentException ex) {
        return ResponseEntity.status(HttpStatus.CONFLICT)
                .body(ErrorResponse.of(409, "CONFLICT", ex.getMessage()));
    }

    /** 422 con el detalle de la presentación, para que la tienda pueda señalarla. */
    @ExceptionHandler(StorefrontOutOfStockException.class)
    public ResponseEntity<StorefrontOutOfStockResponse> handleStorefrontOutOfStock(
            StorefrontOutOfStockException ex) {
        return ResponseEntity.status(HttpStatus.UNPROCESSABLE_ENTITY)
                .body(new StorefrontOutOfStockResponse(
                        422, "INSUFFICIENT_STOCK", ex.getMessage(),
                        ex.getPresentationId(), ex.getProductName(), ex.getPresentationName(),
                        java.time.Instant.now()));
    }

    public record StorefrontOutOfStockResponse(
            int status, String error, String message,
            java.util.UUID presentationId, String productName, String presentationName,
            java.time.Instant timestamp) {}

    @ExceptionHandler(StorefrontAuthException.class)
    public ResponseEntity<ErrorResponse> handleStorefrontAuth(StorefrontAuthException ex) {
        return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                .body(ErrorResponse.of(401, "UNAUTHORIZED", ex.getMessage()));
    }

    /**
     * Un servicio que lanza ResponseStatusException ya decidió su código y su
     * mensaje. Sin este manejador caía en el catch-all de abajo y el usuario
     * veía «Internal server error» en vez de «Ya existe una sesión de caja
     * abierta». Afecta sobre todo a caja y a roles, que validan así.
     */
    @ExceptionHandler(ResponseStatusException.class)
    public ResponseEntity<ErrorResponse> handleResponseStatus(ResponseStatusException ex) {
        HttpStatus status = HttpStatus.resolve(ex.getStatusCode().value());
        if (status == null) status = HttpStatus.INTERNAL_SERVER_ERROR;
        String message = ex.getReason() != null ? ex.getReason() : status.getReasonPhrase();
        if (status.is5xxServerError()) log.error("Error de servidor con estado explícito", ex);
        return ResponseEntity.status(status)
                .body(ErrorResponse.of(status.value(), status.name(), message));
    }

    /**
     * Regla de negocio incumplida por el estado del documento: confirmar una
     * orden ya confirmada, recibir una que no lo está, pagar una factura
     * saldada. Es un conflicto (409), no una falla del servidor.
     */
    @ExceptionHandler(IllegalStateException.class)
    public ResponseEntity<ErrorResponse> handleIllegalState(IllegalStateException ex) {
        return ResponseEntity.status(HttpStatus.CONFLICT)
                .body(ErrorResponse.of(409, "CONFLICT", ex.getMessage()));
    }

    /** Cuerpo ausente o mal formado: es culpa de la petición, no del servidor. */
    @ExceptionHandler(HttpMessageNotReadableException.class)
    public ResponseEntity<ErrorResponse> handleUnreadableBody(HttpMessageNotReadableException ex) {
        return ResponseEntity.badRequest()
                .body(ErrorResponse.of(400, "VALIDATION_ERROR", "El cuerpo de la petición no se pudo leer"));
    }

    @ExceptionHandler(MissingServletRequestParameterException.class)
    public ResponseEntity<ErrorResponse> handleMissingParam(MissingServletRequestParameterException ex) {
        return ResponseEntity.badRequest()
                .body(ErrorResponse.of(400, "VALIDATION_ERROR",
                        "Falta el parámetro obligatorio '" + ex.getParameterName() + "'"));
    }

    @ExceptionHandler(MethodArgumentTypeMismatchException.class)
    public ResponseEntity<ErrorResponse> handleTypeMismatch(MethodArgumentTypeMismatchException ex) {
        return ResponseEntity.badRequest()
                .body(ErrorResponse.of(400, "VALIDATION_ERROR",
                        "El valor de '" + ex.getName() + "' no tiene el formato esperado"));
    }

    @ExceptionHandler(HttpRequestMethodNotSupportedException.class)
    public ResponseEntity<ErrorResponse> handleMethodNotSupported(HttpRequestMethodNotSupportedException ex) {
        return ResponseEntity.status(HttpStatus.METHOD_NOT_ALLOWED)
                .body(ErrorResponse.of(405, "METHOD_NOT_ALLOWED",
                        "El método " + ex.getMethod() + " no aplica a esta ruta"));
    }

    @ExceptionHandler(NoResourceFoundException.class)
    public ResponseEntity<ErrorResponse> handleNoResource(NoResourceFoundException ex) {
        return ResponseEntity.status(HttpStatus.NOT_FOUND)
                .body(ErrorResponse.of(404, "NOT_FOUND", "La ruta solicitada no existe"));
    }

    @ExceptionHandler(Exception.class)
    public ResponseEntity<ErrorResponse> handleGeneral(Exception ex) {
        log.error("Unhandled exception", ex);
        return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                .body(ErrorResponse.of(500, "INTERNAL_ERROR", "Internal server error"));
    }
}
