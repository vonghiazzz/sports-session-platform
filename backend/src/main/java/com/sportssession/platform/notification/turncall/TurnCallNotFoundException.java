package com.sportssession.platform.notification.turncall;

public class TurnCallNotFoundException extends RuntimeException {
    public TurnCallNotFoundException() {
        super("Turn call not found");
    }
}
