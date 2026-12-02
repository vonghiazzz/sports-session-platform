package com.sportssession.platform.sessionfinance.api;

import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.util.List;

public record SaveSessionFinanceRequest(
        @PositiveOrZero(message = "maleCount must not be negative")
        int maleCount,

        @PositiveOrZero(message = "maleFeePerPerson must not be negative")
        long maleFeePerPerson,

        @PositiveOrZero(message = "femaleCount must not be negative")
        int femaleCount,

        @PositiveOrZero(message = "femaleFeePerPerson must not be negative")
        long femaleFeePerPerson,

        @PositiveOrZero(message = "courtCount must not be negative")
        int courtCount,

        @NotNull(message = "courtHours is required")
        @DecimalMin(value = "0.00", message = "courtHours must not be negative")
        @Digits(integer = 6, fraction = 2,
                message = "courtHours must have at most 2 decimal places")
        BigDecimal courtHours,

        @PositiveOrZero(message = "courtHourlyRate must not be negative")
        long courtHourlyRate,

        @NotNull(message = "shuttleItems is required")
        @Size(max = 50, message = "shuttleItems must not exceed 50 entries")
        List<@Valid SessionFinanceShuttleItemRequest> shuttleItems,

        @Size(max = 500, message = "participantPayments must not exceed 500 entries")
        List<@Valid SessionFinanceParticipantPaymentRequest> participantPayments
) {
}
