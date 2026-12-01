package com.sportssession.platform.player.domain;

public class InvalidPlayerPhoneNumberException extends RuntimeException {
    public InvalidPlayerPhoneNumberException(String message) {
        super(message);
    }
}
