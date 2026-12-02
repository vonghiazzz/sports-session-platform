package com.sportssession.platform.shared.observability;

import jakarta.validation.constraints.NotNull;

public record FrontendRuntimeErrorRequest(
        @NotNull FrontendRuntimeErrorKind kind,
        @NotNull FrontendRouteGroup routeGroup
) {
}
