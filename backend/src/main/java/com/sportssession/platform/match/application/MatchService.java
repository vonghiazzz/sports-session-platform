package com.sportssession.platform.match.application;

import com.sportssession.platform.match.domain.InvalidManualMatchRequestException;
import com.sportssession.platform.match.domain.Match;
import com.sportssession.platform.match.domain.MatchParticipant;
import com.sportssession.platform.match.domain.MatchNotFoundException;
import com.sportssession.platform.match.domain.MatchResourceConflictException;
import com.sportssession.platform.match.domain.MatchResult;
import com.sportssession.platform.match.domain.MatchSource;
import com.sportssession.platform.match.domain.MatchStatus;
import com.sportssession.platform.match.domain.TeamSide;
import com.sportssession.platform.match.infrastructure.MatchEntity;
import com.sportssession.platform.match.infrastructure.MatchParticipantEntity;
import com.sportssession.platform.match.infrastructure.MatchParticipantRepository;
import com.sportssession.platform.match.infrastructure.MatchRepository;
import com.sportssession.platform.notification.turncall.TurnCallAcknowledged;
import com.sportssession.platform.notification.turncall.TurnCallService;
import com.sportssession.platform.session.application.SessionRuntimeLookup;
import com.sportssession.platform.session.domain.ParticipantStatus;
import com.sportssession.platform.session.domain.Session;
import com.sportssession.platform.session.domain.SessionCourt;
import com.sportssession.platform.session.domain.SessionCourtStatus;
import com.sportssession.platform.session.domain.SessionParticipant;
import com.sportssession.platform.session.domain.SessionStatus;
import com.sportssession.platform.session.realtime.PlayerSessionRealtimeReason;
import com.sportssession.platform.session.realtime.PlayerSessionSnapshotChanged;
import com.sportssession.platform.venue.infrastructure.CourtEntity;
import com.sportssession.platform.venue.infrastructure.CourtRepository;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.context.event.EventListener;

import java.time.Clock;
import java.time.Instant;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;

@Service
public class MatchService {

    private static final Set<TeamSlot> REQUIRED_TEAM_SLOTS = Set.of(
            new TeamSlot(TeamSide.A, 1),
            new TeamSlot(TeamSide.A, 2),
            new TeamSlot(TeamSide.B, 1),
            new TeamSlot(TeamSide.B, 2)
    );

    private final MatchRepository matchRepository;
    private final MatchParticipantRepository matchParticipantRepository;
    private final SessionRuntimeLookup sessionRuntimeLookup;
    private final CourtRepository courtRepository;
    private final TurnCallService turnCallService;
    private final Clock clock;
    private final ApplicationEventPublisher events;

    public MatchService(
            MatchRepository matchRepository,
            MatchParticipantRepository matchParticipantRepository,
            SessionRuntimeLookup sessionRuntimeLookup,
            CourtRepository courtRepository,
            TurnCallService turnCallService,
            Clock clock,
            ApplicationEventPublisher events
    ) {
        this.matchRepository = matchRepository;
        this.matchParticipantRepository = matchParticipantRepository;
        this.sessionRuntimeLookup = sessionRuntimeLookup;
        this.courtRepository = courtRepository;
        this.turnCallService = turnCallService;
        this.clock = clock;
        this.events = events;
    }

    @Transactional(readOnly = true)
    public List<MatchDetails> getSessionMatches(UUID sessionId) {
        sessionRuntimeLookup.requireSession(sessionId);

        return matchRepository
                .findAllBySessionIdOrderByCreatedAtAscIdAsc(sessionId)
                .stream()
                .map(matchEntity -> new MatchDetails(
                        matchEntity.toDomain(),
                        loadComposition(matchEntity.getId())
                ))
                .toList();
    }

    @Transactional(readOnly = true)
    public MatchDetails getPlayingMatchForParticipant(
            UUID sessionId,
            UUID sessionParticipantId
    ) {
        sessionRuntimeLookup.requireSessionParticipant(
                sessionId,
                sessionParticipantId
        );
        return matchRepository.findForSessionParticipantByStatus(
                        sessionId,
                        sessionParticipantId,
                        MatchStatus.PLAYING
                )
                .stream()
                .findFirst()
                .map(matchEntity -> new MatchDetails(
                        matchEntity.toDomain(),
                        loadComposition(matchEntity.getId())
                ))
                .orElse(null);
    }

    @Transactional
    public CreatedManualMatch createManualMatch(CreateManualMatchCommand command) {
        List<ValidatedAssignment> assignments = validateStructure(
                command.participants().stream()
                        .map(this::validatedAssignment)
                        .toList(),
                "A Manual Match requires exactly 4 participant assignments"
        );

        Session session = sessionRuntimeLookup.requireSession(command.sessionId());
        if (session.status() != SessionStatus.IN_PROGRESS) {
            throw new MatchResourceConflictException(
                    "Manual Match can be created only while Session is IN_PROGRESS"
            );
        }

        SessionCourt sessionCourt = sessionRuntimeLookup.requireSessionCourt(
                command.sessionId(),
                command.sessionCourtId()
        );
        if (!sessionCourt.sessionId().equals(command.sessionId())) {
            throw new MatchResourceConflictException(
                    "Session Court belongs to a different Session"
            );
        }
        if (sessionCourt.status() != SessionCourtStatus.AVAILABLE) {
            throw new MatchResourceConflictException(
                    "Session Court must be AVAILABLE to create a Manual Match"
            );
        }

        for (ValidatedAssignment assignment : assignments) {
            SessionParticipant participant =
                    sessionRuntimeLookup.requireSessionParticipant(
                            command.sessionId(),
                            assignment.sessionParticipantId()
                    );

            if (!participant.sessionId().equals(command.sessionId())) {
                throw new MatchResourceConflictException(
                        "Session Participant belongs to a different Session: "
                                + participant.id()
                );
            }
            if (participant.status() != ParticipantStatus.WAITING) {
                throw new MatchResourceConflictException(
                        "Session Participant must be WAITING: " + participant.id()
                );
            }
        }

        Instant now = clock.instant();
        Match match = Match.create(
                command.sessionId(),
                command.sessionCourtId(),
                MatchSource.MANUAL,
                now
        );

        MatchEntity persistedMatch = matchRepository.saveAndFlush(
                MatchEntity.from(match)
        );

        List<MatchParticipantEntity> participantEntities = assignments.stream()
                .map(assignment -> MatchParticipant.assign(
                        match.id(),
                        assignment.sessionParticipantId(),
                        assignment.teamSide(),
                        assignment.teamSlot()
                ))
                .map(MatchParticipantEntity::from)
                .toList();

        List<MatchParticipant> persistedParticipants =
                matchParticipantRepository
                        .saveAllAndFlush(participantEntities)
                        .stream()
                        .map(MatchParticipantEntity::toDomain)
                        .toList();

        return new CreatedManualMatch(
                persistedMatch.toDomain(),
                persistedParticipants
        );
    }

    @Transactional
    public StartedMatch createAndStartRecommendedMatch(
            CreateAndStartRecommendedMatchCommand command
    ) {
        List<ValidatedAssignment> assignments = validateStructure(
                command.participants().stream()
                        .map(this::validatedAssignment)
                        .toList(),
                "A Recommended Match requires exactly 4 participant assignments"
        );

        return createAndStartNewMatch(
                command.sessionId(),
                command.sessionCourtId(),
                MatchSource.RECOMMENDATION,
                assignments,
                "Recommended Match"
        );
    }

    @Transactional
    public StartedMatch createAndStartPlannedMatch(
            CreateAndStartPlannedMatchCommand command
    ) {
        List<ValidatedAssignment> assignments = validateStructure(
                command.participants().stream()
                        .map(this::validatedAssignment)
                        .toList(),
                "A MatchPlan requires exactly 4 participant assignments"
        );

        return createAndStartNewMatch(
                command.sessionId(),
                command.sessionCourtId(),
                command.source(),
                assignments,
                "MatchPlan"
        );
    }

    private StartedMatch createAndStartNewMatch(
            UUID sessionId,
            UUID sessionCourtId,
            MatchSource source,
            List<ValidatedAssignment> assignments,
            String operationName
    ) {
        Session session = sessionRuntimeLookup.requireSessionForUpdate(sessionId);
        if (session.status() != SessionStatus.IN_PROGRESS) {
            throw new MatchResourceConflictException(
                    operationName + " can initiate CALLING only while Session is IN_PROGRESS"
            );
        }

        SessionCourt sessionCourt = sessionRuntimeLookup.requireScopedSessionCourtForUpdate(
                sessionId, sessionCourtId
        );
        if (sessionCourt.status() != SessionCourtStatus.AVAILABLE) {
            throw new MatchResourceConflictException(
                    "Session Court must be AVAILABLE to initiate " + operationName
            );
        }

        CourtEntity court = courtRepository.findByIdForUpdate(sessionCourt.courtId())
                .orElseThrow(() -> new MatchResourceConflictException(
                        "Physical Court is unavailable: " + sessionCourt.courtId()
                ));
        if (!court.isActive()) {
            throw new MatchResourceConflictException(
                    "Physical Court is inactive: " + sessionCourt.courtId()
            );
        }
        if (turnCallService.isCourtReservedByAnotherMatch(sessionCourt.courtId(), null)) {
            throw new MatchResourceConflictException(
                    "Physical Court is already reserved by another Match"
            );
        }

        List<UUID> participantIds = assignments.stream()
                .map(ValidatedAssignment::sessionParticipantId)
                .sorted()
                .toList();
        List<SessionParticipant> participants = sessionRuntimeLookup.requireSessionParticipantsForUpdate(
                sessionId, participantIds
        );
        Set<UUID> selectedParticipantIds = new HashSet<>(participantIds);
        Set<UUID> lockedParticipantIds = new HashSet<>();
        participants.forEach(participant -> lockedParticipantIds.add(participant.id()));
        if (participants.size() != 4 || !lockedParticipantIds.equals(selectedParticipantIds)) {
            throw new MatchResourceConflictException(
                    operationName + " Participants could not be locked exactly"
            );
        }
        turnCallService.lockPhysicalPlayers(participantIds);
        for (SessionParticipant participant : participants) {
            if (!participant.sessionId().equals(sessionId)) {
                throw new MatchResourceConflictException(
                        "Session Participant belongs to a different Session: " + participant.id()
                );
            }
            if (participant.status() != ParticipantStatus.WAITING) {
                throw new MatchResourceConflictException(
                        "Session Participant must be WAITING to initiate " + operationName
                                + ": " + participant.id()
                );
            }
            if (turnCallService.isParticipantReservedByAnotherMatch(participant.id(), null)) {
                throw new MatchResourceConflictException(
                        "Session Participant is already reserved by another Match: " + participant.id()
                );
            }
        }

        Instant callTime = clock.instant();
        Match callingMatch = Match.create(sessionId, sessionCourtId, source, callTime);
        MatchEntity persistedMatch = matchRepository.saveAndFlush(MatchEntity.from(callingMatch));
        List<MatchParticipantEntity> participantEntities = assignments.stream()
                .map(assignment -> MatchParticipant.assign(
                        callingMatch.id(),
                        assignment.sessionParticipantId(),
                        assignment.teamSide(),
                        assignment.teamSlot()
                ))
                .map(MatchParticipantEntity::from)
                .toList();
        List<MatchParticipant> persistedParticipants = matchParticipantRepository
                .saveAllAndFlush(participantEntities)
                .stream()
                .map(MatchParticipantEntity::toDomain)
                .toList();

        // TurnCalls are persisted in this same transaction as the CREATED Match.
        turnCallService.createForCall(
                callingMatch.id(), sessionId, sessionCourt.courtId(), participantIds, callTime
        );
        return new StartedMatch(persistedMatch.toDomain(), persistedParticipants);
    }

    @Transactional
    public StartedMatch startMatch(UUID matchId) {
        MatchEntity matchEntity = matchRepository.findByIdForUpdate(matchId)
                .orElseThrow(() -> new MatchNotFoundException(matchId));
        Match match = matchEntity.toDomain();
        if (match.status() != MatchStatus.CREATED) {
            throw new MatchResourceConflictException(
                    "Match must be CREATED to initiate CALLING: " + match.id()
            );
        }

        Session session = sessionRuntimeLookup.requireSessionForUpdate(match.sessionId());
        if (session.status() != SessionStatus.IN_PROGRESS) {
            throw new MatchResourceConflictException(
                    "Match can initiate CALLING only while Session is IN_PROGRESS"
            );
        }

        SessionCourt sessionCourt = sessionRuntimeLookup.requireScopedSessionCourtForUpdate(
                match.sessionId(), match.sessionCourtId()
        );
        if (sessionCourt.status() != SessionCourtStatus.AVAILABLE) {
            throw new MatchResourceConflictException(
                    "Session Court must be AVAILABLE to initiate CALLING"
            );
        }

        CourtEntity court = courtRepository.findByIdForUpdate(sessionCourt.courtId())
                .orElseThrow(() -> new MatchResourceConflictException(
                        "Physical Court is unavailable: " + sessionCourt.courtId()
                ));
        if (!court.isActive()) {
            throw new MatchResourceConflictException(
                    "Physical Court is inactive: " + sessionCourt.courtId()
            );
        }
        if (turnCallService.isCourtReservedByAnotherMatch(sessionCourt.courtId(), match.id())) {
            throw new MatchResourceConflictException(
                    "Physical Court is already reserved by another Match"
            );
        }

        List<MatchParticipant> composition = validatePersistedComposition(
                matchParticipantRepository.findAllByMatchIdOrderByTeamSideAscTeamSlotAsc(match.id())
                        .stream().map(MatchParticipantEntity::toDomain).toList()
        );
        List<UUID> participantIds = composition.stream()
                .map(MatchParticipant::sessionParticipantId).sorted().toList();
        List<SessionParticipant> participants = sessionRuntimeLookup.requireSessionParticipantsForUpdate(
                match.sessionId(), participantIds
        );
        if (participants.size() != 4) {
            throw new MatchResourceConflictException(
                    "Match must have exactly four locked participants before CALLING"
            );
        }
        turnCallService.lockPhysicalPlayers(participantIds);
        for (SessionParticipant participant : participants) {
            if (!participant.sessionId().equals(match.sessionId())) {
                throw new MatchResourceConflictException(
                        "Session Participant belongs to a different Session: " + participant.id()
                );
            }
            if (participant.status() != ParticipantStatus.WAITING) {
                throw new MatchResourceConflictException(
                        "Session Participant must be WAITING to initiate CALLING: " + participant.id()
                );
            }
            if (turnCallService.isParticipantReservedByAnotherMatch(participant.id(), match.id())) {
                throw new MatchResourceConflictException(
                        "Session Participant is already reserved by another Match: " + participant.id()
                );
            }
        }

        // Idempotent on duplicate Host Start: unique (match_id, participant_id) prevents duplicate calls.
        turnCallService.createForCall(
                match.id(), match.sessionId(), sessionCourt.courtId(), participantIds, clock.instant()
        );
        return new StartedMatch(matchEntity.toDomain(), composition);
    }

    @EventListener
    @Transactional(propagation = Propagation.MANDATORY)
    public void onTurnCallAcknowledged(TurnCallAcknowledged event) {
        MatchEntity matchEntity = matchRepository.findByIdForUpdate(event.matchId()).orElse(null);
        if (matchEntity == null || matchEntity.getStatus() != MatchStatus.CREATED) {
            return;
        }
        Match match = matchEntity.toDomain();
        List<MatchParticipant> composition = validatePersistedComposition(
                matchParticipantRepository.findAllByMatchIdOrderByTeamSideAscTeamSlotAsc(match.id())
                        .stream().map(MatchParticipantEntity::toDomain).toList()
        );
        List<UUID> participantIds = composition.stream()
                .map(MatchParticipant::sessionParticipantId).sorted().toList();
        if (!turnCallService.isFullyAcknowledged(match.id(), Set.copyOf(participantIds))) return;

        Session session = sessionRuntimeLookup.requireSessionForUpdate(match.sessionId());
        if (session.status() != SessionStatus.IN_PROGRESS) {
            throw new MatchResourceConflictException("Session is no longer active");
        }

        SessionCourt sessionCourt = sessionRuntimeLookup.requireScopedSessionCourtForUpdate(
                match.sessionId(), match.sessionCourtId()
        );
        if (sessionCourt.status() != SessionCourtStatus.AVAILABLE) {
            throw new MatchResourceConflictException("Reserved Court is no longer available");
        }
        CourtEntity court = courtRepository.findByIdForUpdate(sessionCourt.courtId()).orElse(null);
        if (court == null || !court.isActive()) {
            throw new MatchResourceConflictException("Reserved physical Court is no longer active");
        }

        List<SessionParticipant> participants = sessionRuntimeLookup.requireSessionParticipantsForUpdate(
                match.sessionId(), participantIds
        );
        if (participants.size() != 4 || participants.stream()
                .anyMatch(participant -> participant.status() != ParticipantStatus.WAITING
                        || !participant.sessionId().equals(match.sessionId()))) {
            throw new MatchResourceConflictException("Reserved participants are no longer available");
        }

        turnCallService.lockPhysicalPlayers(participantIds);
        if (turnCallService.isCourtReservedByAnotherMatch(sessionCourt.courtId(), match.id())
                || participantIds.stream().anyMatch(id -> turnCallService.isParticipantReservedByAnotherMatch(id, match.id()))) {
            throw new MatchResourceConflictException("Reserved resources conflict with another Match");
        }

        Instant startTime = clock.instant().truncatedTo(java.time.temporal.ChronoUnit.MICROS);
        Match playingMatch = match.start(startTime);
        SessionCourt playingCourt = sessionCourt.startMatch(startTime);
        List<SessionParticipant> playingParticipants = participants.stream()
                .map(participant -> participant.startMatch(startTime))
                .toList();
        matchEntity.applyRuntimeState(playingMatch);
        sessionRuntimeLookup.applyMatchRuntimeState(playingCourt, playingParticipants);
        matchRepository.flush();
        turnCallService.releaseStarted(match.id(), startTime);
        publishStarted(matchEntity.toDomain(), sessionCourt.courtId(), composition);
    }

    private StartedMatch publishStarted(Match match, UUID courtId, List<MatchParticipant> composition) {
        List<UUID> participantIds = composition.stream()
                .map(MatchParticipant::sessionParticipantId)
                .toList();
        events.publishEvent(new MatchStarted(
                match.id(), match.sessionId(), courtId,
                participantIds,
                match.startedAt()
        ));
        events.publishEvent(PlayerSessionSnapshotChanged.participants(
                match.sessionId(),
                Set.copyOf(participantIds),
                PlayerSessionRealtimeReason.MATCH_STARTED,
                match.startedAt()
        ));
        return new StartedMatch(match, composition);
    }

    @Transactional
    public MatchDetails replacePlayingParticipant(
            UUID matchId,
            UUID replacedSessionParticipantId,
            UUID replacementSessionParticipantId
    ) {
        if (replacedSessionParticipantId.equals(replacementSessionParticipantId)) {
            throw new InvalidManualMatchRequestException(
                    "Replacement participant must be different"
            );
        }

        MatchEntity matchEntity = matchRepository.findByIdForUpdate(matchId)
                .orElseThrow(() -> new MatchNotFoundException(matchId));
        Match match = matchEntity.toDomain();
        if (sessionRuntimeLookup.requireSessionForUpdate(match.sessionId()).status() != SessionStatus.IN_PROGRESS) {
            throw new MatchResourceConflictException("Session is no longer active");
        }
        boolean playing = match.status() == MatchStatus.PLAYING;
        boolean calling = match.status() == MatchStatus.CREATED && turnCallService.hasCalls(match.id());
        if (!playing && !calling) {
            throw new MatchResourceConflictException(
                    "Match must be CALLING or PLAYING to replace a Participant: " + match.id()
            );
        }

        SessionCourt sessionCourt = sessionRuntimeLookup.requireScopedSessionCourtForUpdate(
                match.sessionId(), match.sessionCourtId()
        );
        courtRepository.findByIdForUpdate(sessionCourt.courtId())
                .orElseThrow(() -> new MatchResourceConflictException("Physical Court is unavailable"));
        SessionCourtStatus requiredCourtStatus = playing
                ? SessionCourtStatus.PLAYING
                : SessionCourtStatus.AVAILABLE;
        if (sessionCourt.status() != requiredCourtStatus) {
            throw new MatchResourceConflictException(
                    "Session Court must be " + requiredCourtStatus + " to replace a Participant"
            );
        }

        List<MatchParticipantEntity> participantEntities =
                matchParticipantRepository
                        .findAllByMatchIdOrderByTeamSideAscTeamSlotAsc(match.id());
        List<MatchParticipant> composition = validatePersistedComposition(
                participantEntities.stream()
                        .map(MatchParticipantEntity::toDomain)
                        .toList(),
                "Persisted Match composition is not valid for Participant replacement"
        );

        MatchParticipantEntity replacedAssignment = participantEntities.stream()
                .filter(entity -> entity.getSessionParticipantId()
                        .equals(replacedSessionParticipantId))
                .findFirst()
                .orElseThrow(() -> new MatchResourceConflictException(
                        "Participant is not assigned to the PLAYING Match: "
                                + replacedSessionParticipantId
                ));

        if (composition.stream().anyMatch(participant ->
                participant.sessionParticipantId()
                        .equals(replacementSessionParticipantId))) {
            throw new MatchResourceConflictException(
                    "Replacement Participant is already assigned to the Match: "
                            + replacementSessionParticipantId
            );
        }

        List<UUID> lockedParticipantIds = composition.stream()
                .map(MatchParticipant::sessionParticipantId)
                .collect(java.util.stream.Collectors.toCollection(
                        java.util.ArrayList::new
                ));
        lockedParticipantIds.add(replacementSessionParticipantId);
        List<SessionParticipant> lockedParticipants = sessionRuntimeLookup
                .requireSessionParticipantsForUpdate(
                        match.sessionId(),
                        lockedParticipantIds
                );

        SessionParticipant replaced = lockedParticipants.stream()
                .filter(participant -> participant.id()
                        .equals(replacedSessionParticipantId))
                .findFirst()
                .orElseThrow(() -> new MatchResourceConflictException(
                        "Participant to replace could not be locked"
                ));
        SessionParticipant replacement = lockedParticipants.stream()
                .filter(participant -> participant.id()
                        .equals(replacementSessionParticipantId))
                .findFirst()
                .orElseThrow(() -> new MatchResourceConflictException(
                        "Replacement Participant could not be locked"
                ));

        for (SessionParticipant participant : lockedParticipants) {
            if (!participant.sessionId().equals(match.sessionId())) {
                throw new MatchResourceConflictException(
                        "Session Participant belongs to a different Session: "
                                + participant.id()
                );
            }
            boolean isReplacement = participant.id()
                    .equals(replacementSessionParticipantId);
            ParticipantStatus expected = isReplacement || !playing
                    ? ParticipantStatus.WAITING
                    : ParticipantStatus.PLAYING;
            if (participant.status() != expected) {
                throw new MatchResourceConflictException(
                        "Session Participant must be " + expected
                                + " for Participant replacement: "
                                + participant.id()
                );
            }
        }

        turnCallService.lockPhysicalPlayers(lockedParticipantIds);
        if (turnCallService.isParticipantReservedByAnotherMatch(
                replacementSessionParticipantId, match.id()
        )) {
            throw new MatchResourceConflictException(
                    "Replacement Participant is already reserved by another Match"
            );
        }

        Instant replacementTime = clock.instant();
        replacedAssignment.replaceSessionParticipant(replacementSessionParticipantId);
        if (playing) {
            SessionParticipant released = replaced.releaseFromMatch(replacementTime);
            SessionParticipant promoted = replacement.startMatch(replacementTime);
            sessionRuntimeLookup.applyMatchRuntimeState(sessionCourt, List.of(released, promoted));
        }
        matchParticipantRepository.flush();
        if (calling || turnCallService.hasCalls(match.id())) {
            turnCallService.replaceParticipant(
                    match.id(), match.sessionId(), sessionCourt.courtId(),
                    replacedSessionParticipantId, replacementSessionParticipantId, replacementTime
            );
        }
        matchParticipantRepository.flush();

        List<MatchParticipant> updatedComposition =
                validatePersistedComposition(
                        loadComposition(match.id()),
                        "Persisted Match composition is invalid after Participant replacement"
                );

        events.publishEvent(new MatchParticipantReplaced(
                match.id(),
                match.sessionId(),
                sessionCourt.courtId(),
                replacedSessionParticipantId,
                replacementSessionParticipantId,
                replacementTime
        ));
        events.publishEvent(PlayerSessionSnapshotChanged.sessionWide(
                match.sessionId(),
                PlayerSessionRealtimeReason.PLAYER_REPLACED,
                replacementTime
        ));

        return new MatchDetails(matchEntity.toDomain(), updatedComposition);
    }

    @Transactional
    public ResolvedMatch completeMatch(CompleteMatchCommand command) {
        MatchEntity matchEntity = matchRepository
                .findByIdForUpdate(command.matchId())
                .orElseThrow(() -> new MatchNotFoundException(command.matchId()));
        Match match = matchEntity.toDomain();

        if (match.status() != MatchStatus.PLAYING) {
            throw new MatchResourceConflictException(
                    "Match must be PLAYING to Complete: " + match.id()
            );
        }

        LockedPlayingResources resources = lockPlayingResources(
                match,
                "Complete"
        );
        MatchResult result = new MatchResult(
                command.winnerTeam(),
                command.teamAScore(),
                command.teamBScore()
        );
        Instant completionTime = clock.instant();

        Match completedMatch = match.complete(result, completionTime);
        SessionCourt availableCourt = resources.sessionCourt()
                .releaseFromMatch(completionTime);
        List<SessionParticipant> waitingParticipants = resources.participants()
                .stream()
                .map(participant -> participant.releaseFromMatch(completionTime))
                .toList();

        matchEntity.applyRuntimeState(completedMatch);
        sessionRuntimeLookup.applyMatchRuntimeState(
                availableCourt,
                waitingParticipants
        );
        matchRepository.flush();
        events.publishEvent(new MatchCompleted(match.id(), completionTime));
        events.publishEvent(PlayerSessionSnapshotChanged.participants(
                match.sessionId(),
                resources.composition().stream()
                        .map(MatchParticipant::sessionParticipantId)
                        .collect(java.util.stream.Collectors.toSet()),
                PlayerSessionRealtimeReason.MATCH_FINISHED,
                completionTime
        ));

        return new ResolvedMatch(
                matchEntity.toDomain(),
                resources.composition()
        );
    }

    @Transactional
    public ResolvedMatch cancelMatch(UUID matchId) {
        MatchEntity matchEntity = matchRepository.findByIdForUpdate(matchId)
                .orElseThrow(() -> new MatchNotFoundException(matchId));
        Match match = matchEntity.toDomain();

        if (match.status() == MatchStatus.CREATED) {
            Instant cancellationTime = clock.instant();
            Match cancelledMatch = match.cancel(cancellationTime);
            List<MatchParticipant> composition = loadComposition(match.id());

            matchEntity.applyRuntimeState(cancelledMatch);
            matchRepository.flush();

            events.publishEvent(new MatchCancelled(match.id(), cancellationTime));

            return new ResolvedMatch(
                    matchEntity.toDomain(),
                    composition
            );
        }

        if (match.status() != MatchStatus.PLAYING) {
            throw new MatchResourceConflictException(
                    "Match cannot Cancel from status " + match.status()
            );
        }

        LockedPlayingResources resources = lockPlayingResources(
                match,
                "Cancel"
        );
        Instant cancellationTime = clock.instant();

        Match cancelledMatch = match.cancel(cancellationTime);
        SessionCourt availableCourt = resources.sessionCourt()
                .releaseFromMatch(cancellationTime);
        List<SessionParticipant> waitingParticipants = resources.participants()
                .stream()
                .map(participant -> participant.releaseFromMatch(cancellationTime))
                .toList();

        matchEntity.applyRuntimeState(cancelledMatch);
        sessionRuntimeLookup.applyMatchRuntimeState(
                availableCourt,
                waitingParticipants
        );
        matchRepository.flush();

        events.publishEvent(new MatchCancelled(match.id(), cancellationTime));
        events.publishEvent(PlayerSessionSnapshotChanged.participants(
                match.sessionId(),
                resources.composition().stream()
                        .map(MatchParticipant::sessionParticipantId)
                        .collect(java.util.stream.Collectors.toSet()),
                PlayerSessionRealtimeReason.MATCH_CANCELLED,
                cancellationTime
        ));

        return new ResolvedMatch(
                matchEntity.toDomain(),
                resources.composition()
        );
    }

    private LockedPlayingResources lockPlayingResources(
            Match match,
            String action
    ) {
        SessionCourt sessionCourt = sessionRuntimeLookup
                .requireSessionCourtForUpdate(
                        match.sessionId(),
                        match.sessionCourtId()
                );
        if (!sessionCourt.sessionId().equals(match.sessionId())) {
            throw new MatchResourceConflictException(
                    "Session Court belongs to a different Session"
            );
        }
        if (sessionCourt.status() != SessionCourtStatus.PLAYING) {
            throw new MatchResourceConflictException(
                    "Session Court must be PLAYING to " + action + " Match"
            );
        }

        List<MatchParticipant> composition = validatePersistedComposition(
                loadComposition(match.id()),
                "Persisted Match composition is not valid for "
                        + action + " Match"
        );
        List<UUID> participantIds = composition.stream()
                .map(MatchParticipant::sessionParticipantId)
                .sorted()
                .toList();
        List<SessionParticipant> participants = sessionRuntimeLookup
                .requireSessionParticipantsForUpdate(
                        match.sessionId(),
                        participantIds
                );

        turnCallService.lockPhysicalPlayers(participantIds);
        for (SessionParticipant participant : participants) {
            if (!participant.sessionId().equals(match.sessionId())) {
                throw new MatchResourceConflictException(
                        "Session Participant belongs to a different Session: "
                                + participant.id()
                );
            }
            if (participant.status() != ParticipantStatus.PLAYING) {
                throw new MatchResourceConflictException(
                        "Session Participant must be PLAYING to "
                                + action + " Match: " + participant.id()
                );
            }
        }

        return new LockedPlayingResources(
                sessionCourt,
                participants,
                composition
        );
    }

    private List<MatchParticipant> loadComposition(UUID matchId) {
        return matchParticipantRepository
                .findAllByMatchIdOrderByTeamSideAscTeamSlotAsc(matchId)
                .stream()
                .map(MatchParticipantEntity::toDomain)
                .toList();
    }

    private List<ValidatedAssignment> validateStructure(
            List<ValidatedAssignment> assignments,
            String countFailureMessage
    ) {
        if (assignments.size() != 4) {
            throw new InvalidManualMatchRequestException(
                    countFailureMessage
            );
        }

        Set<UUID> participantIds = new HashSet<>();
        Set<TeamSlot> teamSlots = new HashSet<>();
        int teamACount = 0;
        int teamBCount = 0;
        boolean duplicateTeamSlot = false;

        for (ValidatedAssignment assignment : assignments) {
            if (assignment == null
                    || assignment.sessionParticipantId() == null
                    || assignment.teamSide() == null) {
                throw new InvalidManualMatchRequestException(
                        "Every participant assignment must be complete"
                );
            }
            if (assignment.teamSlot() != 1 && assignment.teamSlot() != 2) {
                throw new InvalidManualMatchRequestException(
                        "teamSlot must be 1 or 2"
                );
            }
            if (!participantIds.add(assignment.sessionParticipantId())) {
                throw new InvalidManualMatchRequestException(
                        "Participant assignments must use unique sessionParticipantIds"
                );
            }
            if (assignment.teamSide() == TeamSide.A) {
                teamACount++;
            } else {
                teamBCount++;
            }
            if (!teamSlots.add(new TeamSlot(
                    assignment.teamSide(),
                    assignment.teamSlot()
            ))) {
                duplicateTeamSlot = true;
            }
        }

        if (teamACount != 2 || teamBCount != 2) {
            throw new InvalidManualMatchRequestException(
                    "Teams A and B must each contain exactly 2 Participants"
            );
        }
        if (duplicateTeamSlot) {
            throw new InvalidManualMatchRequestException(
                    "Participant assignments must not duplicate a team slot"
            );
        }
        if (!teamSlots.equals(REQUIRED_TEAM_SLOTS)) {
            throw new InvalidManualMatchRequestException(
                    "Teams A and B must each contain exactly slots 1 and 2"
            );
        }

        return assignments.stream()
                .sorted(Comparator
                        .comparing(ValidatedAssignment::teamSide)
                        .thenComparingInt(
                                ValidatedAssignment::teamSlot
                        ))
                .toList();
    }

    private ValidatedAssignment validatedAssignment(
            ManualMatchParticipantAssignment assignment
    ) {
        return assignment == null
                ? null
                : new ValidatedAssignment(
                assignment.sessionParticipantId(),
                assignment.teamSide(),
                assignment.teamSlot()
        );
    }

    private ValidatedAssignment validatedAssignment(
            RecommendedMatchParticipantAssignment assignment
    ) {
        return assignment == null
                ? null
                : new ValidatedAssignment(
                assignment.sessionParticipantId(),
                assignment.teamSide(),
                assignment.teamSlot()
        );
    }

    private List<MatchParticipant> validatePersistedComposition(
            List<MatchParticipant> participants
    ) {
        return validatePersistedComposition(
                participants,
                "Persisted Match composition is not startable"
        );
    }

    private List<MatchParticipant> validatePersistedComposition(
            List<MatchParticipant> participants,
            String conflictMessage
    ) {
        if (participants.size() != 4) {
            throw invalidPersistedComposition(conflictMessage);
        }

        Set<UUID> participantIds = new HashSet<>();
        Set<TeamSlot> teamSlots = new HashSet<>();
        int teamACount = 0;
        int teamBCount = 0;

        for (MatchParticipant participant : participants) {
            if (!participantIds.add(participant.sessionParticipantId())
                    || !teamSlots.add(new TeamSlot(
                    participant.teamSide(),
                    participant.teamSlot()
            ))) {
                throw invalidPersistedComposition(conflictMessage);
            }

            if (participant.teamSide() == TeamSide.A) {
                teamACount++;
            } else {
                teamBCount++;
            }
        }

        if (teamACount != 2
                || teamBCount != 2
                || !teamSlots.equals(REQUIRED_TEAM_SLOTS)) {
            throw invalidPersistedComposition(conflictMessage);
        }

        return participants.stream()
                .sorted(Comparator
                        .comparing(MatchParticipant::teamSide)
                        .thenComparingInt(MatchParticipant::teamSlot))
                .toList();
    }

    private MatchResourceConflictException invalidPersistedComposition(
            String message
    ) {
        return new MatchResourceConflictException(message);
    }

    private record TeamSlot(TeamSide teamSide, int teamSlot) {
    }

    private record ValidatedAssignment(
            UUID sessionParticipantId,
            TeamSide teamSide,
            int teamSlot
    ) {
    }

    private record LockedPlayingResources(
            SessionCourt sessionCourt,
            List<SessionParticipant> participants,
            List<MatchParticipant> composition
    ) {
    }
}
