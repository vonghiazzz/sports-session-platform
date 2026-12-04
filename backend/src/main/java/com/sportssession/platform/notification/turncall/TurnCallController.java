package com.sportssession.platform.notification.turncall;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RestController;

import java.time.Clock;
import java.util.List;
import java.util.UUID;

@RestController
public class TurnCallController {
    private final TurnCallService service;
    private final Clock clock;

    public TurnCallController(TurnCallService service, Clock clock) {
        this.service = service;
        this.clock = clock;
    }

    @GetMapping("/api/player-session-access/{token}/turn-calls")
    public List<TurnCallResponse> playerCalls(@PathVariable UUID token) {
        return service.listForPlayer(token).stream().map(call -> TurnCallResponse.from(call, clock)).toList();
    }

    @PostMapping("/api/player-session-access/{token}/turn-calls/{turnCallId}/ack")
    public TurnCallResponse acknowledge(@PathVariable UUID token, @PathVariable UUID turnCallId) {
        return TurnCallResponse.from(service.acknowledge(token, turnCallId), clock);
    }

    @PostMapping("/api/player-session-access/{token}/turn-calls/{turnCallId}/arrive")
    public TurnCallResponse markArrived(@PathVariable UUID token, @PathVariable UUID turnCallId) {
        return TurnCallResponse.from(service.markArrived(token, turnCallId), clock);
    }

    @GetMapping("/api/sessions/{sessionId}/turn-calls")
    public List<TurnCallResponse> sessionCalls(@PathVariable UUID sessionId) {
        return service.listForSession(sessionId).stream().map(call -> TurnCallResponse.from(call, clock)).toList();
    }
}
