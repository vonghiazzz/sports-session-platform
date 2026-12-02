package com.sportssession.platform.sessionfinance.api;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PositiveOrZero;

import java.util.UUID;

public record SessionFinanceParticipantPaymentRequest(
        @NotNull(message = "sessionParticipantId is required")
        UUID sessionParticipantId,
        @PositiveOrZero(message = "amountOwed must not be negative")
        long amountOwed,
        @PositiveOrZero(message = "amountPaid must not be negative")
        long amountPaid
) {
}
