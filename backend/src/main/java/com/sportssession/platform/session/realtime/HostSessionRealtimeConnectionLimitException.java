package com.sportssession.platform.session.realtime;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.ResponseStatus;

@ResponseStatus(HttpStatus.SERVICE_UNAVAILABLE)
public class HostSessionRealtimeConnectionLimitException extends RuntimeException {
    public HostSessionRealtimeConnectionLimitException() {
        super("Host realtime connection limit reached");
    }
}
