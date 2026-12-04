package com.sportssession.platform.support;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import java.util.UUID;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

public final class CallingMatchTestSupport {
    private CallingMatchTestSupport() {}

    public static void acknowledgeAll(MockMvc mvc, JdbcTemplate jdbc, UUID matchId) throws Exception {
        var calls = jdbc.query("""
                SELECT tc.id, sp.personal_access_token
                FROM sports_private.turn_calls tc
                JOIN public.session_participants sp ON sp.id = tc.session_participant_id
                WHERE tc.match_id = ? AND tc.cancelled_at IS NULL
                ORDER BY tc.id
                """, (rs, row) -> new Call(rs.getObject("id", UUID.class),
                rs.getObject("personal_access_token", UUID.class)), matchId);
        assertThat(calls).hasSize(4);
        assertThat(jdbc.queryForObject("SELECT status FROM public.matches WHERE id = ?", String.class, matchId)).isEqualTo("CREATED");
        for (int i = 0; i < calls.size(); i++) {
            Call call = calls.get(i);
            mvc.perform(post("/api/player-session-access/{token}/turn-calls/{callId}/ack",
                    call.token(), call.id())).andExpect(status().isOk());
            assertThat(jdbc.queryForObject("SELECT status FROM public.matches WHERE id = ?", String.class, matchId))
                    .isEqualTo(i == 3 ? "PLAYING" : "CREATED");
        }
    }

    private record Call(UUID id, UUID token) {}
}
