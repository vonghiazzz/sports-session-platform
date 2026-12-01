package com.sportssession.platform.notification.turncall;

import com.sportssession.platform.match.application.MatchCancelled;
import com.sportssession.platform.match.application.MatchParticipantReplaced;
import com.sportssession.platform.match.application.MatchStarted;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

@Service
public class TurnCallService {
    private static final int CLAIM_LIMIT = 32;
    private final TurnCallRepository repository;
    private final Clock clock;

    public TurnCallService(TurnCallRepository repository, Clock clock) {
        this.repository = repository;
        this.clock = clock;
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void createAfterCommit(MatchStarted event) {
        event.participantIds().forEach(id -> repository.insertForParticipant(event, id));
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void cancelAfterCommit(MatchCancelled event) {
        repository.cancelByMatchId(event.matchId(), event.occurredAt());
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
    }

    @Transactional
    public List<TurnCall> claimDue() {
        Instant now = clock.instant();
        repository.expire(now);
        List<TurnCall> due = repository.lockDue(now, CLAIM_LIMIT);
        due.forEach(call -> repository.markClaimed(call.id(), now, call.reminderCount()));
        return due;
    }

    @Transactional
    public TurnCall acknowledge(UUID token, UUID callId) {
        Instant now = clock.instant();
        if (repository.acknowledge(token, callId, now) == 0) {
            throw new TurnCallNotFoundException();
        }
        return repository.findForToken(token, callId);
    }

    @Transactional
    public TurnCall markArrived(UUID sessionId, UUID callId) {
        Instant now = clock.instant();
        if (repository.arrive(sessionId, callId, now) == 0) {
            throw new TurnCallNotFoundException();
        }
        return repository.findForSession(sessionId, callId);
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
}
