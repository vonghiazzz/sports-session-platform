package com.sportssession.platform.session.api;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record SetPlayerPhoneNumberRequest(
        @NotBlank(message = "phoneNumber must not be blank")
        @Size(max = 32, message = "phoneNumber must not exceed 32 characters")
        String phoneNumber
) {
}
