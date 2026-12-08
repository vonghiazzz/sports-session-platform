package com.sportssession.platform.player.api;

import com.fasterxml.jackson.core.JsonParser;
import com.fasterxml.jackson.core.JsonToken;
import com.fasterxml.jackson.databind.DeserializationContext;
import com.fasterxml.jackson.databind.JsonDeserializer;
import com.sportssession.platform.player.domain.SkillLevel;

import java.io.IOException;

/** Reject blank, invalid and non-string tokens rather than coercing them to absence. */
public final class StrictSkillLevelDeserializer extends JsonDeserializer<SkillLevel> {
    @Override
    public SkillLevel deserialize(JsonParser parser, DeserializationContext context)
            throws IOException {
        if (!parser.hasToken(JsonToken.VALUE_STRING)) {
            return context.reportInputMismatch(SkillLevel.class, "Skill level must be a known string");
        }
        String value = parser.getText();
        try {
            return SkillLevel.valueOf(value);
        } catch (IllegalArgumentException exception) {
            throw context.weirdStringException(value, SkillLevel.class, "Unknown skill level");
        }
    }
}
