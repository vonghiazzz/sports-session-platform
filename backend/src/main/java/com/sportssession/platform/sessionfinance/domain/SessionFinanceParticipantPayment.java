package com.sportssession.platform.sessionfinance.domain;

import java.util.Objects;
import java.util.UUID;

public record SessionFinanceParticipantPayment(
        UUID sessionParticipantId,
        int participantCode,
        String displayName,
        long amountOwed,
        long amountPaid
) {
    public SessionFinanceParticipantPayment {
        Objects.requireNonNull(sessionParticipantId, "sessionParticipantId is required");
        Objects.requireNonNull(displayName, "displayName is required");
        displayName = displayName.strip();
        if (participantCode <= 0) throw new IllegalArgumentException("participantCode must be positive");
        if (displayName.isEmpty()) throw new IllegalArgumentException("displayName must not be blank");
        if (amountOwed < 0 || amountPaid < 0) throw new IllegalArgumentException("participant payment amounts must not be negative");
        if (amountPaid > amountOwed) throw new IllegalArgumentException("amountPaid must not exceed amountOwed");
    }

    public SessionFinancePaymentStatus status() {
        if (amountOwed == 0) return SessionFinancePaymentStatus.NOT_DUE;
        if (amountPaid == 0) return SessionFinancePaymentStatus.UNPAID;
        if (amountPaid < amountOwed) return SessionFinancePaymentStatus.PARTIAL;
        return SessionFinancePaymentStatus.PAID;
    }
}
