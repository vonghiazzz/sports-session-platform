package com.sportssession.platform.player.infrastructure;

import com.sportssession.platform.matchmaking.application.MatchmakingSkillLevelReader;
import com.sportssession.platform.player.domain.SkillLevel;
import com.sportssession.platform.player.domain.PlayerSkillConflictException;
import com.sportssession.platform.shared.domain.SportCode;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

@Component
public class MatchmakingSkillLevelReaderAdapter
        implements MatchmakingSkillLevelReader {

    private final PlayerSportProfileRepository profileRepository;

    public MatchmakingSkillLevelReaderAdapter(
            PlayerSportProfileRepository profileRepository
    ) {
        this.profileRepository = profileRepository;
    }

    @Override
    @Transactional(readOnly = true)
    public Map<UUID, SkillLevel> readSkillLevels(
            Collection<UUID> playerIds,
            SportCode sportCode
    ) {
        if (playerIds == null) {
            throw new IllegalArgumentException("playerIds are required");
        }
        if (sportCode == null) {
            throw new IllegalArgumentException("sportCode is required");
        }

        Set<UUID> requestedIds = new LinkedHashSet<>();
        for (UUID playerId : playerIds) {
            if (playerId == null) {
                throw new IllegalArgumentException("playerId is required");
            }
            requestedIds.add(playerId);
        }

        if (requestedIds.isEmpty()) {
            return Map.of();
        }

        Map<UUID, SkillLevel> result = new LinkedHashMap<>();
        profileRepository.findAllByPlayerIdInAndSportCode(
                requestedIds,
                sportCode
        ).forEach(profile -> {
            UUID id = profile.getPlayerId();
            if (!requestedIds.contains(id) || profile.getSportCode() != sportCode
                    || profile.getSkillLevel() == null || result.containsKey(id)) {
                throw new PlayerSkillConflictException("Invalid Player skill batch; review required");
            }
            result.put(id, profile.getSkillLevel());
        });

        Set<UUID> missing = new LinkedHashSet<>(requestedIds);
        missing.removeAll(result.keySet());
        if (!missing.isEmpty()) {
            if (profileRepository.countVerifiedUnassessed(missing, sportCode.name()) != missing.size()) {
                throw new PlayerSkillConflictException(
                        "Player skill/profile or Rating state is inconsistent; review required");
            }
            // Internal batch marker only. No nullable profile or wire enum.
            missing.forEach(id -> result.put(id, null));
        }
        return java.util.Collections.unmodifiableMap(result);
    }
}
