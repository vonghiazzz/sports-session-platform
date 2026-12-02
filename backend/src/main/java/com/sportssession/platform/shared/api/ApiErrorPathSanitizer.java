package com.sportssession.platform.shared.api;

import java.util.regex.Pattern;

final class ApiErrorPathSanitizer {

    private static final Pattern PLAYER_ACCESS_TOKEN = Pattern.compile(
            "^(/api/player-session-access/)[^/]+"
    );

    private ApiErrorPathSanitizer() {
    }

    static String sanitize(String requestUri) {
        if (requestUri == null || requestUri.isBlank()) {
            return requestUri;
        }
        return PLAYER_ACCESS_TOKEN.matcher(requestUri)
                .replaceFirst("$1{token}");
    }
}
