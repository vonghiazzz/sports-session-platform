package com.sportssession.platform.notification.turncall;

import com.sportssession.platform.match.application.MatchCancelled;
import com.sportssession.platform.match.domain.MatchResourceConflictException;
import com.sportssession.platform.match.application.MatchParticipantReplaced;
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

    @Transactional
    public void createForCall(
            UUID matchId,
            UUID sessionId,
            UUID courtId,
            List<UUID> participantIds,
            Instant occurredAt
    ) {
        int created = 0;
        for (UUID participantId : participantIds) {
            created += repository.insertForParticipant(
                    matchId, sessionId, courtId, participantId, occurredAt
            );
        }
        repository.reserve(matchId, occurredAt);
        if (created > 0) {
            metrics.recordTurnCallsCreated(created);
            events.publishEvent(PlayerSessionSnapshotChanged.participants(
                    sessionId,
                    Set.copyOf(participantIds),
                    PlayerSessionRealtimeReason.TURN_CALL_CREATED,
                    occurredAt
            ));
        }
    }

    @Transactional(readOnly = true)
    public boolean hasCalls(UUID matchId) {
        return !repository.findActiveForMatch(matchId).isEmpty();
    }

    @Transactional(readOnly = true)
    public boolean isFullyAcknowledged(UUID matchId, Set<UUID> currentParticipants) {
        List<TurnCall> calls = repository.findActiveForMatch(matchId);
        return calls.size() == 4
                && currentParticipants.size() == 4
                && calls.stream().map(TurnCall::sessionParticipantId).collect(Collectors.toSet()).equals(currentParticipants)
                && calls.stream().allMatch(call ->
                        call.cancelledAt() == null
                                && (call.acknowledgedAt() != null || call.arrivedAt() != null)
                );
    }

    @Transactional
    public void lockPhysicalPlayers(List<UUID> participantIds) {
        repository.lockPhysicalPlayers(participantIds);
    }

    @Transactional(readOnly = true)
    public boolean isCourtReservedByAnotherMatch(UUID courtId, UUID currentMatchId) {
        return repository.existsActiveCallForCourt(courtId, currentMatchId);
    }

    @Transactional(readOnly = true)
    public boolean hasCallingMatchForSession(UUID sessionId) {
        return repository.existsActiveCallForSession(sessionId);
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void cancelBySessionIdAfterCommit(UUID sessionId, Instant occurredAt) {
        List<TurnCall> calls = repository.findForSession(sessionId);
        repository.cancelBySessionId(sessionId, occurredAt);
        publishForCalls(calls, PlayerSessionRealtimeReason.TURN_CALL_CANCELLED, occurredAt);
    }

    @Transactional(readOnly = true)
    public boolean isParticipantReservedByAnotherMatch(UUID participantId, UUID currentMatchId) {
        return repository.existsActiveCallForParticipant(participantId, currentMatchId);
    }

    @Transactional
    public void replaceParticipant(
            UUID matchId,
            UUID sessionId,
            UUID courtId,
            UUID replacedParticipantId,
            UUID replacementParticipantId,
            Instant occurredAt
    ) {
        repository.replaceReservation(matchId, replacedParticipantId, replacementParticipantId, occurredAt);
        repository.cancelByMatchParticipant(matchId, replacedParticipantId, occurredAt);
        int created = repository.insertForParticipant(
                matchId, sessionId, courtId, replacementParticipantId, occurredAt
        );
        if (created != 1) {
            throw new MatchResourceConflictException("Cannot reuse a historical TurnCall until a new call identity is supported");
        }
        if (created > 0) {
            events.publishEvent(PlayerSessionSnapshotChanged.participants(
                    sessionId,
                    Set.of(replacedParticipantId, replacementParticipantId),
                    PlayerSessionRealtimeReason.PLAYER_REPLACED,
                    occurredAt
            ));
        }
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void cancelAfterCommit(MatchCancelled event) {
        cancelCalls(event.matchId(), event.occurredAt());
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void cancelAfterCommit(UUID matchId, Instant occurredAt) {
        cancelCalls(matchId, occurredAt);
    }

    private void cancelCalls(UUID matchId, Instant occurredAt) {
        List<TurnCall> calls = repository.findForMatch(matchId);
        repository.cancelByMatchId(matchId, occurredAt);
        publishForCalls(
                calls,
                PlayerSessionRealtimeReason.TURN_CALL_CANCELLED,
                occurredAt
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
        requireLegacyWorkerPath();
        Instant now = clock.instant();
        List<TurnCall> due = repository.lockDue(now, CLAIM_LIMIT);
        due.forEach(call -> repository.markClaimed(call.id(), now, call.reminderCount()));
        return due;
    }

    @Transactional
    public TurnCall acknowledge(UUID token, UUID callId) {
        repository.lockAcknowledgementScope(token, callId);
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
        events.publishEvent(new TurnCallAcknowledged(call.matchId(), now));
        return call;
    }

    @Transactional
    public TurnCall markArrived(UUID token, UUID callId) {
        repository.lockAcknowledgementScope(token, callId);
        Instant now = clock.instant();
        if (repository.arrive(token, callId, now) == 0) {
            throw new TurnCallNotFoundException();
        }
        TurnCall call = repository.findForToken(token, callId);
        metrics.recordTurnCallAcknowledged(call.createdAt(), now);
        publishForCalls(
                List.of(call),
                PlayerSessionRealtimeReason.TURN_CALL_ACKNOWLEDGED,
                now
        );
        events.publishEvent(new TurnCallAcknowledged(call.matchId(), now));
        return call;
    }

    public boolean usesDurableSchema() { return repository.usesDurableSchema(); }

    @Transactional(propagation = Propagation.MANDATORY)
    public void releaseStarted(UUID matchId, Instant now) {
        repository.release(matchId, "STARTED", now);
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public void cancelInTransaction(UUID matchId, Instant now, String reason) {
        repository.release(matchId, reason, now);
        cancelCalls(matchId, now);
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public void cancelSessionInTransaction(UUID sessionId, Instant now) {
        List<TurnCall> calls = repository.findForSession(sessionId);
        repository.cancelBySessionId(sessionId, now);
        publishForCalls(calls, PlayerSessionRealtimeReason.TURN_CALL_CANCELLED, now);
    }

    @Transactional
    public void recoverAttempts() { requireLegacyWorkerPath(); repository.recoverAttempts(clock.instant()); }

    @Transactional(readOnly = true)
    public boolean isAttemptDeliverable(TurnCall call) {
        requireLegacyWorkerPath();
        return repository.isAttemptDeliverable(call.id(), call.reminderCount()+1, clock.instant());
    }

    @Transactional
    public void finishAttempt(TurnCall call, String outcome) {
        requireLegacyWorkerPath();
        repository.finishAttempt(call.id(), call.reminderCount()+1, outcome, clock.instant());
    }

    private void requireLegacyWorkerPath() {
        if (repository.usesDurableSchema()) throw new IllegalStateException("Durable notification work requires the dedicated worker datasource");
    }

    @Transactional(readOnly = true)
    public boolean isDeliverable(UUID callId) {
        return repository.isDeliverable(callId, clock.instant());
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
