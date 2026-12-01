package com.sportssession.platform.sessionfinance.application;

import com.sportssession.platform.session.domain.SessionNotFoundException;
import com.sportssession.platform.session.infrastructure.SessionRepository;
import com.sportssession.platform.sessionfinance.domain.SessionFinance;
import com.sportssession.platform.sessionfinance.domain.SessionFinanceShuttleItem;
import com.sportssession.platform.sessionfinance.infrastructure.SessionFinanceRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

@Service
public class SessionFinanceService {

    private final SessionFinanceRepository financeRepository;
    private final SessionRepository sessionRepository;
    private final Clock clock;

    public SessionFinanceService(
            SessionFinanceRepository financeRepository,
            SessionRepository sessionRepository,
            Clock clock
    ) {
        this.financeRepository = financeRepository;
        this.sessionRepository = sessionRepository;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public SessionFinance get(UUID sessionId) {
        requireSession(sessionId);
        return financeRepository.findBySessionId(sessionId)
                .orElseGet(() -> empty(sessionId));
    }

    @Transactional
    public SessionFinance save(SaveSessionFinanceCommand command) {
        requireSession(command.sessionId());
        validate(command);
        financeRepository.save(command, clock.instant());
        return financeRepository.findBySessionId(command.sessionId())
                .orElseThrow(() -> new IllegalStateException(
                        "Session finance was not persisted"
                ));
    }

    private void requireSession(UUID sessionId) {
        if (!sessionRepository.existsById(sessionId)) {
            throw new SessionNotFoundException(sessionId);
        }
    }

    private static void validate(SaveSessionFinanceCommand command) {
        if (command.maleCount() < 0 || command.femaleCount() < 0
                || command.courtCount() < 0) {
            throw new IllegalArgumentException("counts must not be negative");
        }
        if (command.maleFeePerPerson() < 0
                || command.femaleFeePerPerson() < 0
                || command.courtHourlyRate() < 0) {
            throw new IllegalArgumentException(
                    "money values must not be negative"
            );
        }
        if (command.courtHours() == null
                || command.courtHours().signum() < 0) {
            throw new IllegalArgumentException(
                    "courtHours must not be negative"
            );
        }
        if (command.courtHours().scale() > 2) {
            throw new IllegalArgumentException(
                    "courtHours must have at most 2 decimal places"
            );
        }
        if (command.shuttleItems() == null) {
            throw new IllegalArgumentException("shuttleItems is required");
        }
        if (command.shuttleItems().size() > 50) {
            throw new IllegalArgumentException(
                    "shuttleItems must not exceed 50 entries"
            );
        }
        for (SaveSessionFinanceCommand.ShuttleItemInput item
                : command.shuttleItems()) {
            if (item.name() == null || item.name().isBlank()) {
                throw new IllegalArgumentException(
                        "shuttle item name must not be blank"
                );
            }
            if (item.name().strip().length() > 120) {
                throw new IllegalArgumentException(
                        "shuttle item name must not exceed 120 characters"
                );
            }
            if (item.quantity() < 0 || item.unitPrice() < 0) {
                throw new IllegalArgumentException(
                        "shuttle item quantity and price must not be negative"
                );
            }
            if ((item.usedPieces() == null) != (item.piecesPerTube() == null)) {
                throw new IllegalArgumentException(
                        "usedPieces and piecesPerTube must be provided together"
                );
            }
            if (item.usedPieces() != null && item.usedPieces() < 0) {
                throw new IllegalArgumentException(
                        "usedPieces must not be negative"
                );
            }
            if (item.piecesPerTube() != null && item.piecesPerTube() <= 0) {
                throw new IllegalArgumentException(
                        "piecesPerTube must be positive"
                );
            }
        }
    }

    private static SessionFinance empty(UUID sessionId) {
        return new SessionFinance(
                sessionId,
                0,
                0,
                0,
                0,
                0,
                BigDecimal.ZERO,
                0,
                List.<SessionFinanceShuttleItem>of(),
                null,
                null
        );
    }
}
