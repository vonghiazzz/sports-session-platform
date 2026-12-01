package com.sportssession.platform.player.domain;

public class PlayerPhoneAlreadySetException extends RuntimeException {
    public PlayerPhoneAlreadySetException() {
        super("Player phone number is already set");
    }
}
