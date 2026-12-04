package com.sportssession.platform.match.api;

import com.sportssession.platform.match.application.MatchParticipantReplaced;
import com.sportssession.platform.match.application.MatchStarted;
import com.sportssession.platform.match.domain.Match;
import com.sportssession.platform.match.domain.MatchParticipant;
import com.sportssession.platform.match.domain.MatchResult;
import com.sportssession.platform.match.domain.MatchSource;
import com.sportssession.platform.match.domain.MatchStatus;
import com.sportssession.platform.match.domain.TeamSide;
import com.sportssession.platform.notification.turncall.TurnCallService;
import com.sportssession.platform.notification.turncall.TurnCall;
import com.sportssession.platform.match.infrastructure.MatchEntity;
import com.sportssession.platform.match.infrastructure.MatchParticipantEntity;
import com.sportssession.platform.match.infrastructure.MatchParticipantRepository;
import com.sportssession.platform.match.infrastructure.MatchRepository;
import com.sportssession.platform.player.domain.Player;
import com.sportssession.platform.player.infrastructure.PlayerEntity;
import com.sportssession.platform.player.infrastructure.PlayerRepository;
import com.sportssession.platform.player.infrastructure.PlayerSportProfileRepository;
import com.sportssession.platform.shared.domain.MatchFormat;
import com.sportssession.platform.session.domain.ParticipantStatus;
import com.sportssession.platform.session.domain.Session;
import com.sportssession.platform.session.domain.SessionCourt;
import com.sportssession.platform.session.domain.SessionCourtStatus;
import com.sportssession.platform.session.domain.SessionParticipant;
import com.sportssession.platform.session.infrastructure.SessionCourtEntity;
import com.sportssession.platform.session.infrastructure.SessionCourtRepository;
import com.sportssession.platform.session.infrastructure.SessionEntity;
import com.sportssession.platform.session.infrastructure.SessionParticipantEntity;
import com.sportssession.platform.session.infrastructure.SessionParticipantRepository;
import com.sportssession.platform.session.infrastructure.SessionRepository;
import com.sportssession.platform.shared.domain.SportCode;
import com.sportssession.platform.support.PostgreSqlIntegrationTest;
import com.sportssession.platform.venue.domain.Court;
import com.sportssession.platform.venue.domain.Venue;
import com.sportssession.platform.venue.infrastructure.CourtEntity;
import com.sportssession.platform.venue.infrastructure.CourtRepository;
import com.sportssession.platform.venue.infrastructure.VenueEntity;
import com.sportssession.platform.venue.infrastructure.VenueRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.event.ApplicationEvents;
import org.springframework.test.context.event.RecordApplicationEvents;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@AutoConfigureMockMvc
@RecordApplicationEvents
@TestPropertySource(properties = "app.web-push.enabled=false")
class StartMatchApiIntegrationTest extends PostgreSqlIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private MatchRepository matchRepository;

    @Autowired
    private MatchParticipantRepository matchParticipantRepository;

    @Autowired
    private SessionRepository sessionRepository;

    @Autowired
    private SessionParticipantRepository sessionParticipantRepository;

    @Autowired
    private SessionCourtRepository sessionCourtRepository;

    @Autowired
    private PlayerRepository playerRepository;

    @Autowired
    private PlayerSportProfileRepository profileRepository;

    @Autowired
    private VenueRepository venueRepository;

    @Autowired
    private CourtRepository courtRepository;

    @Autowired
    private ApplicationEvents events;

    @Autowired
    private TransactionTemplate transactions;

    @Autowired
    private JdbcTemplate jdbc;

    @Autowired
    private TurnCallService turnCalls;

    @BeforeEach
    void cleanDatabase() {
        jdbc.update("DELETE FROM sports_private.turn_calls");
        matchParticipantRepository.deleteAll();
        matchRepository.deleteAll();
        sessionCourtRepository.deleteAll();
        sessionParticipantRepository.deleteAll();
        sessionRepository.deleteAll();
        courtRepository.deleteAll();
        venueRepository.deleteAll();
        profileRepository.deleteAll();
        playerRepository.deleteAll();
    }

    @Test
    void hostStartLeavesMatchCreatedAndCreatesFourIndependentTurnCalls() throws Exception {
        RuntimeFixture fixture = createFixture(1, 4);
        UUID matchId = createMatch(
                fixture.sessionId(),
                fixture.courtIds().getFirst(),
                fixture.participantIds(),
                false
        );
        List<MatchParticipant> compositionBefore = composition(matchId);
        List<Instant> checkedInBefore = fixture.participantIds().stream()
                .map(this::participant)
                .map(SessionParticipant::checkedInAt)
                .toList();

        start(matchId)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(matchId.toString()))
                .andExpect(jsonPath("$.status").value("CREATED"))
                .andExpect(jsonPath("$.startedAt").doesNotExist())
                .andExpect(jsonPath("$.participants.length()").value(4));

        Match calling = match(matchId);
        assertThat(calling.status()).isEqualTo(MatchStatus.CREATED);
        assertThat(calling.startedAt()).isNull();
        assertThat(composition(matchId)).containsExactlyElementsOf(compositionBefore);
        assertThat(turnCallCount(matchId)).isEqualTo(4);

        assertThat(court(fixture.courtIds().getFirst()).status())
                .isEqualTo(SessionCourtStatus.AVAILABLE);
        assertParticipantStatuses(fixture.participantIds(), ParticipantStatus.WAITING);
        assertThat(fixture.participantIds().stream()
                .map(this::participant)
                .map(SessionParticipant::checkedInAt)
                .toList()).containsExactlyElementsOf(checkedInBefore);
        assertThat(events.stream(MatchStarted.class)).isEmpty();
    }

    @Test
    void unknownMatchReturnsNotFound() throws Exception {
        start(UUID.randomUUID())
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.message")
                        .value(org.hamcrest.Matchers.startsWith("Match not found:")));
    }

    @Test
    void startingSameMatchTwiceIsIdempotentAndDoesNotDuplicateTurnCalls() throws Exception {
        RuntimeFixture fixture = createFixture(1, 4);
        UUID matchId = createMatchFor(fixture, 0, fixture.participantIds());

        start(matchId).andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("CREATED"));
        start(matchId).andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("CREATED"));

        assertThat(turnCallCount(matchId)).isEqualTo(4);
        assertThat(match(matchId).status()).isEqualTo(MatchStatus.CREATED);
        assertThat(events.stream(MatchStarted.class)).isEmpty();
    }

    @Test
    void callsAreCreatedWithCallInitiationAndMatchStartedOnlyAfterFourAcknowledgements() throws Exception {
        RuntimeFixture fixture = createFixture(1, 5);
        List<UUID> recipients = fixture.participantIds().subList(0, 4);
        UUID matchId = createMatchFor(fixture, 0, recipients);

        transactions.executeWithoutResult(transaction -> {
            try {
                start(matchId).andExpect(status().isOk());
            } catch (Exception exception) {
                throw new AssertionError(exception);
            }
            assertThat(turnCallCount(matchId)).isEqualTo(4);
            assertThat(match(matchId).status()).isEqualTo(MatchStatus.CREATED);
            assertThat(events.stream(MatchStarted.class)).isEmpty();
        });

        assertThat(turnCallCount(matchId)).isEqualTo(4);
        for (UUID participantId : recipients.subList(0, 3)) {
            acknowledge(matchId, participantId);
            assertThat(match(matchId).status()).isEqualTo(MatchStatus.CREATED);
            assertThat(events.stream(MatchStarted.class)).isEmpty();
        }
        acknowledge(matchId, recipients.getLast());

        assertThat(match(matchId).status()).isEqualTo(MatchStatus.PLAYING);
        assertThat(court(fixture.courtIds().getFirst()).status()).isEqualTo(SessionCourtStatus.PLAYING);
        assertParticipantStatuses(recipients, ParticipantStatus.PLAYING);
        assertThat(events.stream(MatchStarted.class)).singleElement().satisfies(event -> {
            assertThat(event.matchId()).isEqualTo(matchId);
            assertThat(event.sessionId()).isEqualTo(fixture.sessionId());
            assertThat(event.participantIds()).containsExactlyInAnyOrderElementsOf(recipients);
            assertThat(event.occurredAt()).isEqualTo(match(matchId).startedAt());
        });

        assertThat(turnCallCount(matchId)).isEqualTo(4);
        assertThat(events.stream(MatchStarted.class).count()).isOne();
    }

    @Test
    void rolledBackCallInitiationDoesNotPersistTurnCallsOrPublishMatchStarted() throws Exception {
        RuntimeFixture fixture = createFixture(1, 4);
        UUID matchId = createMatchFor(fixture, 0, fixture.participantIds());

        transactions.executeWithoutResult(transaction -> {
            try {
                start(matchId).andExpect(status().isOk());
            } catch (Exception exception) {
                throw new AssertionError(exception);
            }
            assertThat(turnCallCount(matchId)).isEqualTo(4);
            assertThat(events.stream(MatchStarted.class)).isEmpty();
            transaction.setRollbackOnly();
        });

        assertThat(turnCallCount(matchId)).isZero();
        assertThat(match(matchId).status()).isEqualTo(MatchStatus.CREATED);
    }

    @Test
    void playerAckAndArrivalAreScopedAndIdempotentAndArrivalImpliesAcknowledgement() throws Exception {
        RuntimeFixture fixture = createFixture(1, 5);
        List<UUID> recipients = fixture.participantIds().subList(0, 4);
        UUID matchId = createMatchFor(fixture, 0, recipients);
        start(matchId).andExpect(status().isOk());

        UUID participantA = recipients.get(0);
        UUID participantB = recipients.get(1);
        UUID tokenA = sessionParticipantRepository.findById(participantA).orElseThrow().getPersonalAccessToken();
        UUID tokenB = sessionParticipantRepository.findById(participantB).orElseThrow().getPersonalAccessToken();
        UUID callA = turnCallId(matchId, participantA);

        mockMvc.perform(get("/api/player-session-access/{token}/turn-calls", tokenA))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].id").value(callA.toString()))
                .andExpect(jsonPath("$[0].sessionParticipantId").value(participantA.toString()))
                .andExpect(jsonPath("$[0].status").value("NOT_ACKNOWLEDGED"));

        mockMvc.perform(post("/api/player-session-access/{token}/turn-calls/{callId}/ack", tokenB, callA))
                .andExpect(status().isNotFound());
        mockMvc.perform(post("/api/player-session-access/{token}/turn-calls/{callId}/ack", tokenA, callA))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("ACKNOWLEDGED"));
        Instant firstAcknowledgedAt = jdbc.queryForObject(
                "SELECT acknowledged_at FROM sports_private.turn_calls WHERE id = ?",
                (result, row) -> result.getTimestamp(1).toInstant(), callA);
        mockMvc.perform(post("/api/player-session-access/{token}/turn-calls/{callId}/ack", tokenA, callA))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("ACKNOWLEDGED"));
        Instant secondAcknowledgedAt = jdbc.queryForObject(
                "SELECT acknowledged_at FROM sports_private.turn_calls WHERE id = ?",
                (result, row) -> result.getTimestamp(1).toInstant(), callA);
        assertThat(secondAcknowledgedAt).isEqualTo(firstAcknowledgedAt);
        assertThat(jdbc.queryForObject(
                "SELECT arrived_at IS NULL FROM sports_private.turn_calls WHERE id = ?",
                Boolean.class, callA)).isTrue();
        assertThat(match(matchId).status()).isEqualTo(MatchStatus.CREATED);

        mockMvc.perform(post("/api/sessions/{sessionId}/turn-calls/{callId}/arrive", fixture.sessionId(), callA))
                .andExpect(status().isNotFound());
        mockMvc.perform(post("/api/player-session-access/{token}/turn-calls/{callId}/arrive", tokenB, callA))
                .andExpect(status().isNotFound());
        mockMvc.perform(post("/api/player-session-access/{token}/turn-calls/{callId}/arrive", tokenA, callA))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("ARRIVED"));
        assertThat(jdbc.queryForObject(
                "SELECT acknowledged_at IS NOT NULL AND arrived_at IS NOT NULL FROM sports_private.turn_calls WHERE id = ?",
                Boolean.class, callA)).isTrue();

        acknowledge(matchId, participantB);
        acknowledge(matchId, recipients.get(2));
        acknowledge(matchId, recipients.get(3));
        assertThat(match(matchId).status()).isEqualTo(MatchStatus.PLAYING);
        assertThat(events.stream(MatchStarted.class)).hasSize(1);
    }

    @Test
    void persistedDueCallsCanBeClaimedThreeTimesAndNeverAFourthTime() throws Exception {
        RuntimeFixture fixture = createFixture(1, 4);
        UUID matchId = createMatchFor(fixture, 0, fixture.participantIds());
        start(matchId).andExpect(status().isOk());

        assertThat(turnCalls.claimDue()).hasSize(4)
                .allSatisfy(call -> assertThat(call.matchId()).isEqualTo(matchId));
        assertThat(jdbc.queryForObject("""
                SELECT count(*) FROM sports_private.turn_calls
                WHERE match_id = ?
                  AND reminder_count = 1
                  AND last_reminder_at IS NOT NULL
                  AND next_reminder_at IS NOT NULL
                """, Integer.class, matchId)).isEqualTo(4);

        assertThat(jdbc.queryForObject("""
                SELECT count(*) FROM sports_private.turn_calls
                WHERE match_id = ? AND next_reminder_at = created_at + INTERVAL '10 seconds'
                """, Integer.class, matchId)).isEqualTo(4);
        jdbc.update("""
                UPDATE sports_private.turn_calls
                SET created_at = created_at - INTERVAL '10 seconds',
                    expires_at = expires_at - INTERVAL '10 seconds',
                    next_reminder_at = next_reminder_at - INTERVAL '10 seconds'
                WHERE match_id = ? AND acknowledged_at IS NULL
                """, matchId);
        assertThat(turnCalls.claimDue()).hasSize(4);
        assertThat(jdbc.queryForObject("""
                SELECT count(*) FROM sports_private.turn_calls
                WHERE match_id = ? AND next_reminder_at = created_at + INTERVAL '20 seconds'
                """, Integer.class, matchId)).isEqualTo(4);
        jdbc.update("""
                UPDATE sports_private.turn_calls
                SET created_at = created_at - INTERVAL '10 seconds',
                    expires_at = expires_at - INTERVAL '10 seconds',
                    next_reminder_at = next_reminder_at - INTERVAL '10 seconds'
                WHERE match_id = ? AND acknowledged_at IS NULL
                """, matchId);
        assertThat(turnCalls.claimDue()).hasSize(4);

        assertThat(jdbc.queryForObject("""
                SELECT count(*) FROM sports_private.turn_calls
                WHERE match_id = ? AND reminder_count = 3 AND next_reminder_at IS NULL
                """, Integer.class, matchId)).isEqualTo(4);
        assertThat(turnCalls.claimDue()).isEmpty();
    }

    @Test
    void concurrentWorkersClaimEachPersistentReminderAtMostOnce() throws Exception {
        RuntimeFixture fixture = createFixture(1, 4);
        UUID matchId = createMatchFor(fixture, 0, fixture.participantIds());
        start(matchId).andExpect(status().isOk());
        CountDownLatch ready = new CountDownLatch(2);
        CountDownLatch startGate = new CountDownLatch(1);
        ExecutorService executor = Executors.newFixedThreadPool(2);

        try {
            Future<List<TurnCall>> first = executor.submit(() -> claimAfterGate(ready, startGate));
            Future<List<TurnCall>> second = executor.submit(() -> claimAfterGate(ready, startGate));
            assertThat(ready.await(5, TimeUnit.SECONDS)).isTrue();
            startGate.countDown();

            List<TurnCall> claimed = new ArrayList<>();
            claimed.addAll(first.get(15, TimeUnit.SECONDS));
            claimed.addAll(second.get(15, TimeUnit.SECONDS));
            assertThat(claimed).hasSize(4);
            assertThat(claimed).extracting(TurnCall::id).doesNotHaveDuplicates();
            assertThat(claimed).allSatisfy(call -> assertThat(call.matchId()).isEqualTo(matchId));
        } finally {
            executor.shutdownNow();
        }
    }

    @Test
    void cancellingCallingMatchCancelsCallsAndClearsReminders() throws Exception {
        RuntimeFixture fixture = createFixture(1, 4);
        UUID matchId = createMatchFor(fixture, 0, fixture.participantIds());
        start(matchId).andExpect(status().isOk());

        mockMvc.perform(post("/api/matches/{matchId}/cancel", matchId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("CANCELLED"));

        assertThat(jdbc.queryForObject("""
                SELECT count(*) FROM sports_private.turn_calls
                WHERE match_id = ? AND cancelled_at IS NOT NULL AND next_reminder_at IS NULL
                """, Integer.class, matchId)).isEqualTo(4);
    }

    private int turnCallCount(UUID matchId) {
        return jdbc.queryForObject(
                "SELECT count(*) FROM sports_private.turn_calls WHERE match_id = ?",
                Integer.class, matchId);
    }

    @Test
    void cancelledMatchCannotStart() throws Exception {
        RuntimeFixture fixture = createFixture(1, 4);
        UUID matchId = createMatchFor(fixture, 0, fixture.participantIds());
        updateMatch(matchId, match(matchId).cancel(transitionTime()));

        start(matchId).andExpect(status().isConflict());

        assertThat(match(matchId).status()).isEqualTo(MatchStatus.CANCELLED);
        assertResourcesAvailable(fixture.courtIds().getFirst(), fixture.participantIds());
    }

    @Test
    void completedMatchCannotStart() throws Exception {
        RuntimeFixture fixture = createFixture(1, 4);
        UUID matchId = createMatchFor(fixture, 0, fixture.participantIds());
        Instant startedAt = transitionTime();
        Match completed = match(matchId)
                .start(startedAt)
                .complete(
                        MatchResult.winnerOnly(TeamSide.A),
                        startedAt.plusSeconds(1)
                );
        updateMatch(matchId, completed);

        start(matchId).andExpect(status().isConflict());

        assertThat(match(matchId).status()).isEqualTo(MatchStatus.COMPLETED);
        assertResourcesAvailable(fixture.courtIds().getFirst(), fixture.participantIds());
    }

    @Test
    void sessionThatIsNotInProgressRejectsCallInitiation() throws Exception {
        RuntimeFixture fixture = createFixture(1, 4);
        UUID matchId = createMatchFor(fixture, 0, fixture.participantIds());
        SessionEntity entity = sessionRepository.findById(fixture.sessionId())
                .orElseThrow();
        entity.applyRuntimeState(entity.toDomain().complete(transitionTime()));
        sessionRepository.saveAndFlush(entity);

        start(matchId)
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.message")
                        .value("Match can initiate CALLING only while Session is IN_PROGRESS"));

        assertMatchAndResourcesUnchanged(matchId, fixture, ParticipantStatus.WAITING);
        assertThat(turnCallCount(matchId)).isZero();
    }

    @Test
    void unavailableCourtAfterCreationRejectsStart() throws Exception {
        RuntimeFixture fixture = createFixture(1, 4);
        UUID matchId = createMatchFor(fixture, 0, fixture.participantIds());
        SessionCourtEntity entity = sessionCourtRepository
                .findById(fixture.courtIds().getFirst())
                .orElseThrow();
        entity.applyRuntimeState(entity.toDomain().disable(transitionTime()));
        sessionCourtRepository.saveAndFlush(entity);

        start(matchId).andExpect(status().isConflict());

        assertThat(match(matchId).status()).isEqualTo(MatchStatus.CREATED);
        assertThat(court(fixture.courtIds().getFirst()).status())
                .isEqualTo(SessionCourtStatus.UNAVAILABLE);
        assertParticipantStatuses(fixture.participantIds(), ParticipantStatus.WAITING);
    }

    @Test
    void pausedParticipantAfterCreationRejectsStart() throws Exception {
        assertParticipantConflict(ParticipantStatus.PAUSED);
    }

    @Test
    void leftParticipantAfterCreationRejectsStart() throws Exception {
        assertParticipantConflict(ParticipantStatus.LEFT);
    }

    @Test
    void alreadyPlayingParticipantAfterCreationRejectsStart() throws Exception {
        assertParticipantConflict(ParticipantStatus.PLAYING);
    }

    @Test
    void stalePersistedCompositionReturnsConflict() throws Exception {
        RuntimeFixture fixture = createFixture(1, 4);
        UUID matchId = createMatchFor(fixture, 0, fixture.participantIds());
        MatchParticipantEntity removed = matchParticipantRepository
                .findAllByMatchIdOrderByTeamSideAscTeamSlotAsc(matchId)
                .getFirst();
        matchParticipantRepository.deleteById(removed.getId());

        start(matchId)
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.message")
                        .value("Persisted Match composition is not startable"));

        assertMatchAndResourcesUnchanged(matchId, fixture, ParticipantStatus.WAITING);
    }

    @Test
    void failedStartRollsBackEveryOtherwiseValidTransition() throws Exception {
        RuntimeFixture fixture = createFixture(1, 4);
        UUID matchId = createMatchFor(fixture, 0, fixture.participantIds());
        UUID invalidParticipantId = fixture.participantIds().getLast();
        moveParticipantTo(invalidParticipantId, ParticipantStatus.PAUSED);

        start(matchId).andExpect(status().isConflict());
        assertThat(events.stream(MatchStarted.class)).isEmpty();

        assertThat(match(matchId).status()).isEqualTo(MatchStatus.CREATED);
        assertThat(court(fixture.courtIds().getFirst()).status())
                .isEqualTo(SessionCourtStatus.AVAILABLE);
        assertParticipantStatuses(
                fixture.participantIds().subList(0, 3),
                ParticipantStatus.WAITING
        );
        assertThat(participant(invalidParticipantId).status())
                .isEqualTo(ParticipantStatus.PAUSED);
    }

    @Test
    void fourthAcknowledgementAndOfficialStartRollbackTogether() throws Exception {
        RuntimeFixture fixture = createFixture(1, 4);
        UUID matchId = createMatchFor(fixture, 0, fixture.participantIds());
        start(matchId).andExpect(status().isOk());
        for (UUID id : fixture.participantIds().subList(0, 3)) acknowledge(matchId, id);

        UUID fourth = fixture.participantIds().getLast();
        UUID token = sessionParticipantRepository.findById(fourth).orElseThrow().getPersonalAccessToken();
        UUID callId = turnCallId(matchId, fourth);
        transactions.executeWithoutResult(tx -> {
            turnCalls.acknowledge(token, callId);
            assertThat(match(matchId).status()).isEqualTo(MatchStatus.PLAYING);
            tx.setRollbackOnly();
        });
        assertThat(match(matchId).status()).isEqualTo(MatchStatus.CREATED);
        assertThat(jdbc.queryForObject("""
                SELECT count(*) FROM sports_private.turn_calls
                WHERE match_id = ? AND acknowledged_at IS NOT NULL
                """, Integer.class, matchId)).isEqualTo(3);
        assertThat(jdbc.queryForObject("""
                SELECT count(*) FROM session_audit_events
                WHERE session_id = ? AND action = 'MATCH_STARTED' AND entity_id = ?
                """, Integer.class, fixture.sessionId(), matchId)).isZero();

        acknowledge(matchId, fourth);
        assertThat(match(matchId).status()).isEqualTo(MatchStatus.PLAYING);
        assertThat(jdbc.queryForObject("""
                SELECT count(*) FROM session_audit_events
                WHERE session_id = ? AND action = 'MATCH_STARTED' AND entity_id = ?
                """, Integer.class, fixture.sessionId(), matchId)).isEqualTo(1);
    }

    @Test
    void cancelledMatchRejectsStaleAcknowledgement() throws Exception {
        RuntimeFixture fixture = createFixture(1, 4);
        UUID matchId = createMatchFor(fixture, 0, fixture.participantIds());
        start(matchId).andExpect(status().isOk());
        UUID player = fixture.participantIds().getFirst();
        UUID token = sessionParticipantRepository.findById(player).orElseThrow().getPersonalAccessToken();
        UUID callId = turnCallId(matchId, player);
        mockMvc.perform(post("/api/matches/{matchId}/cancel", matchId)).andExpect(status().isOk());
        mockMvc.perform(post("/api/player-session-access/{token}/turn-calls/{callId}/ack", token, callId))
                .andExpect(status().isNotFound());
        assertThat(match(matchId).status()).isEqualTo(MatchStatus.CANCELLED);
    }

    @Test
    void competingSessionsCannotReserveSamePhysicalCourt() throws Exception {
        RuntimeFixture first = createFixture(1, 4);
        RuntimeFixture second = createRelatedFixture(first, true, false);
        UUID firstMatch = createMatchFor(first, 0, first.participantIds());
        UUID secondMatch = createMatchFor(second, 0, second.participantIds());
        assertOneOkAndOneConflict(runConcurrently(() -> startStatus(firstMatch), () -> startStatus(secondMatch)));
        assertThat(List.of(turnCallCount(firstMatch), turnCallCount(secondMatch))).containsExactlyInAnyOrder(4, 0);
    }

    @Test
    void competingSessionsCannotReserveSamePhysicalPlayersOnDifferentCourts() throws Exception {
        RuntimeFixture first = createFixture(1, 4);
        RuntimeFixture second = createRelatedFixture(first, false, true);
        UUID firstMatch = createMatchFor(first, 0, first.participantIds());
        UUID secondMatch = createMatchFor(second, 0, second.participantIds());
        assertOneOkAndOneConflict(runConcurrently(() -> startStatus(firstMatch), () -> startStatus(secondMatch)));
        assertThat(List.of(turnCallCount(firstMatch), turnCallCount(secondMatch))).containsExactlyInAnyOrder(4, 0);
    }

    @Test
    void cancelledSessionRejectsStaleAcknowledgementAndDueCalls() throws Exception {
        RuntimeFixture fixture = createFixture(1, 4);
        UUID matchId = createMatchFor(fixture, 0, fixture.participantIds());
        start(matchId).andExpect(status().isOk());
        UUID player = fixture.participantIds().getFirst();
        UUID token = sessionParticipantRepository.findById(player).orElseThrow().getPersonalAccessToken();
        UUID callId = turnCallId(matchId, player);
        mockMvc.perform(post("/api/sessions/{sessionId}/cancel", fixture.sessionId())).andExpect(status().isOk());
        mockMvc.perform(post("/api/player-session-access/{token}/turn-calls/{callId}/ack", token, callId))
                .andExpect(status().isNotFound());
        mockMvc.perform(post("/api/player-session-access/{token}/turn-calls/{callId}/arrive", token, callId))
                .andExpect(status().isNotFound());
        assertThat(turnCalls.claimDue()).isEmpty();
        assertThat(match(matchId).status()).isEqualTo(MatchStatus.CREATED);
    }

    @Test
    void fourthAcknowledgementRacingMatchCancellationCannotLeavePlayingCancelledMatch() throws Exception {
        RuntimeFixture fixture = createFixture(1, 4);
        UUID matchId = createMatchFor(fixture, 0, fixture.participantIds());
        start(matchId).andExpect(status().isOk());
        for (UUID id : fixture.participantIds().subList(0, 3)) acknowledge(matchId, id);
        UUID fourth = fixture.participantIds().getLast();
        UUID token = sessionParticipantRepository.findById(fourth).orElseThrow().getPersonalAccessToken();
        UUID callId = turnCallId(matchId, fourth);
        List<Integer> results = runConcurrently(
                () -> mockMvc.perform(post("/api/player-session-access/{token}/turn-calls/{callId}/ack", token, callId)).andReturn().getResponse().getStatus(),
                () -> mockMvc.perform(post("/api/matches/{matchId}/cancel", matchId)).andReturn().getResponse().getStatus()
        );
        assertThat(results.get(0)).isIn(200, 404);
        assertThat(results.get(1)).isEqualTo(200);
        assertThat(match(matchId).status()).isEqualTo(MatchStatus.CANCELLED);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM public.session_audit_events WHERE entity_id = ? AND action = 'MATCH_STARTED'", Integer.class, matchId)).isIn(0, 1);
        assertThat(turnCalls.claimDue()).isEmpty();
    }

    @Test
    void simultaneousFourthAcknowledgementsStartMatchExactlyOnce() throws Exception {
        RuntimeFixture fixture = createFixture(1, 4);
        UUID matchId = createMatchFor(fixture, 0, fixture.participantIds());
        start(matchId).andExpect(status().isOk());
        acknowledge(matchId, fixture.participantIds().get(0));
        acknowledge(matchId, fixture.participantIds().get(1));
        acknowledge(matchId, fixture.participantIds().get(2));

        UUID fourthParticipant = fixture.participantIds().get(3);
        List<Integer> statuses = runConcurrently(
                () -> acknowledgeStatus(matchId, fourthParticipant),
                () -> acknowledgeStatus(matchId, fourthParticipant)
        );

        assertThat(statuses).containsExactlyInAnyOrder(
                HttpStatus.OK.value(), HttpStatus.OK.value()
        );
        assertThat(match(matchId).status()).isEqualTo(MatchStatus.PLAYING);
        assertThat(jdbc.queryForObject("""
                SELECT count(*) FROM session_audit_events
                WHERE session_id = ? AND action = 'MATCH_STARTED' AND entity_id = ?
                """, Integer.class, fixture.sessionId(), matchId)).isEqualTo(1);
    }

    @Test
    void concurrentStartsOfSameMatchCreateExactlyFourCallsWithoutStartingPlay() throws Exception {
        RuntimeFixture fixture = createFixture(1, 4);
        UUID matchId = createMatchFor(fixture, 0, fixture.participantIds());

        List<Integer> statuses = runConcurrently(
                () -> startStatus(matchId),
                () -> startStatus(matchId)
        );

        assertThat(statuses).containsExactlyInAnyOrder(HttpStatus.OK.value(), HttpStatus.OK.value());
        assertThat(match(matchId).status()).isEqualTo(MatchStatus.CREATED);
        assertThat(court(fixture.courtIds().getFirst()).status()).isEqualTo(SessionCourtStatus.AVAILABLE);
        assertParticipantStatuses(fixture.participantIds(), ParticipantStatus.WAITING);
        assertThat(turnCallCount(matchId)).isEqualTo(4);
        assertThat(events.stream(MatchStarted.class)).isEmpty();
    }

    @Test
    void concurrentCallInitiationsSharingCourtReserveItForOnlyOneMatch() throws Exception {
        RuntimeFixture fixture = createFixture(1, 8);
        List<UUID> firstParticipants = fixture.participantIds().subList(0, 4);
        List<UUID> secondParticipants = fixture.participantIds().subList(4, 8);
        UUID courtId = fixture.courtIds().getFirst();
        UUID firstMatchId = createMatch(fixture.sessionId(), courtId, firstParticipants, false);
        UUID secondMatchId = createMatch(fixture.sessionId(), courtId, secondParticipants, true);

        List<Integer> statuses = runConcurrently(
                () -> startStatus(firstMatchId),
                () -> startStatus(secondMatchId)
        );

        assertOneOkAndOneConflict(statuses);
        assertThat(match(firstMatchId).status()).isEqualTo(MatchStatus.CREATED);
        assertThat(match(secondMatchId).status()).isEqualTo(MatchStatus.CREATED);
        assertThat(court(courtId).status()).isEqualTo(SessionCourtStatus.AVAILABLE);
        assertThat(List.of(turnCallCount(firstMatchId), turnCallCount(secondMatchId)))
                .containsExactlyInAnyOrder(4, 0);
        assertParticipantStatuses(fixture.participantIds(), ParticipantStatus.WAITING);
    }

    @Test
    void concurrentCallInitiationsSharingParticipantReserveItForOnlyOneMatch() throws Exception {
        RuntimeFixture fixture = createFixture(2, 7);
        UUID sharedParticipant = fixture.participantIds().getFirst();
        List<UUID> firstParticipants = List.of(
                sharedParticipant,
                fixture.participantIds().get(1),
                fixture.participantIds().get(2),
                fixture.participantIds().get(3)
        );
        List<UUID> secondParticipants = List.of(
                sharedParticipant,
                fixture.participantIds().get(4),
                fixture.participantIds().get(5),
                fixture.participantIds().get(6)
        );
        UUID firstMatchId = createMatch(fixture.sessionId(), fixture.courtIds().get(0), firstParticipants, false);
        UUID secondMatchId = createMatch(fixture.sessionId(), fixture.courtIds().get(1), secondParticipants, true);

        List<Integer> statuses = runConcurrently(
                () -> startStatus(firstMatchId),
                () -> startStatus(secondMatchId)
        );

        assertOneOkAndOneConflict(statuses);
        assertThat(match(firstMatchId).status()).isEqualTo(MatchStatus.CREATED);
        assertThat(match(secondMatchId).status()).isEqualTo(MatchStatus.CREATED);
        assertThat(participant(sharedParticipant).status()).isEqualTo(ParticipantStatus.WAITING);
        assertThat(List.of(turnCallCount(firstMatchId), turnCallCount(secondMatchId)))
                .containsExactlyInAnyOrder(4, 0);
        assertThat(court(fixture.courtIds().get(0)).status()).isEqualTo(SessionCourtStatus.AVAILABLE);
        assertThat(court(fixture.courtIds().get(1)).status()).isEqualTo(SessionCourtStatus.AVAILABLE);
    }

    @Test
    void pauseVersusCallInitiationNeverStartsMatchWithPausedParticipant() throws Exception {
        RuntimeFixture fixture = createFixture(1, 4);
        UUID matchId = createMatchFor(fixture, 0, fixture.participantIds());
        UUID participantId = fixture.participantIds().getFirst();

        runConcurrently(
                () -> startStatus(matchId),
                () -> pauseStatus(fixture.sessionId(), participantId)
        );

        assertThat(match(matchId).status()).isEqualTo(MatchStatus.CREATED);
        assertThat(court(fixture.courtIds().getFirst()).status()).isEqualTo(SessionCourtStatus.AVAILABLE);
        assertThat(events.stream(MatchStarted.class)).isEmpty();
        assertThat(participant(participantId).status())
                .isIn(ParticipantStatus.WAITING, ParticipantStatus.PAUSED);
    }

    @Test
    void replacementDuringCallingCancelsOldCallAndRequiresReplacementAcknowledgement() throws Exception {
        RuntimeFixture fixture = createFixture(1, 5);
        List<UUID> starters = fixture.participantIds().subList(0, 4);
        UUID replacedParticipantId = starters.getFirst();
        UUID replacementParticipantId = fixture.participantIds().getLast();
        UUID matchId = createMatchFor(fixture, 0, starters);

        start(matchId).andExpect(status().isOk());
        acknowledge(matchId, starters.get(1));
        acknowledge(matchId, starters.get(2));
        acknowledge(matchId, starters.get(3));

        mockMvc.perform(post(
                        "/api/matches/{matchId}/participants/{participantId}/replace",
                        matchId,
                        replacedParticipantId
                )
                .contentType(org.springframework.http.MediaType.APPLICATION_JSON)
                .content("{\"replacementSessionParticipantId\":\""
                        + replacementParticipantId + "\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("CREATED"));

        assertThat(match(matchId).status()).isEqualTo(MatchStatus.CREATED);
        assertThat(turnCallCount(matchId)).isEqualTo(5);
        assertThat(jdbc.queryForObject("""
                SELECT count(*) FROM sports_private.turn_calls
                WHERE match_id = ? AND cancelled_at IS NULL
                """, Integer.class, matchId)).isEqualTo(4);
        assertThat(jdbc.queryForObject("""
                SELECT count(*) FROM sports_private.turn_calls
                WHERE match_id = ? AND session_participant_id = ? AND cancelled_at IS NOT NULL
                """, Integer.class, matchId, replacedParticipantId)).isEqualTo(1);

        acknowledge(matchId, replacementParticipantId);
        assertThat(match(matchId).status()).isEqualTo(MatchStatus.PLAYING);
        assertThat(court(fixture.courtIds().getFirst()).status()).isEqualTo(SessionCourtStatus.PLAYING);
    }

    @Test
    void v18ReplacementBackToHistoricalParticipantFailsClosedWithoutLosingCurrentCall() throws Exception {
        RuntimeFixture fixture = createFixture(1, 5);
        List<UUID> starters = fixture.participantIds().subList(0, 4);
        UUID a = starters.getFirst();
        UUID b = fixture.participantIds().getLast();
        UUID matchId = createMatchFor(fixture, 0, starters);
        start(matchId).andExpect(status().isOk());
        UUID oldCall = turnCallId(matchId, a);
        acknowledge(matchId, a);
        mockMvc.perform(post("/api/matches/{matchId}/participants/{participantId}/replace", matchId, a)
                .contentType(org.springframework.http.MediaType.APPLICATION_JSON)
                .content("{\"replacementSessionParticipantId\":\"" + b + "\"}"))
                .andExpect(status().isOk());
        UUID bCall = turnCallId(matchId, b);
        mockMvc.perform(post("/api/matches/{matchId}/participants/{participantId}/replace", matchId, b)
                .contentType(org.springframework.http.MediaType.APPLICATION_JSON)
                .content("{\"replacementSessionParticipantId\":\"" + a + "\"}"))
                .andExpect(status().isConflict());
        assertThat(composition(matchId).stream().map(MatchParticipant::sessionParticipantId)).contains(b).doesNotContain(a);
        assertThat(turnCalls.listForSession(fixture.sessionId()).stream().map(TurnCall::id)).contains(bCall).doesNotContain(oldCall);
        assertThat(turnCallCount(matchId)).isEqualTo(5);
        assertThat(match(matchId).status()).isEqualTo(MatchStatus.CREATED);
    }

    @Test
    void hostCanReplaceMissingPlayerInPlayingMatchAndRotateTurnCall() throws Exception {
        RuntimeFixture fixture = createFixture(1, 5);
        List<UUID> starters = fixture.participantIds().subList(0, 4);
        UUID replacedParticipantId = starters.getFirst();
        UUID replacementParticipantId = fixture.participantIds().getLast();
        UUID matchId = createMatchFor(fixture, 0, starters);

        start(matchId).andExpect(status().isOk());
        acknowledgeAll(matchId, starters);
        assertThat(match(matchId).status()).isEqualTo(MatchStatus.PLAYING);

        mockMvc.perform(post(
                        "/api/matches/{matchId}/participants/{participantId}/replace",
                        matchId,
                        replacedParticipantId
                )
                .contentType(org.springframework.http.MediaType.APPLICATION_JSON)
                .content("{\"replacementSessionParticipantId\":\""
                        + replacementParticipantId + "\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("PLAYING"))
                .andExpect(jsonPath("$.participants.length()").value(4));

        assertThat(participant(replacedParticipantId).status())
                .isEqualTo(ParticipantStatus.WAITING);
        assertThat(participant(replacementParticipantId).status())
                .isEqualTo(ParticipantStatus.PLAYING);

        List<UUID> updatedParticipants = composition(matchId).stream()
                .map(MatchParticipant::sessionParticipantId)
                .toList();
        assertThat(updatedParticipants).contains(replacementParticipantId).doesNotContain(replacedParticipantId);
        assertThat(events.stream(MatchParticipantReplaced.class)).hasSize(1);

        List<TurnCall> activeCalls = turnCalls.listForSession(fixture.sessionId());
        assertThat(activeCalls).hasSize(4);
        assertThat(activeCalls).extracting(TurnCall::sessionParticipantId)
                .contains(replacementParticipantId).doesNotContain(replacedParticipantId);
    }

    private UUID turnCallId(UUID matchId, UUID participantId) {
        return jdbc.queryForObject("""
                SELECT id FROM sports_private.turn_calls
                WHERE match_id = ? AND session_participant_id = ? AND cancelled_at IS NULL
                """, UUID.class, matchId, participantId);
    }

    private void acknowledge(UUID matchId, UUID participantId) throws Exception {
        UUID token = sessionParticipantRepository.findById(participantId)
                .orElseThrow().getPersonalAccessToken();
        UUID callId = turnCallId(matchId, participantId);
        mockMvc.perform(post(
                "/api/player-session-access/{token}/turn-calls/{callId}/ack",
                token, callId
        )).andExpect(status().isOk());
    }

    private int acknowledgeStatus(UUID matchId, UUID participantId) {
        try {
            UUID token = sessionParticipantRepository.findById(participantId)
                    .orElseThrow().getPersonalAccessToken();
            UUID callId = turnCallId(matchId, participantId);
            return mockMvc.perform(post(
                    "/api/player-session-access/{token}/turn-calls/{callId}/ack",
                    token, callId
            )).andReturn().getResponse().getStatus();
        } catch (Exception exception) {
            throw new AssertionError(exception);
        }
    }

    private void acknowledgeAll(UUID matchId, List<UUID> participantIds) throws Exception {
        for (UUID participantId : participantIds) {
            acknowledge(matchId, participantId);
        }
    }

    private void assertParticipantConflict(ParticipantStatus staleStatus)
            throws Exception {
        RuntimeFixture fixture = createFixture(1, 4);
        UUID matchId = createMatchFor(fixture, 0, fixture.participantIds());
        UUID staleParticipant = fixture.participantIds().getLast();
        moveParticipantTo(staleParticipant, staleStatus);

        start(matchId).andExpect(status().isConflict());

        assertThat(match(matchId).status()).isEqualTo(MatchStatus.CREATED);
        assertThat(court(fixture.courtIds().getFirst()).status())
                .isEqualTo(SessionCourtStatus.AVAILABLE);
        assertParticipantStatuses(
                fixture.participantIds().subList(0, 3),
                ParticipantStatus.WAITING
        );
        assertThat(participant(staleParticipant).status()).isEqualTo(staleStatus);
    }

    private void assertMatchAndResourcesUnchanged(
            UUID matchId,
            RuntimeFixture fixture,
            ParticipantStatus participantStatus
    ) {
        assertThat(match(matchId).status()).isEqualTo(MatchStatus.CREATED);
        assertThat(court(fixture.courtIds().getFirst()).status())
                .isEqualTo(SessionCourtStatus.AVAILABLE);
        assertParticipantStatuses(fixture.participantIds(), participantStatus);
    }

    private void assertResourcesAvailable(
            UUID courtId,
            List<UUID> participantIds
    ) {
        assertThat(court(courtId).status()).isEqualTo(SessionCourtStatus.AVAILABLE);
        assertParticipantStatuses(participantIds, ParticipantStatus.WAITING);
    }

    private void assertWinnerAndLoserResources(
            UUID firstMatchId,
            List<UUID> firstParticipants,
            UUID secondMatchId,
            List<UUID> secondParticipants
    ) {
        MatchStatus firstStatus = match(firstMatchId).status();
        MatchStatus secondStatus = match(secondMatchId).status();
        assertThat(List.of(firstStatus, secondStatus))
                .containsExactlyInAnyOrder(MatchStatus.PLAYING, MatchStatus.CREATED);

        List<UUID> winningParticipants = firstStatus == MatchStatus.PLAYING
                ? firstParticipants
                : secondParticipants;
        List<UUID> losingParticipants = firstStatus == MatchStatus.CREATED
                ? firstParticipants
                : secondParticipants;

        assertParticipantStatuses(winningParticipants, ParticipantStatus.PLAYING);
        losingParticipants.stream()
                .filter(participantId -> !winningParticipants.contains(participantId))
                .forEach(participantId -> assertThat(participant(participantId).status())
                        .isEqualTo(ParticipantStatus.WAITING));
    }

    private void assertParticipantStatuses(
            List<UUID> participantIds,
            ParticipantStatus expectedStatus
    ) {
        participantIds.forEach(participantId -> assertThat(
                participant(participantId).status()
        ).isEqualTo(expectedStatus));
    }

    private void assertOneOkAndOneConflict(List<Integer> statuses) {
        assertThat(statuses).containsExactlyInAnyOrder(
                HttpStatus.OK.value(),
                HttpStatus.CONFLICT.value()
        );
    }

    private List<Integer> runConcurrently(
            ThrowingStatusAction first,
            ThrowingStatusAction second
    ) throws Exception {
        CountDownLatch ready = new CountDownLatch(2);
        CountDownLatch startGate = new CountDownLatch(1);
        ExecutorService executor = Executors.newFixedThreadPool(2);

        try {
            Future<Integer> firstFuture = executor.submit(
                    () -> runAfterGate(first, ready, startGate)
            );
            Future<Integer> secondFuture = executor.submit(
                    () -> runAfterGate(second, ready, startGate)
            );

            assertThat(ready.await(5, TimeUnit.SECONDS)).isTrue();
            startGate.countDown();

            return List.of(
                    firstFuture.get(15, TimeUnit.SECONDS),
                    secondFuture.get(15, TimeUnit.SECONDS)
            );
        } finally {
            executor.shutdownNow();
        }
    }

    private int runAfterGate(
            ThrowingStatusAction action,
            CountDownLatch ready,
            CountDownLatch startGate
    ) throws Exception {
        ready.countDown();
        if (!startGate.await(5, TimeUnit.SECONDS)) {
            throw new IllegalStateException("Concurrent start gate timed out");
        }
        return action.execute();
    }

    private List<TurnCall> claimAfterGate(CountDownLatch ready, CountDownLatch startGate) throws Exception {
        ready.countDown();
        if (!startGate.await(5, TimeUnit.SECONDS)) {
            throw new IllegalStateException("Concurrent claim gate timed out");
        }
        return turnCalls.claimDue();
    }

    private int startStatus(UUID matchId) throws Exception {
        return start(matchId).andReturn().getResponse().getStatus();
    }

    private int pauseStatus(UUID sessionId, UUID participantId) throws Exception {
        return mockMvc.perform(post(
                        "/api/sessions/{sessionId}/participants/{participantId}/pause",
                        sessionId,
                        participantId
                ))
                .andReturn()
                .getResponse()
                .getStatus();
    }

    private org.springframework.test.web.servlet.ResultActions start(UUID matchId)
            throws Exception {
        return mockMvc.perform(post("/api/matches/{matchId}/start", matchId));
    }

    private RuntimeFixture createRelatedFixture(RuntimeFixture original, boolean sameCourt, boolean samePlayers) {
        Instant now = Instant.now().minusSeconds(60);
        UUID venueId = sessionRepository.findById(original.sessionId()).orElseThrow().toDomain().venueId();
        Session session = Session.create(venueId, "Related fixture", SportCode.BADMINTON,
                MatchFormat.DOUBLES, now.plus(1, ChronoUnit.HOURS), now.plus(3, ChronoUnit.HOURS), now)
                .start(now.plusSeconds(1));
        UUID sessionId = sessionRepository.saveAndFlush(SessionEntity.from(session)).getId();
        UUID physicalCourtId = sameCourt
                ? court(original.courtIds().getFirst()).courtId()
                : courtRepository.saveAndFlush(CourtEntity.from(Court.create(venueId,
                    "Related " + UUID.randomUUID(), SportCode.BADMINTON, true, now))).getId();
        UUID sessionCourtId = sessionCourtRepository.saveAndFlush(SessionCourtEntity.from(
                SessionCourt.allocate(sessionId, physicalCourtId, now.plusSeconds(2)))).getId();
        List<UUID> participants = new ArrayList<>();
        for (int index = 0; index < 4; index++) {
            UUID playerId = samePlayers ? participant(original.participantIds().get(index)).playerId()
                    : playerRepository.saveAndFlush(PlayerEntity.from(Player.create("Related " + UUID.randomUUID(), now))).getId();
            SessionParticipant waiting = SessionParticipant.register(sessionId, playerId,
                    index + 1, UUID.randomUUID(), now).checkIn(now.plusSeconds(2));
            participants.add(sessionParticipantRepository.saveAndFlush(SessionParticipantEntity.from(waiting)).getId());
        }
        return new RuntimeFixture(sessionId, List.of(sessionCourtId), participants);
    }

    private RuntimeFixture createFixture(int courtCount, int participantCount) {
        // Session start and check-in are historical; API clock must not precede fixture timestamps.
        Instant now = Instant.now().minusSeconds(60);
        Venue venue = Venue.create("Venue " + UUID.randomUUID(), null, true, now);
        UUID venueId = venueRepository
                .saveAndFlush(VenueEntity.from(venue))
                .getId();

        Session session = Session.create(
                venueId,
                "Start Match Session",
                SportCode.BADMINTON,
                MatchFormat.DOUBLES,
                now.plus(1, ChronoUnit.HOURS),
                now.plus(3, ChronoUnit.HOURS),
                now
        ).start(now.plusSeconds(1));
        UUID sessionId = sessionRepository
                .saveAndFlush(SessionEntity.from(session))
                .getId();

        List<UUID> sessionCourtIds = new ArrayList<>();
        for (int index = 0; index < courtCount; index++) {
            Court court = Court.create(
                    venueId,
                    "Court " + UUID.randomUUID(),
                    SportCode.BADMINTON,
                    true,
                    now
            );
            UUID courtId = courtRepository
                    .saveAndFlush(CourtEntity.from(court))
                    .getId();
            SessionCourt sessionCourt = SessionCourt.allocate(
                    sessionId,
                    courtId,
                    now.plusSeconds(2)
            );
            sessionCourtIds.add(sessionCourtRepository
                    .saveAndFlush(SessionCourtEntity.from(sessionCourt))
                    .getId());
        }

        List<UUID> participantIds = new ArrayList<>();
        for (int index = 0; index < participantCount; index++) {
            Player player = Player.create("Player " + UUID.randomUUID(), now);
            UUID playerId = playerRepository
                    .saveAndFlush(PlayerEntity.from(player))
                    .getId();
            SessionParticipant waiting = SessionParticipant.register(
                    sessionId,
                    playerId,
                    index + 1,
                    UUID.randomUUID(),
                    now
            ).checkIn(now.plusSeconds(2));
            participantIds.add(sessionParticipantRepository
                    .saveAndFlush(SessionParticipantEntity.from(waiting))
                    .getId());
        }

        return new RuntimeFixture(sessionId, sessionCourtIds, participantIds);
    }

    private UUID createMatchFor(
            RuntimeFixture fixture,
            int courtIndex,
            List<UUID> participantIds
    ) {
        return createMatch(
                fixture.sessionId(),
                fixture.courtIds().get(courtIndex),
                participantIds,
                false
        );
    }

    private UUID createMatch(
            UUID sessionId,
            UUID sessionCourtId,
            List<UUID> participantIds,
            boolean reversePersistenceOrder
    ) {
        Match match = Match.create(
                sessionId,
                sessionCourtId,
                MatchSource.MANUAL,
                Instant.now()
        );
        matchRepository.saveAndFlush(MatchEntity.from(match));

        List<MatchParticipantEntity> assignments = new ArrayList<>(List.of(
                participantEntity(match.id(), participantIds.get(0), TeamSide.A, 1),
                participantEntity(match.id(), participantIds.get(1), TeamSide.A, 2),
                participantEntity(match.id(), participantIds.get(2), TeamSide.B, 1),
                participantEntity(match.id(), participantIds.get(3), TeamSide.B, 2)
        ));
        if (reversePersistenceOrder) {
            Collections.reverse(assignments);
        }
        matchParticipantRepository.saveAllAndFlush(assignments);

        return match.id();
    }

    private MatchParticipantEntity participantEntity(
            UUID matchId,
            UUID participantId,
            TeamSide teamSide,
            int teamSlot
    ) {
        return MatchParticipantEntity.from(MatchParticipant.assign(
                matchId,
                participantId,
                teamSide,
                teamSlot
        ));
    }

    private void moveParticipantTo(
            UUID participantId,
            ParticipantStatus targetStatus
    ) {
        SessionParticipantEntity entity = sessionParticipantRepository
                .findById(participantId)
                .orElseThrow();
        SessionParticipant waiting = entity.toDomain();
        SessionParticipant updated = switch (targetStatus) {
            case PAUSED -> waiting.pause(transitionTime());
            case LEFT -> waiting.leave(transitionTime());
            case PLAYING -> waiting.startMatch(transitionTime());
            default -> throw new IllegalArgumentException(
                    "Unsupported stale participant status: " + targetStatus
            );
        };
        entity.applyRuntimeState(updated);
        sessionParticipantRepository.saveAndFlush(entity);
    }

    private void updateMatch(UUID matchId, Match updated) {
        MatchEntity entity = matchRepository.findById(matchId).orElseThrow();
        entity.applyRuntimeState(updated);
        matchRepository.saveAndFlush(entity);
    }

    private Match match(UUID matchId) {
        return matchRepository.findById(matchId).orElseThrow().toDomain();
    }

    private SessionCourt court(UUID sessionCourtId) {
        return sessionCourtRepository.findById(sessionCourtId)
                .orElseThrow()
                .toDomain();
    }

    private SessionParticipant participant(UUID participantId) {
        return sessionParticipantRepository.findById(participantId)
                .orElseThrow()
                .toDomain();
    }

    private List<MatchParticipant> composition(UUID matchId) {
        return matchParticipantRepository
                .findAllByMatchIdOrderByTeamSideAscTeamSlotAsc(matchId)
                .stream()
                .map(MatchParticipantEntity::toDomain)
                .toList();
    }

    private Instant transitionTime() {
        return Instant.now().plusSeconds(60);
    }

    @FunctionalInterface
    private interface ThrowingStatusAction {
        int execute() throws Exception;
    }

    private record RuntimeFixture(
            UUID sessionId,
            List<UUID> courtIds,
            List<UUID> participantIds
    ) {
        private RuntimeFixture {
            courtIds = List.copyOf(courtIds);
            participantIds = List.copyOf(participantIds);
        }
    }
}
