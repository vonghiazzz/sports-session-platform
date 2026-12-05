package com.sportssession.platform.notification.turncall;

import com.sportssession.platform.match.application.MatchCancelled;
import com.sportssession.platform.match.application.MatchParticipantReplaced;
import com.sportssession.platform.match.application.MatchStarted;
import com.sportssession.platform.session.realtime.PlayerSessionRealtimeReason;
import com.sportssession.platform.session.realtime.PlayerSessionSnapshotChanged;
import com.sportssession.platform.shared.observability.SportsPlatformMetrics;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;
import java.util.UUID;

@Service
public class TurnCallService {
    private static final int CLAIM_LIMIT = 32;
    private final TurnCallRepository repository;
    private final Clock clock;
    private final ApplicationEventPublisher events;
    private final SportsPlatformMetrics metrics;

    public TurnCallService(
            TurnCallRepository repository,
            Clock clock,
            ApplicationEventPublisher events,
            SportsPlatformMetrics metrics
    ) {
        this.repository = repository;
        this.clock = clock;
        this.events = events;
        this.metrics = metrics;
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void createAfterCommit(MatchStarted event) {
        event.participantIds().forEach(id ->
                repository.insertForParticipant(event, id)
        );
        metrics.recordTurnCallsCreated(event.participantIds().size());
        events.publishEvent(PlayerSessionSnapshotChanged.participants(
                event.sessionId(),
                Set.copyOf(event.participantIds()),
                PlayerSessionRealtimeReason.TURN_CALL_CREATED,
                event.occurredAt()
        ));
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void cancelAfterCommit(MatchCancelled event) {
        List<TurnCall> calls = repository.findForMatch(event.matchId());
        repository.cancelByMatchId(event.matchId(), event.occurredAt());
        publishForCalls(
                calls,
                PlayerSessionRealtimeReason.TURN_CALL_CANCELLED,
                event.occurredAt()
        );
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void replaceAfterCommit(MatchParticipantReplaced event) {
        repository.cancelByMatchParticipant(
                event.matchId(),
                event.replacedSessionParticipantId(),
                event.occurredAt()
        );
        repository.insertForParticipant(
                event.matchId(),
                event.sessionId(),
                event.courtId(),
                event.replacementSessionParticipantId(),
                event.occurredAt()
        );
        events.publishEvent(PlayerSessionSnapshotChanged.participants(
                event.sessionId(),
                Set.of(
                        event.replacedSessionParticipantId(),
                        event.replacementSessionParticipantId()
                ),
                PlayerSessionRealtimeReason.PLAYER_REPLACED,
                event.occurredAt()
        ));
    }

    @Transactional
    public List<TurnCall> claimDue() {
        Instant now = clock.instant();
        List<TurnCall> expired = repository.lockExpired(now, CLAIM_LIMIT);
        expired.forEach(call -> repository.clearSchedule(call.id(), now));
        List<TurnCall> claimed = repository.lockDue(now, CLAIM_LIMIT).stream()
                .map(call -> call.claimAt(now)).toList();
        claimed.forEach(repository::markClaimed);
        publishBySession(expired, now);
        publishBySession(claimed, now);
        return claimed;
    }

    @Transactional
    public TurnCall acknowledge(UUID token, UUID callId) {
        Instant now = clock.instant();
        if (repository.acknowledge(token, callId, now) == 0) {
            throw new TurnCallNotFoundException();
        }
        TurnCall call = repository.findForToken(token, callId);
        metrics.recordTurnCallAcknowledged(call.createdAt(), now);
        publishForCalls(
                List.of(call),
                PlayerSessionRealtimeReason.TURN_CALL_ACKNOWLEDGED,
                now
        );
        return call;
    }

    @Transactional
    public TurnCall markArrived(UUID sessionId, UUID callId) {
        Instant now = clock.instant();
        if (repository.arrive(sessionId, callId, now) == 0) {
            throw new TurnCallNotFoundException();
        }
        TurnCall call = repository.findForSession(sessionId, callId);
        publishForCalls(
                List.of(call),
                PlayerSessionRealtimeReason.PARTICIPANT_UPDATED,
                now
        );
        return call;
    }

    @Transactional
    public TurnCall resend(UUID sessionId, UUID callId, Instant expectedExpiresAt) {
        Instant now = clock.instant();
        if (expectedExpiresAt == null || repository.resend(sessionId, callId, expectedExpiresAt, now) == 0) {
            throw new TurnCallNotFoundException();
        }
        TurnCall call = repository.findForSession(sessionId, callId);
        publishForCalls(List.of(call), PlayerSessionRealtimeReason.TURN_CALL_UPDATED, now);
        return call;
    }

    @Transactional(readOnly = true)
    public boolean isDeliverable(TurnCall claimed) {
        return repository.isDeliverable(claimed, clock.instant());
    }

    private void publishBySession(List<TurnCall> calls, Instant now) {
        calls.stream().collect(Collectors.groupingBy(TurnCall::sessionId))
                .values().forEach(group -> publishForCalls(group,
                        PlayerSessionRealtimeReason.TURN_CALL_UPDATED, now));
    }

    @Transactional(readOnly = true)
    public List<TurnCall> listForPlayer(UUID token) {
        return repository.findForToken(token);
    }

    @Transactional(readOnly = true)
    public List<TurnCall> listForSession(UUID sessionId) {
        return repository.findForSession(sessionId);
    }

    private void publishForCalls(
            List<TurnCall> calls,
            PlayerSessionRealtimeReason reason,
            Instant occurredAt
    ) {
        if (calls.isEmpty()) {
            return;
        }
        UUID sessionId = calls.getFirst().sessionId();
        Set<UUID> participantIds = calls.stream()
                .filter(call -> call.sessionId().equals(sessionId))
                .map(TurnCall::sessionParticipantId)
                .collect(Collectors.toSet());
        if (!participantIds.isEmpty()) {
            events.publishEvent(PlayerSessionSnapshotChanged.participants(
                    sessionId, participantIds, reason, occurredAt
            ));
        }
    }

}
