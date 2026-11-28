package com.sportssession.platform.session.api;

import com.sportssession.platform.session.application.PlayerPushSubscriptionService;
import com.sportssession.platform.session.application.SessionService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.validation.BindingResult;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/player-session-access")
public class PlayerSessionAccessController {

    private final SessionService sessionService;
    private final PlayerPushSubscriptionService subscriptions;

    public PlayerSessionAccessController(
            SessionService sessionService,
            PlayerPushSubscriptionService subscriptions
    ) {
        this.sessionService = sessionService;
        this.subscriptions = subscriptions;
    }

    @GetMapping("/{token}")
    public PlayerSessionAccessResponse resolve(@PathVariable UUID token) {
        return PlayerSessionAccessResponse.from(
                sessionService.resolvePlayerSessionAccess(token)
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
