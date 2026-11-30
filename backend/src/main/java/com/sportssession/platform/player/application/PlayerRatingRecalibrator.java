package com.sportssession.platform.player.application;

import com.sportssession.platform.player.domain.SkillLevel;
import com.sportssession.platform.shared.domain.MatchFormat;
import com.sportssession.platform.shared.domain.SportCode;

import java.time.Instant;
import java.util.UUID;

public interface PlayerRatingRecalibrator {

    void recalibrate(
            UUID playerId,
            SportCode sportCode,
            MatchFormat matchFormat,
            SkillLevel previousSkillLevel,
            SkillLevel newSkillLevel,
            Instant adjustedAt
    );
}
