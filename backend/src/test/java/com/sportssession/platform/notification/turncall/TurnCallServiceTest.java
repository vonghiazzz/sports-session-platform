package com.sportssession.platform.notification.turncall;

import com.sportssession.platform.match.application.MatchParticipantReplaced;
import com.sportssession.platform.session.realtime.PlayerSessionRealtimeReason;
import com.sportssession.platform.session.realtime.PlayerSessionSnapshotChanged;
import com.sportssession.platform.shared.observability.SportsPlatformMetrics;
import org.junit.jupiter.api.Test;
import org.springframework.context.ApplicationEventPublisher;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.argThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class TurnCallServiceTest {
    private static final Instant START = Instant.parse("2026-11-30T10:00:00Z");

    @Test
    void claimsExactlyT0T10T20AndStopsAtExpiry() {
        for (int count = 0; count < 3; count++) {
            Instant now = START.plusSeconds(count * 10L);
            TurnCallRepository repository = mock(TurnCallRepository.class);
            TurnCall call = call(count, now);
            when(repository.lockDue(now, 32)).thenReturn(List.of(call));
            TurnCallService service = service(repository, now);

            TurnCall claimed = service.claimDue().getFirst();
            assertThat(claimed.reminderCount()).isEqualTo(count + 1);
            assertThat(claimed.nextReminderAt()).isEqualTo(count == 2
                    ? START.plusSeconds(30).minusMillis(1) : START.plusSeconds((count + 1) * 10L));
            verify(repository).lockExpired(now, 32);
            verify(repository).markClaimed(claimed);
        }

        Instant expiry = START.plusSeconds(30);
        TurnCallRepository repository = mock(TurnCallRepository.class);
        when(repository.lockDue(expiry, 32)).thenReturn(List.of());
        assertThat(service(repository, expiry).claimDue()).isEmpty();
        verify(repository).lockExpired(expiry, 32);
    }

    @Test
    void ackAndArrivalAreIdempotentThroughScopedUpdates() {
        UUID token = UUID.randomUUID();
        UUID sessionId = UUID.randomUUID();
        UUID callId = UUID.randomUUID();
        TurnCallRepository repository = mock(TurnCallRepository.class);
        TurnCall call = call(1, START.plusSeconds(5));
        when(repository.acknowledge(token, callId, START)).thenReturn(1);
        when(repository.findForToken(token, callId)).thenReturn(call);
        when(repository.arrive(sessionId, callId, START)).thenReturn(1);
        when(repository.findForSession(sessionId, callId)).thenReturn(call);
        TurnCallService service = service(repository, START);

        assertThat(service.acknowledge(token, callId)).isSameAs(call);
        assertThat(service.acknowledge(token, callId)).isSameAs(call);
        assertThat(service.markArrived(sessionId, callId)).isSameAs(call);
        assertThat(service.markArrived(sessionId, callId)).isSameAs(call);
    }

    @Test
    void acknowledgePublishesTargetedRealtimeInvalidation() {
        TurnCallRepository repository = mock(TurnCallRepository.class);
        ApplicationEventPublisher publisher = mock(ApplicationEventPublisher.class);
        UUID token = UUID.randomUUID();
        UUID callId = UUID.randomUUID();
        TurnCall call = call(1, START.plusSeconds(5));
        when(repository.acknowledge(token, callId, START)).thenReturn(1);
        when(repository.findForToken(token, callId)).thenReturn(call);
        TurnCallService service = new TurnCallService(
                repository,
                Clock.fixed(START, ZoneOffset.UTC),
                publisher,
                mock(SportsPlatformMetrics.class)
        );

        service.acknowledge(token, callId);

        verify(publisher).publishEvent(argThat((Object event) ->
                event instanceof PlayerSessionSnapshotChanged changed
                        && changed.sessionId().equals(call.sessionId())
                        && changed.participantIds().contains(
                        call.sessionParticipantId()
                )
                        && changed.reason()
                        == PlayerSessionRealtimeReason.TURN_CALL_ACKNOWLEDGED
        ));
    }

    @Test
    void anotherPlayersTokenCannotAcknowledge() {
        TurnCallRepository repository = mock(TurnCallRepository.class);
        UUID token = UUID.randomUUID();
        UUID callId = UUID.randomUUID();
        when(repository.acknowledge(token, callId, START)).thenReturn(0);

        assertThatThrownBy(() -> service(repository, START).acknowledge(token, callId))
                .isInstanceOf(TurnCallNotFoundException.class);
    }

    @Test
    void replacementCancelsOldCallAndCreatesCallForNewPlayer() {
        TurnCallRepository repository = mock(TurnCallRepository.class);
        UUID matchId = UUID.randomUUID();
        UUID sessionId = UUID.randomUUID();
        UUID courtId = UUID.randomUUID();
        UUID replacedParticipantId = UUID.randomUUID();
        UUID replacementParticipantId = UUID.randomUUID();
        MatchParticipantReplaced event = new MatchParticipantReplaced(
                matchId,
                sessionId,
                courtId,
                replacedParticipantId,
                replacementParticipantId,
                START
        );

        service(repository, START).replaceAfterCommit(event);

        verify(repository).cancelByMatchParticipant(
                matchId,
                replacedParticipantId,
                START
        );
        verify(repository).insertForParticipant(
                matchId,
                sessionId,
                courtId,
                replacementParticipantId,
                START
        );
    }

    @Test
    void acknowledgedRemainsSeenAfterExpiryAndArrivedHasPriority() {
        TurnCall acknowledged = new TurnCall(UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID(),
                UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID(), "Sân 2", "Player", START,
                START.plusSeconds(6), null, START.plusSeconds(30), null, 2, START.plusSeconds(5), null,
                START.plusSeconds(6));
        assertThat(acknowledged.status(START.plusSeconds(29))).isEqualTo(TurnCallStatus.ACKNOWLEDGED);
        assertThat(acknowledged.status(START.plusSeconds(30))).isEqualTo(TurnCallStatus.ACKNOWLEDGED);
        assertThat(acknowledged.status(START.plusSeconds(45))).isEqualTo(TurnCallStatus.ACKNOWLEDGED);
        TurnCall arrived = new TurnCall(acknowledged.id(), acknowledged.matchId(), acknowledged.sessionId(),
                acknowledged.sessionParticipantId(), acknowledged.playerId(), acknowledged.courtId(),
                acknowledged.courtName(), acknowledged.playerDisplayName(), acknowledged.createdAt(),
                acknowledged.acknowledgedAt(), START.plusSeconds(31), acknowledged.expiresAt(), null, 2,
                acknowledged.lastReminderAt(), null, START.plusSeconds(31));
        assertThat(arrived.status(START.plusSeconds(31))).isEqualTo(TurnCallStatus.ARRIVED);
    }

    @Test
    void skipsMissedSlotsRatherThanBurstingAndExpiresWithoutFourthClaim() {
        TurnCall late = call(0, START).claimAt(START.plusSeconds(21));
        assertThat(late.reminderCount()).isEqualTo(3);
        assertThat(late.nextReminderAt()).isEqualTo(START.plusSeconds(30).minusMillis(1));
        assertThatThrownBy(() -> late.claimAt(START.plusSeconds(29)))
                .isInstanceOf(IllegalArgumentException.class);
        assertThat(late.status(START.plusSeconds(30))).isEqualTo(TurnCallStatus.OVERDUE);

        TurnCallRepository repository = mock(TurnCallRepository.class);
        Instant expiry = START.plusSeconds(30);
        when(repository.lockExpired(expiry, 32)).thenReturn(List.of(late));
        assertThat(service(repository, expiry).claimDue()).isEmpty();
        verify(repository).clearSchedule(late.id(), expiry);
    }

    @Test
    void resendUsesScopedGenerationCasAndDoesNotResetOnFailure() {
        TurnCallRepository repository = mock(TurnCallRepository.class);
        TurnCall previous = call(2, START.plusSeconds(20));
        Instant now = START.plusSeconds(31);
        when(repository.resend(previous.sessionId(), previous.id(), previous.expiresAt(), now))
                .thenReturn(1, 0);
        when(repository.findForSession(previous.sessionId(), previous.id())).thenReturn(previous);
        TurnCallService service = service(repository, now);
        assertThat(service.resend(previous.sessionId(), previous.id(), previous.expiresAt())).isSameAs(previous);
        assertThatThrownBy(() -> service.resend(previous.sessionId(), previous.id(), previous.expiresAt()))
                .isInstanceOf(TurnCallNotFoundException.class);
    }

    private TurnCallService service(TurnCallRepository repository, Instant now) {
        return new TurnCallService(
                repository,
                Clock.fixed(now, ZoneOffset.UTC),
                mock(ApplicationEventPublisher.class),
                mock(SportsPlatformMetrics.class)
        );
    }

    private TurnCall call(int count, Instant due) {
        return new TurnCall(UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID(),
                UUID.randomUUID(), UUID.randomUUID(), "Sân 2", "Player", START, null, null,
                START.plusSeconds(30), due, count, count == 0 ? null : due.minusSeconds(5), null, due);
    }
}
