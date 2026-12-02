package com.sportssession.platform.session.api;

import com.sportssession.platform.player.application.PlayerResult;
import com.sportssession.platform.player.application.PlayerService;
import com.sportssession.platform.session.application.PlayerPushSubscriptionService;
import com.sportssession.platform.session.application.PlayerSessionSnapshotService;
import com.sportssession.platform.session.domain.SessionParticipant;
import com.sportssession.platform.session.realtime.PlayerSessionRealtimeBroker;
import com.sportssession.platform.session.application.SessionService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.validation.BindingResult;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/player-session-access")
public class PlayerSessionAccessController {

    private final SessionService sessionService;
    private final PlayerPushSubscriptionService subscriptions;
    private final PlayerService playerService;
    private final PlayerSessionSnapshotService snapshots;
    private final PlayerSessionRealtimeBroker realtime;

    public PlayerSessionAccessController(
            SessionService sessionService,
            PlayerPushSubscriptionService subscriptions,
            PlayerService playerService,
            PlayerSessionSnapshotService snapshots,
            PlayerSessionRealtimeBroker realtime
    ) {
        this.sessionService = sessionService;
        this.subscriptions = subscriptions;
        this.playerService = playerService;
        this.snapshots = snapshots;
        this.realtime = realtime;
    }

    @GetMapping("/{token}")
    public PlayerSessionAccessResponse resolve(@PathVariable UUID token) {
        SessionParticipant participant =
                sessionService.resolvePlayerSessionAccess(token);
        PlayerResult player = playerService.getPlayer(participant.playerId());
        return PlayerSessionAccessResponse.from(
                participant,
                player.player()
        );
    }

    @GetMapping("/{token}/snapshot")
    public PlayerSessionSnapshotResponse snapshot(@PathVariable UUID token) {
        return snapshots.get(token);
    }

    @GetMapping(
            value = "/{token}/events",
            produces = MediaType.TEXT_EVENT_STREAM_VALUE
    )
    public SseEmitter events(@PathVariable UUID token) {
        SessionParticipant participant =
                sessionService.resolvePlayerSessionAccess(token);
        return realtime.subscribe(
                participant.sessionId(),
                participant.id()
        );
    }

    @PutMapping("/{token}/phone-number")
    public PlayerSessionAccessResponse setPhoneNumber(
            @PathVariable UUID token,
            @Valid @RequestBody SetPlayerPhoneNumberRequest request
    ) {
        SessionParticipant participant =
                sessionService.resolvePlayerSessionAccess(token);
        PlayerResult player = playerService.setPhoneNumberIfMissing(
                participant.playerId(),
                request.phoneNumber()
        );
        return PlayerSessionAccessResponse.from(
                participant,
                player.player()
        );
    }

    @PostMapping("/{token}/push-subscriptions")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void registerPushSubscription(
            @PathVariable UUID token,
            @Valid @RequestBody RegisterPlayerPushSubscriptionRequest request,
            BindingResult validation
    ) {
        if (validation.hasErrors()) {
            // Spring's default validation exception includes rejected field values in its message.
            Map<String, String> fieldErrors = new LinkedHashMap<>();
            validation.getFieldErrors().forEach(fieldError ->
                    fieldErrors.putIfAbsent(fieldError.getField(), fieldError.getDefaultMessage()));
            throw new InvalidPlayerPushSubscriptionRequestException(fieldErrors);
        }
        subscriptions.register(token, request.endpoint(), request.keys().p256dh(), request.keys().auth());
    }
}
