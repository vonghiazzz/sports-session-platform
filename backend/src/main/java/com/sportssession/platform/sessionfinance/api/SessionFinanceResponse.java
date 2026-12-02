package com.sportssession.platform.sessionfinance.api;

import com.sportssession.platform.sessionfinance.domain.SessionFinance;
import com.sportssession.platform.sessionfinance.domain.SessionFinanceParticipantPayment;
import com.sportssession.platform.sessionfinance.domain.SessionFinanceShuttleItem;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

public record SessionFinanceResponse(
        UUID sessionId,
        int maleCount,
        long maleFeePerPerson,
        long maleRevenue,
        int femaleCount,
        long femaleFeePerPerson,
        long femaleRevenue,
        long participantRevenue,
        int courtCount,
        BigDecimal courtHours,
        long courtHourlyRate,
        long courtCost,
        boolean inventoryTrackingSupported,
        List<ShuttleItemResponse> shuttleItems,
        long shuttleCost,
        long totalExpense,
        long netAmount,
        List<ParticipantPaymentResponse> participantPayments,
        long totalOwed,
        long totalPaid,
        long outstandingAmount,
        boolean closed,
        Instant closedAt,
        Instant createdAt,
        Instant updatedAt
) {
    public static SessionFinanceResponse from(SessionFinance finance) {
        return new SessionFinanceResponse(
                finance.sessionId(),
                finance.maleCount(),
                finance.maleFeePerPerson(),
                finance.maleRevenue(),
                finance.femaleCount(),
                finance.femaleFeePerPerson(),
                finance.femaleRevenue(),
                finance.participantRevenue(),
                finance.courtCount(),
                finance.courtHours(),
                finance.courtHourlyRate(),
                finance.courtCost(),
                true,
                finance.shuttleItems().stream()
                        .map(ShuttleItemResponse::from)
                        .toList(),
                finance.shuttleCost(),
                finance.totalExpense(),
                finance.netAmount(),
                finance.participantPayments().stream()
                        .map(ParticipantPaymentResponse::from)
                        .toList(),
                finance.totalOwed(),
                finance.totalPaid(),
                finance.outstandingAmount(),
                finance.closed(),
                finance.closedAt(),
                finance.createdAt(),
                finance.updatedAt()
        );
    }

    public record ParticipantPaymentResponse(
            UUID sessionParticipantId,
            int participantCode,
            String displayName,
            long amountOwed,
            long amountPaid,
            String status
    ) {
        static ParticipantPaymentResponse from(
                SessionFinanceParticipantPayment payment
        ) {
            return new ParticipantPaymentResponse(
                    payment.sessionParticipantId(),
                    payment.participantCode(),
                    payment.displayName(),
                    payment.amountOwed(),
                    payment.amountPaid(),
                    payment.status().name()
            );
        }
    }

    public record ShuttleItemResponse(
            UUID id,
            String name,
            int quantity,
            long unitPrice,
            Integer usedPieces,
            Integer piecesPerTube,
            Integer openingPieces,
            Integer closingPieces,
            long totalCost
    ) {
        static ShuttleItemResponse from(SessionFinanceShuttleItem item) {
            return new ShuttleItemResponse(
                    item.id(),
                    item.name(),
                    item.quantity(),
                    item.unitPrice(),
                    item.usedPieces(),
                    item.piecesPerTube(),
                    item.openingPieces(),
                    item.closingPieces(),
                    item.totalCost()
            );
        }
    }
}
