package com.sportssession.platform.player.application;

import java.util.UUID;

public record UpdatePlayerIdentityCommand(
        UUID playerId,
        String displayName,
        String newPhoneNumber,
        boolean clearPhoneNumber
) {
}
