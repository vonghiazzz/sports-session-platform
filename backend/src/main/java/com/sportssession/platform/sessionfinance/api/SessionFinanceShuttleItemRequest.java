package com.sportssession.platform.sessionfinance.api;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;

public record SessionFinanceShuttleItemRequest(
        @NotBlank(message = "name must not be blank")
        @Size(max = 120, message = "name must not exceed 120 characters")
        String name,

        @PositiveOrZero(message = "quantity must not be negative")
        int quantity,

        @PositiveOrZero(message = "unitPrice must not be negative")
        long unitPrice
) {
}
