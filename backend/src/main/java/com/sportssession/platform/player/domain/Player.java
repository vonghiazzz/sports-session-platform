package com.sportssession.platform.player.domain;

import java.time.Instant;
import java.util.Objects;
import java.util.UUID;

public record Player(
        UUID id,
        long playerCode,
        String displayName,
        String phoneNumber,
        Instant createdAt,
        Instant updatedAt
) {
    public Player {
        Objects.requireNonNull(id, "id is required");
        Objects.requireNonNull(displayName, "displayName is required");
        if (phoneNumber != null
                && !phoneNumber.equals(PlayerPhoneNumber.normalize(phoneNumber))) {
            throw new IllegalArgumentException("phoneNumber must be normalized");
        }
        Objects.requireNonNull(createdAt, "createdAt is required");
        Objects.requireNonNull(updatedAt, "updatedAt is required");

        if (playerCode < 0) {
            throw new IllegalArgumentException("playerCode must not be negative");
        }
        displayName = displayName.strip();
        if (displayName.isEmpty()) {
            throw new IllegalArgumentException("displayName must not be blank");
        }
        if (displayName.length() > 120) {
            throw new IllegalArgumentException("displayName must not exceed 120 characters");
        }
    }

    public Player(
            UUID id,
            long playerCode,
            String displayName,
            Instant createdAt,
            Instant updatedAt
    ) {
        this(id, playerCode, displayName, null, createdAt, updatedAt);
    }

    public Player(
            UUID id,
            String displayName,
            Instant createdAt,
            Instant updatedAt
    ) {
        this(id, 0, displayName, null, createdAt, updatedAt);
    }

    public static Player create(String displayName, Instant now) {
        return new Player(UUID.randomUUID(), 0, displayName, null, now, now);
    }

    public Player updateIdentity(
            String updatedDisplayName,
            String updatedPhoneNumber,
            Instant now
    ) {
        return new Player(
                id,
                playerCode,
                updatedDisplayName,
                updatedPhoneNumber,
                createdAt,
                now
        );
    }

    public String phoneLast4() {
        return PlayerPhoneNumber.last4(phoneNumber);
    }

    public String formattedPlayerCode() {
        if (playerCode == 0) {
            throw new IllegalStateException("playerCode has not been assigned");
        }
        return "P%06d".formatted(playerCode);
    }
}
