package com.sportssession.platform.session.api;

import com.fasterxml.jackson.annotation.JsonAnySetter;
import com.fasterxml.jackson.annotation.JsonIgnore;
import com.fasterxml.jackson.databind.JsonNode;
import jakarta.validation.Valid;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.net.URI;

public record RegisterPlayerPushSubscriptionRequest(
        @NotBlank @Size(max = 2048) String endpoint,
        @NotNull @Valid Keys keys
) {
    public record Keys(
            @NotBlank @Size(max = 256) @Pattern(regexp = "[A-Za-z0-9_-]+={0,2}") String p256dh,
            @NotBlank @Size(max = 256) @Pattern(regexp = "[A-Za-z0-9_-]+={0,2}") String auth
    ) {
        @Override
        public String toString() {
            return "Keys[redacted]";
        }
    }

    @Override
    public String toString() {
        return "RegisterPlayerPushSubscriptionRequest[redacted]";
    }

    @JsonIgnore
    @AssertTrue(message = "Endpoint must be an absolute HTTPS URL without credentials or a fragment")
    public boolean isEndpointValid() {
        if (endpoint == null || endpoint.isBlank()) {
            return true; // @NotBlank supplies the required-field error.
        }
        try {
            URI uri = URI.create(endpoint);
            return "https".equalsIgnoreCase(uri.getScheme())
                    && uri.getHost() != null
                    && uri.getRawUserInfo() == null
                    && uri.getRawFragment() == null
                    && uri.toASCIIString().equals(endpoint);
        } catch (IllegalArgumentException exception) {
            return false;
        }
    }

    @JsonAnySetter
    void rejectUnknownField(String name, JsonNode value) {
        throw new IllegalArgumentException("Unexpected subscription field");
    }
}
