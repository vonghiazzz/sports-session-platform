package com.sportssession.platform.player.api;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record UpdatePlayerIdentityRequest(
        @NotBlank(message = "displayName must not be blank")
        @Size(max = 120, message = "displayName must not exceed 120 characters")
        String displayName,

        @Size(max = 32, message = "newPhoneNumber must not exceed 32 characters")
        String newPhoneNumber,

        boolean clearPhoneNumber
) {
}
