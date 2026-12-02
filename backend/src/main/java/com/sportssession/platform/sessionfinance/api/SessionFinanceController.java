package com.sportssession.platform.sessionfinance.api;

import com.sportssession.platform.sessionfinance.application.SaveSessionFinanceCommand;
import com.sportssession.platform.sessionfinance.application.SessionFinanceService;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.UUID;

@RestController
@RequestMapping("/api/sessions/{sessionId}/finance")
public class SessionFinanceController {

    private final SessionFinanceService service;

    public SessionFinanceController(SessionFinanceService service) {
        this.service = service;
    }

    @GetMapping
    public SessionFinanceResponse get(@PathVariable UUID sessionId) {
        return SessionFinanceResponse.from(service.get(sessionId));
    }

    @PutMapping
    public SessionFinanceResponse save(
            @PathVariable UUID sessionId,
            @Valid @RequestBody SaveSessionFinanceRequest request
    ) {
        return SessionFinanceResponse.from(service.save(
                new SaveSessionFinanceCommand(
                        sessionId,
                        request.maleCount(),
                        request.maleFeePerPerson(),
                        request.femaleCount(),
                        request.femaleFeePerPerson(),
                        request.courtCount(),
                        request.courtHours(),
                        request.courtHourlyRate(),
                        request.shuttleItems().stream()
                                .map(item ->
                                        new SaveSessionFinanceCommand.ShuttleItemInput(
                                                item.name(),
                                                item.quantity(),
                                                item.unitPrice(),
                                                item.usedPieces(),
                                                item.piecesPerTube(),
                                                item.openingPieces(),
                                                item.closingPieces()
                                        )
                                )
                                .toList(),
                        request.participantPayments() == null
                                ? null
                                : request.participantPayments().stream()
                                .map(payment ->
                                        new SaveSessionFinanceCommand.ParticipantPaymentInput(
                                                payment.sessionParticipantId(),
                                                payment.amountOwed(),
                                                payment.amountPaid()
                                        )
                                )
                                .toList()
                )
        ));
    }

    @PostMapping("/close")
    public SessionFinanceResponse close(@PathVariable UUID sessionId) {
        return SessionFinanceResponse.from(service.close(sessionId));
    }
}
