package com.sportssession.platform.session.realtime;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.ResponseStatus;

@ResponseStatus(HttpStatus.SERVICE_UNAVAILABLE)
public class PlayerSessionRealtimeConnectionLimitException extends RuntimeException {
    public PlayerSessionRealtimeConnectionLimitException() {
        super("Player realtime connection limit reached");
    }
}
