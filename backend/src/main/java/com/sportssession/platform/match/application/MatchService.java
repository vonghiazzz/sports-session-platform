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
import com.sportssession.platform.rating.application.MissingPlayerRatingPriorException;
import com.sportssession.platform.rating.application.PlayerSkillLevelLookup;
import com.sportssession.platform.session.application.SessionRuntimeLookup;
import com.sportssession.platform.shared.domain.SportCode;
import com.sportssession.platform.session.domain.ParticipantStatus;
import com.sportssession.platform.session.domain.Session;
import com.sportssession.platform.session.domain.SessionCourt;
import com.sportssession.platform.session.domain.SessionCourtStatus;
import com.sportssession.platform.session.domain.SessionParticipant;
import com.sportssession.platform.session.domain.SessionStatus;
import com.sportssession.platform.session.realtime.PlayerSessionRealtimeReason;
import com.sportssession.platform.session.realtime.PlayerSessionSnapshotChanged;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Instant;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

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
    private final Clock clock;
    private final ApplicationEventPublisher events;
    private final PlayerSkillLevelLookup playerSkillLevelLookup;

    public MatchService(
            MatchRepository matchRepository,
            MatchParticipantRepository matchParticipantRepository,
            SessionRuntimeLookup sessionRuntimeLookup,
            Clock clock,
            ApplicationEventPublisher events,
            PlayerSkillLevelLookup playerSkillLevelLookup
    ) {
        this.matchRepository = matchRepository;
        this.matchParticipantRepository = matchParticipantRepository;
        this.sessionRuntimeLookup = sessionRuntimeLookup;
        this.clock = clock;
        this.events = events;
        this.playerSkillLevelLookup = playerSkillLevelLookup;
    }

    @Transactional(readOnly = true)
    public List<MatchDetails> getSessionMatches(UUID sessionId) {
        sessionRuntimeLookup.requireSession(sessionId);

        List<MatchEntity> matches = matchRepository
                .findAllBySessionIdOrderByCreatedAtAscIdAsc(sessionId);
        if (matches.isEmpty()) {
            return List.of();
        }

        List<UUID> matchIds = matches.stream().map(MatchEntity::getId).toList();
        Map<UUID, List<MatchParticipant>> compositionByMatch = matchParticipantRepository
                .findAllByMatchIdInOrderByMatchIdAscTeamSideAscTeamSlotAsc(matchIds)
                .stream()
                .map(MatchParticipantEntity::toDomain)
                .collect(Collectors.groupingBy(MatchParticipant::matchId));

        return matches.stream()
                .map(matchEntity -> new MatchDetails(
                        matchEntity.toDomain(),
                        compositionByMatch.getOrDefault(matchEntity.getId(), List.of())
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

        Session session = sessionRuntimeLookup.requireSessionForUpdate(
                sessionId
        );
        if (session.status() != SessionStatus.IN_PROGRESS) {
            throw new MatchResourceConflictException(
                    operationName + " can Start only while Session is IN_PROGRESS"
            );
        }

        SessionCourt sessionCourt = sessionRuntimeLookup
                .requireScopedSessionCourtForUpdate(
                        sessionId,
                        sessionCourtId
                );
        if (sessionCourt.status() != SessionCourtStatus.AVAILABLE) {
            throw new MatchResourceConflictException(
                    "Session Court must be AVAILABLE to Start " + operationName
            );
        }

        List<UUID> participantIds = assignments.stream()
                .map(ValidatedAssignment::sessionParticipantId)
                .sorted()
                .toList();
        List<SessionParticipant> participants = sessionRuntimeLookup
                .requireSessionParticipantsForUpdate(
                        sessionId,
                        participantIds
                );
        Set<UUID> selectedParticipantIds = new HashSet<>(participantIds);
        Set<UUID> lockedParticipantIds = new HashSet<>();
        participants.forEach(participant ->
                lockedParticipantIds.add(participant.id()));
        if (participants.size() != 4
                || !lockedParticipantIds.equals(selectedParticipantIds)) {
            throw new MatchResourceConflictException(
                    operationName + " Participants could not be locked exactly"
            );
        }
        for (SessionParticipant participant : participants) {
            if (!participant.sessionId().equals(sessionId)) {
                throw new MatchResourceConflictException(
                        "Session Participant belongs to a different Session: "
                                + participant.id()
                );
            }
            if (participant.status() != ParticipantStatus.WAITING) {
                throw new MatchResourceConflictException(
                        "Session Participant must be WAITING to Start "
                                + operationName + ": "
                                + participant.id()
                );
            }
        }

        requireAssessedPlayers(participants, session.sportCode());
        Instant startTime = clock.instant();
        Match startedMatch = Match.create(
                sessionId,
                sessionCourtId,
                source,
                startTime
        ).start(startTime);
        SessionCourt playingCourt = sessionCourt.startMatch(startTime);
        List<SessionParticipant> playingParticipants = participants.stream()
                .map(participant -> participant.startMatch(startTime))
                .toList();

        MatchEntity persistedMatch = matchRepository.saveAndFlush(
                MatchEntity.from(startedMatch)
        );
        List<MatchParticipantEntity> participantEntities = assignments.stream()
                .map(assignment -> MatchParticipant.assign(
                        startedMatch.id(),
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

        sessionRuntimeLookup.applyMatchRuntimeState(
                playingCourt,
                playingParticipants
        );
        matchRepository.flush();

        return publishStarted(persistedMatch.toDomain(), sessionCourt.courtId(), persistedParticipants);
    }

    @Transactional
    public StartedMatch startMatch(UUID matchId) {
        MatchEntity matchEntity = matchRepository.findByIdForUpdate(matchId)
                .orElseThrow(() -> new MatchNotFoundException(matchId));
        Match match = matchEntity.toDomain();

        if (match.status() != MatchStatus.CREATED) {
            throw new MatchResourceConflictException(
                    "Match must be CREATED to Start: " + match.id()
            );
        }

        Session session = sessionRuntimeLookup
                .requireSessionForUpdate(match.sessionId());
        if (session.status() != SessionStatus.IN_PROGRESS) {
            throw new MatchResourceConflictException(
                    "Match can Start only while Session is IN_PROGRESS"
            );
        }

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
        if (sessionCourt.status() != SessionCourtStatus.AVAILABLE) {
            throw new MatchResourceConflictException(
                    "Session Court must be AVAILABLE to Start Match"
            );
        }

        List<MatchParticipant> composition = validatePersistedComposition(
                matchParticipantRepository
                        .findAllByMatchIdOrderByTeamSideAscTeamSlotAsc(match.id())
                        .stream()
                        .map(MatchParticipantEntity::toDomain)
                        .toList()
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

        for (SessionParticipant participant : participants) {
            if (!participant.sessionId().equals(match.sessionId())) {
                throw new MatchResourceConflictException(
                        "Session Participant belongs to a different Session: "
                                + participant.id()
                );
            }
            if (participant.status() != ParticipantStatus.WAITING) {
                throw new MatchResourceConflictException(
                        "Session Participant must be WAITING to Start Match: "
                                + participant.id()
                );
            }
        }

        requireAssessedPlayers(participants, session.sportCode());
        Instant startTime = clock.instant();
        Match startedMatch = match.start(startTime);
        SessionCourt playingCourt = sessionCourt.startMatch(startTime);
        List<SessionParticipant> playingParticipants = participants.stream()
                .map(participant -> participant.startMatch(startTime))
                .toList();

        matchEntity.applyRuntimeState(startedMatch);
        sessionRuntimeLookup.applyMatchRuntimeState(
                playingCourt,
                playingParticipants
        );
        matchRepository.flush();

        return publishStarted(matchEntity.toDomain(), sessionCourt.courtId(), composition);
    }

    private void requireAssessedPlayers(
            List<SessionParticipant> participants, SportCode sportCode
    ) {
        List<UUID> playerIds = participants.stream()
                .map(SessionParticipant::playerId).distinct().toList();
        try {
            playerSkillLevelLookup.requireSkillLevels(playerIds, sportCode);
        } catch (MissingPlayerRatingPriorException exception) {
            throw new MatchResourceConflictException(
                    "Skill level must be assigned before starting a rated Match: "
                            + exception.missingPlayerIds());
        }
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
        if (match.status() != MatchStatus.PLAYING) {
            throw new MatchResourceConflictException(
                    "Match must be PLAYING to replace a Participant: " + match.id()
            );
        }

        SessionCourt sessionCourt = sessionRuntimeLookup
                .requireScopedSessionCourtForUpdate(
                        match.sessionId(),
                        match.sessionCourtId()
                );
        if (sessionCourt.status() != SessionCourtStatus.PLAYING) {
            throw new MatchResourceConflictException(
                    "Session Court must be PLAYING to replace a Participant"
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
            ParticipantStatus expected = isReplacement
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

        requireAssessedPlayers(List.of(replacement),
                sessionRuntimeLookup.requireSession(match.sessionId()).sportCode());
        Instant replacementTime = clock.instant();
        SessionParticipant released = replaced.releaseFromMatch(replacementTime);
        SessionParticipant promoted = replacement.startMatch(replacementTime);

        replacedAssignment.replaceSessionParticipant(
                replacementSessionParticipantId
        );
        sessionRuntimeLookup.applyMatchRuntimeState(
                sessionCourt,
                List.of(released, promoted)
        );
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
