package com.sportssession.platform.sessionfinance.application;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

public record SaveSessionFinanceCommand(
        UUID sessionId,
        int maleCount,
        long maleFeePerPerson,
        int femaleCount,
        long femaleFeePerPerson,
        int courtCount,
        BigDecimal courtHours,
        long courtHourlyRate,
        List<ShuttleItemInput> shuttleItems,
        List<ParticipantPaymentInput> participantPayments
) {
    public SaveSessionFinanceCommand(
            UUID sessionId,
            int maleCount,
            long maleFeePerPerson,
            int femaleCount,
            long femaleFeePerPerson,
            int courtCount,
            BigDecimal courtHours,
            long courtHourlyRate,
            List<ShuttleItemInput> shuttleItems
    ) {
        this(
                sessionId,
                maleCount,
                maleFeePerPerson,
                femaleCount,
                femaleFeePerPerson,
                courtCount,
                courtHours,
                courtHourlyRate,
                shuttleItems,
                null
        );
    }

    public record ShuttleItemInput(
            String name,
            int quantity,
            long unitPrice,
            Integer usedPieces,
            Integer piecesPerTube
    ) {
    }

    public record ParticipantPaymentInput(
            UUID sessionParticipantId,
            long amountOwed,
            long amountPaid
    ) {
    }
}
