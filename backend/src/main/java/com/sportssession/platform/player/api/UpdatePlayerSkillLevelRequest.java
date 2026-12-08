package com.sportssession.platform.player.api;

import com.fasterxml.jackson.databind.annotation.JsonDeserialize;
import com.sportssession.platform.player.domain.SkillLevel;
import jakarta.validation.constraints.NotNull;

public record UpdatePlayerSkillLevelRequest(
        @NotNull(message = "skillLevel is required")
        @JsonDeserialize(using = StrictSkillLevelDeserializer.class)
        SkillLevel skillLevel,
        boolean recalibrateRating
) {
}
