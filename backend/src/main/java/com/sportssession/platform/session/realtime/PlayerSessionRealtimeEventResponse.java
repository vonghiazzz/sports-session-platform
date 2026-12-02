package com.sportssession.platform.session.realtime;

import java.time.Instant;

public record PlayerSessionRealtimeEventResponse(
        PlayerSessionRealtimeReason reason,
        Instant occurredAt
) {
}
