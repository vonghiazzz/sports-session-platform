package com.sportssession.platform.sessionfinance.application;

import com.sportssession.platform.session.domain.SessionNotFoundException;
import com.sportssession.platform.session.domain.SessionResourceConflictException;
import com.sportssession.platform.session.infrastructure.SessionParticipantRepository;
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
    private final SessionParticipantRepository participantRepository;
    private final Clock clock;

    public SessionFinanceService(
            SessionFinanceRepository financeRepository,
            SessionRepository sessionRepository,
            SessionParticipantRepository participantRepository,
            Clock clock
    ) {
        this.financeRepository = financeRepository;
        this.sessionRepository = sessionRepository;
        this.participantRepository = participantRepository;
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
        financeRepository.lockSession(command.sessionId());
        validate(command);
        if (financeRepository.isClosed(command.sessionId())) {
            throw new SessionResourceConflictException(
                    "Session finance is already closed: " + command.sessionId()
            );
        }
        validateParticipantPayments(command);
        financeRepository.save(command, clock.instant());
        return financeRepository.findBySessionId(command.sessionId())
                .orElseThrow(() -> new IllegalStateException(
                        "Session finance was not persisted"
                ));
    }

    @Transactional
    public SessionFinance close(UUID sessionId) {
        requireSession(sessionId);
        financeRepository.lockSession(sessionId);
        SessionFinance finance = financeRepository.findBySessionId(sessionId)
                .orElseGet(() -> empty(sessionId));
        if (finance.outstandingAmount() != 0) {
            throw new SessionResourceConflictException(
                    "Session finance cannot close with outstanding participant payments"
            );
        }
        financeRepository.close(sessionId, clock.instant());
        return financeRepository.findBySessionId(sessionId)
                .orElseThrow(() -> new IllegalStateException(
                        "Session finance was not persisted"
                ));
    }

    private void validateParticipantPayments(SaveSessionFinanceCommand command) {
        if (command.participantPayments() == null) {
            return;
        }
        var ids = command.participantPayments().stream()
                .map(SaveSessionFinanceCommand.ParticipantPaymentInput::sessionParticipantId)
                .distinct()
                .toList();
        if (ids.size() != command.participantPayments().size()) {
            throw new IllegalArgumentException("participantPayments contains duplicate participants");
        }
        if (ids.isEmpty()) {
            return;
        }
        if (participantRepository.findAllBySessionIdAndIdIn(command.sessionId(), ids).size()
                != ids.size()) {
            throw new IllegalArgumentException(
                    "participantPayments contains a participant outside the session"
            );
        }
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
        if (command.participantPayments() != null) {
            if (command.participantPayments().size() > 500) {
                throw new IllegalArgumentException(
                        "participantPayments must not exceed 500 entries"
                );
            }
            for (SaveSessionFinanceCommand.ParticipantPaymentInput payment
                    : command.participantPayments()) {
                if (payment.sessionParticipantId() == null) {
                    throw new IllegalArgumentException(
                            "sessionParticipantId is required"
                    );
                }
                if (payment.amountOwed() < 0 || payment.amountPaid() < 0) {
                    throw new IllegalArgumentException(
                            "participant payment amounts must not be negative"
                    );
                }
                if (payment.amountPaid() > payment.amountOwed()) {
                    throw new IllegalArgumentException(
                            "amountPaid must not exceed amountOwed"
                    );
                }
            }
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
            boolean inventoryProvided =
                    item.openingPieces() != null
                            || item.closingPieces() != null;
            if (!inventoryProvided
                    && ((item.usedPieces() == null)
                    != (item.piecesPerTube() == null))) {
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
            if ((item.openingPieces() == null)
                    != (item.closingPieces() == null)) {
                throw new IllegalArgumentException(
                        "openingPieces and closingPieces must be provided together"
                );
            }
            if (item.openingPieces() != null) {
                if (item.openingPieces() < 0 || item.closingPieces() < 0) {
                    throw new IllegalArgumentException(
                            "inventory pieces must not be negative"
                    );
                }
                if (item.closingPieces() > item.openingPieces()) {
                    throw new IllegalArgumentException(
                            "closingPieces must not exceed openingPieces"
                    );
                }
                if (item.piecesPerTube() == null) {
                    throw new IllegalArgumentException(
                            "piecesPerTube is required when inventory is tracked"
                    );
                }
                int inventoryUsed = item.openingPieces() - item.closingPieces();
                if (item.usedPieces() != null
                        && item.usedPieces() != inventoryUsed) {
                    throw new IllegalArgumentException(
                            "usedPieces must equal openingPieces - closingPieces"
                    );
                }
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
                List.of(),
                null,
                null,
                null
        );
    }
}
