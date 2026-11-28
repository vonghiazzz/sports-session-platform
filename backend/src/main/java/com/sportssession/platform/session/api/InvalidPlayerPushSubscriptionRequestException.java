package com.sportssession.platform.session.api;

import java.util.Map;

public class InvalidPlayerPushSubscriptionRequestException extends RuntimeException {
    private final Map<String, String> fieldErrors;

    public InvalidPlayerPushSubscriptionRequestException(Map<String, String> fieldErrors) {
        super("Request validation failed");
        this.fieldErrors = Map.copyOf(fieldErrors);
    }

    public Map<String, String> fieldErrors() {
        return fieldErrors;
    }
}
