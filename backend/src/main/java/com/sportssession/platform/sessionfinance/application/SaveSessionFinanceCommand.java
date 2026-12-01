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
        List<ShuttleItemInput> shuttleItems
) {
    public record ShuttleItemInput(
            String name,
            int quantity,
            long unitPrice,
            Integer usedPieces,
            Integer piecesPerTube
    ) {
    }
}
