package com.sportssession.platform.player.api;

import com.sportssession.platform.player.application.PlayerResult;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public record PlayerResponse(
        UUID id,
        String playerCode,
        String displayName,
        String phoneLast4,
        List<PlayerSportProfileResponse> sportProfiles,
        Instant createdAt,
        Instant updatedAt
) {
    static PlayerResponse from(PlayerResult result) {
        return new PlayerResponse(
                result.player().id(),
                result.player().formattedPlayerCode(),
                result.player().displayName(),
                result.player().phoneLast4(),
                result.sportProfiles().stream()
                        .map(PlayerSportProfileResponse::from)
                        .toList(),
                result.player().createdAt(),
                result.player().updatedAt());
    }
}
