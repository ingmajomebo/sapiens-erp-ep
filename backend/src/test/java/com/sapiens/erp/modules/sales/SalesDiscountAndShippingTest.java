package com.sapiens.erp.modules.sales;

import com.sapiens.erp.modules.catalog.domain.Product;
import com.sapiens.erp.modules.catalog.domain.ProductRepository;
import com.sapiens.erp.modules.identity.domain.UserRepository;
import com.sapiens.erp.modules.sales.api.dto.SalesOrderDtos.CreateRequest;
import com.sapiens.erp.modules.sales.api.dto.SalesOrderDtos.LineRequest;
import com.sapiens.erp.modules.sales.api.dto.SalesOrderDtos.OrderResponse;
import com.sapiens.erp.modules.sales.api.dto.SalesOrderDtos.PublicCreateRequest;
import com.sapiens.erp.modules.sales.application.SalesOrderService;
import com.sapiens.erp.modules.sales.domain.*;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;

/**
 * Descuento pactado en la línea y domicilio cobrado: las dos cosas que la venta
 * real de la pescadería tiene y que el módulo no sabía registrar.
 */
@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
@DisplayName("Ventas — descuento por línea y domicilio")
class SalesDiscountAndShippingTest {

    @Mock SalesOrderRepository orderRepository;
    @Mock CustomerRepository customerRepository;
    @Mock ProductRepository productRepository;
    @Mock UserRepository userRepository;
    @Mock SalesInvoiceRepository invoiceRepository;
    @Mock SalesOrderStatusHistoryRepository statusHistoryRepository;

    SalesOrderService service;
    Product pargo;

    @BeforeEach
    void setUp() {
        service = new SalesOrderService(orderRepository, customerRepository, productRepository,
                userRepository, invoiceRepository, statusHistoryRepository);
        pargo = Product.create("Pargo Rojo Platero", null, null, BigDecimal.ZERO, null);
        pargo.setSalePrice(new BigDecimal("50000"));
        when(productRepository.findByIdAndDeletedAtIsNull(pargo.getId())).thenReturn(Optional.of(pargo));
        when(customerRepository.save(any(Customer.class))).thenAnswer(i -> i.getArgument(0));
        when(orderRepository.save(any(SalesOrder.class))).thenAnswer(i -> i.getArgument(0));
        when(orderRepository.nextOrderNumberValue()).thenReturn(1L);
    }

    private SalesOrder orderWith(BigDecimal quantity, BigDecimal discountPct, BigDecimal shipping) {
        SalesOrder order = SalesOrder.create("SO-000001", Customer.create("Sergio Flórez", null, null, false),
                SalesChannel.ADMIN, "admin@sapiens.com", null, null,
                DeliveryMethod.DELIVERY, "Calle 54 #86c-220");
        order.setShippingCost(shipping);
        order.addLine(SalesOrderLine.create(pargo, quantity, discountPct));
        return order;
    }

    // ── Aritmética de la línea ────────────────────────────────────────────────

    @Test
    @DisplayName("La línea con descuento cobra lista menos descuento, y guarda ambas cifras")
    void lineAppliesDiscount() {
        SalesOrderLine line = SalesOrderLine.create(pargo, new BigDecimal("2.710"), new BigDecimal("20"));

        assertThat(line.getUnitPrice()).isEqualByComparingTo("50000");   // el precio de lista no se pisa
        assertThat(line.gross()).isEqualByComparingTo("135500");
        assertThat(line.discountAmount()).isEqualByComparingTo("27100");
        assertThat(line.lineTotal()).isEqualByComparingTo("108400");
    }

    @Test
    @DisplayName("Sin descuento la línea sigue cobrando el precio de lista completo")
    void lineWithoutDiscountIsUnchanged() {
        SalesOrderLine line = SalesOrderLine.create(pargo, new BigDecimal("2"));

        assertThat(line.getDiscountPct()).isEqualByComparingTo("0");
        assertThat(line.discountAmount()).isEqualByComparingTo("0");
        assertThat(line.lineTotal()).isEqualByComparingTo("100000");
    }

    // ── Total del pedido ──────────────────────────────────────────────────────

    @Test
    @DisplayName("El domicilio suma al total del pedido y no al subtotal")
    void shippingAddsToOrderTotal() {
        SalesOrder order = orderWith(new BigDecimal("2.710"), new BigDecimal("20"), new BigDecimal("12000"));

        assertThat(order.subtotal()).isEqualByComparingTo("108400");
        assertThat(order.totalDiscounts()).isEqualByComparingTo("27100");
        assertThat(order.total()).isEqualByComparingTo("120400");
    }

    @Test
    @DisplayName("Pedido sin domicilio: el total es el subtotal")
    void orderWithoutShipping() {
        SalesOrder order = orderWith(new BigDecimal("2"), BigDecimal.ZERO, BigDecimal.ZERO);

        assertThat(order.total()).isEqualByComparingTo(order.subtotal());
    }

    // ── La factura hereda ambas cosas del pedido ──────────────────────────────

    @Test
    @DisplayName("El borrador de factura hereda el descuento de la línea y el domicilio del pedido")
    void invoiceInheritsDiscountAndShipping() {
        SalesOrder order = orderWith(new BigDecimal("2.710"), new BigDecimal("20"), new BigDecimal("12000"));

        SalesInvoice inv = SalesInvoice.draft(order, null);
        for (SalesOrderLine ol : order.getLines()) {
            inv.addLine(SalesInvoiceLine.create(ol.getProduct(), ol.getProductName(),
                    ol.getQuantity(), ol.getUnitPrice(), ol.getDiscountPct(), BigDecimal.ZERO));
        }
        inv.recomputeTotals();

        assertThat(inv.getSubtotal()).isEqualByComparingTo("135500");      // bruto, antes de descuento
        assertThat(inv.getTotalDiscounts()).isEqualByComparingTo("27100");
        assertThat(inv.getShippingCost()).isEqualByComparingTo("12000");
        assertThat(inv.getTotal()).isEqualByComparingTo("120400");
    }

    // ── Reglas del canal ──────────────────────────────────────────────────────

    @Test
    @DisplayName("El canal administrativo sí pacta descuento y cobra domicilio")
    void adminChannelKeepsDiscountAndShipping() {
        OrderResponse res = service.createAdmin(new CreateRequest(
                null, "Sergio Flórez", null, null, null,
                DeliveryMethod.DELIVERY, "Calle 54 #86c-220", new BigDecimal("12000"),
                List.of(new LineRequest(pargo.getId(), new BigDecimal("2.710"), new BigDecimal("20")))));

        assertThat(res.subtotal()).isEqualByComparingTo("108400");
        assertThat(res.shippingCost()).isEqualByComparingTo("12000");
        assertThat(res.total()).isEqualByComparingTo("120400");
        assertThat(res.lines().get(0).discountPct()).isEqualByComparingTo("20");
    }

    @Test
    @DisplayName("Por el enlace público el descuento que venga se ignora: lo pacta quien vende")
    void publicChannelIgnoresDiscount() {
        SalesOrderLink link = SalesOrderLink.create("Enlace de prueba");

        OrderResponse res = service.createPublic(link, new PublicCreateRequest(
                "Cliente web", null, null, null,
                DeliveryMethod.DELIVERY, "Calle 54 #86c-220",
                List.of(new LineRequest(pargo.getId(), new BigDecimal("2"), new BigDecimal("90")))));

        assertThat(res.lines().get(0).discountPct()).isEqualByComparingTo("0");
        assertThat(res.total()).isEqualByComparingTo("100000");
    }

    // ── Validaciones ──────────────────────────────────────────────────────────

    @Test
    @DisplayName("Un descuento mayor al 100% se rechaza")
    void rejectsDiscountOverOneHundred() {
        assertThatThrownBy(() -> service.createAdmin(new CreateRequest(
                null, "Cliente", null, null, null,
                DeliveryMethod.PICKUP, null, null,
                List.of(new LineRequest(pargo.getId(), BigDecimal.ONE, new BigDecimal("120"))))))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("entre 0 y 100");
    }

    @Test
    @DisplayName("Un domicilio negativo se rechaza")
    void rejectsNegativeShipping() {
        assertThatThrownBy(() -> service.createAdmin(new CreateRequest(
                null, "Cliente", null, null, null,
                DeliveryMethod.PICKUP, null, new BigDecimal("-1"),
                List.of(new LineRequest(pargo.getId(), BigDecimal.ONE, null)))))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("no puede ser negativo");
    }
}
