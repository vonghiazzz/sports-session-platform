package com.sportssession.platform.shared.observability;

import com.sportssession.platform.session.realtime.HostSessionRealtimeBroker;
import com.sportssession.platform.session.realtime.PlayerSessionRealtimeBroker;
import io.micrometer.core.instrument.simple.SimpleMeterRegistry;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;

import java.time.Instant;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;
import static org.mockito.Mockito.verify;
import org.mockito.ArgumentCaptor;

class SportsPlatformMetricsTest {
    private static final Instant NOW = Instant.parse("2026-12-02T03:00:00Z");

    @Test
    void countsOnlyActionableOverdueTurnCalls() {
        SimpleMeterRegistry registry = new SimpleMeterRegistry();
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        PlayerSessionRealtimeBroker playerSse = mock(PlayerSessionRealtimeBroker.class);
        HostSessionRealtimeBroker hostSse = mock(HostSessionRealtimeBroker.class);
        when(jdbc.queryForObject(anyString(), eq(Long.class))).thenReturn(0L);
        new SportsPlatformMetrics(registry, jdbc, playerSse, hostSse);

        assertThat(registry.get("sports.turn_call.overdue").gauge().value()).isZero();

        ArgumentCaptor<String> sql = ArgumentCaptor.forClass(String.class);
        verify(jdbc, org.mockito.Mockito.atLeastOnce()).queryForObject(sql.capture(), eq(Long.class));
        String overdueSql = sql.getAllValues().stream()
                .filter(value -> value.contains("sports_private.turn_calls"))
                .findFirst()
                .orElseThrow();
        assertThat(overdueSql)
                .contains("JOIN matches m ON m.id = tc.match_id")
                .contains("JOIN sessions s ON s.id = tc.session_id")
                .contains("m.status = 'CREATED'")
                .doesNotContain("m.status = 'PLAYING'")
                .contains("s.status = 'IN_PROGRESS'");
    }

    @Test
    void registersDomainGaugesCountersAndAckTimer() {
        SimpleMeterRegistry registry = new SimpleMeterRegistry();
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        PlayerSessionRealtimeBroker playerSse = mock(PlayerSessionRealtimeBroker.class);
        HostSessionRealtimeBroker hostSse = mock(HostSessionRealtimeBroker.class);

        when(jdbc.queryForObject(anyString(), eq(Long.class))).thenReturn(3L);
        when(jdbc.queryForObject(anyString(), eq(Number.class))).thenReturn(2.5);
        when(playerSse.connectionCount()).thenReturn(4);
        when(hostSse.connectionCount()).thenReturn(2);
        when(playerSse.acceptedConnectionCount()).thenReturn(12L);
        when(hostSse.acceptedConnectionCount()).thenReturn(8L);
        when(playerSse.rejectedConnectionCount()).thenReturn(1L);
        when(hostSse.rejectedConnectionCount()).thenReturn(2L);

        SportsPlatformMetrics metrics = new SportsPlatformMetrics(
                registry, jdbc, playerSse, hostSse
        );

        metrics.recordPushSuccess();
        metrics.recordPushSuccess();
        metrics.recordPushFailure();
        metrics.recordTurnCallsCreated(4);
        metrics.recordTurnCallAcknowledged(NOW.minusSeconds(12), NOW);

        assertThat(registry.get("sports.push.delivery.success").counter().count()).isEqualTo(2.0);
        assertThat(registry.get("sports.push.delivery.failure").counter().count()).isEqualTo(1.0);
        assertThat(registry.get("sports.turn_call.created").counter().count()).isEqualTo(4.0);
        assertThat(registry.get("sports.turn_call.acknowledged").counter().count()).isEqualTo(1.0);
        assertThat(registry.get("sports.turn_call.ack_seconds").timer().count()).isEqualTo(1L);
        assertThat(registry.get("sports.turn_call.ack_seconds").timer()
                .totalTime(TimeUnit.SECONDS)).isEqualTo(12.0);
        assertThat(registry.get("sports.sessions.active").gauge().value()).isEqualTo(3.0);
        assertThat(registry.get("sports.turn_call.overdue").gauge().value()).isEqualTo(3.0);
        assertThat(registry.get("sports.pilot.sessions.total").gauge().value()).isEqualTo(3.0);
        assertThat(registry.get("sports.pilot.sessions.completed").gauge().value()).isEqualTo(3.0);
        assertThat(registry.get("sports.pilot.participant_entries.total").gauge().value()).isEqualTo(3.0);
        assertThat(registry.get("sports.pilot.matches.completed").gauge().value()).isEqualTo(3.0);
        assertThat(registry.get("sports.pilot.players_per_session.avg").gauge().value()).isEqualTo(2.5);
        assertThat(registry.get("sports.pilot.session_duration_seconds.avg").gauge().value()).isEqualTo(2.5);
        assertThat(registry.get("sports.pilot.turn_calls.total").gauge().value()).isEqualTo(3.0);
        assertThat(registry.get("sports.pilot.turn_calls.acknowledged").gauge().value()).isEqualTo(3.0);
        assertThat(registry.get("sports.pilot.finance_ledgers.closed").gauge().value()).isEqualTo(3.0);
        assertThat(registry.get("sports.pilot.finance_outstanding_amount").gauge().value()).isEqualTo(2.5);
        assertThat(registry.get("sports.sse.connected").tag("scope", "player").gauge().value()).isEqualTo(4.0);
        assertThat(registry.get("sports.sse.connected").tag("scope", "host").gauge().value()).isEqualTo(2.0);
        assertThat(registry.get("sports.sse.connections").tag("scope", "player").functionCounter().count()).isEqualTo(12.0);
        assertThat(registry.get("sports.sse.connections").tag("scope", "host").functionCounter().count()).isEqualTo(8.0);
        assertThat(registry.get("sports.sse.rejected").tag("scope", "player").functionCounter().count()).isEqualTo(1.0);
        assertThat(registry.get("sports.sse.rejected").tag("scope", "host").functionCounter().count()).isEqualTo(2.0);
    }
}
