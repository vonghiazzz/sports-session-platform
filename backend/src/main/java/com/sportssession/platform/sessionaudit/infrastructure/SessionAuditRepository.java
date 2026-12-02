package com.sportssession.platform.sessionaudit.infrastructure;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.sportssession.platform.sessionaudit.domain.SessionAuditEvent;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.List;
import java.util.UUID;

@Repository
public class SessionAuditRepository {

    private final JdbcTemplate jdbc;
    private final ObjectMapper objectMapper;

    public SessionAuditRepository(JdbcTemplate jdbc, ObjectMapper objectMapper) {
        this.jdbc = jdbc;
        this.objectMapper = objectMapper;
    }

    public List<SessionAuditEvent> findRecent(UUID sessionId, int limit) {
        return jdbc.query(
                """
                SELECT id, session_id, action, entity_type, entity_id,
                       actor_type, actor_ref,
                       before_state::text AS before_state,
                       after_state::text AS after_state,
                       occurred_at
                FROM session_audit_events
                WHERE session_id = ?
                ORDER BY occurred_at DESC, id DESC
                LIMIT ?
                """,
                (rs, rowNum) -> map(rs),
                sessionId,
                limit
        );
    }

    private SessionAuditEvent map(ResultSet rs) throws SQLException {
        return new SessionAuditEvent(
                rs.getObject("id", UUID.class),
                rs.getObject("session_id", UUID.class),
                rs.getString("action"),
                rs.getString("entity_type"),
                rs.getObject("entity_id", UUID.class),
                rs.getString("actor_type"),
                rs.getString("actor_ref"),
                parseJson(rs.getString("before_state")),
                parseJson(rs.getString("after_state")),
                rs.getTimestamp("occurred_at").toInstant()
        );
    }

    private JsonNode parseJson(String value) {
        if (value == null) {
            return null;
        }
        try {
            return objectMapper.readTree(value);
        } catch (JsonProcessingException error) {
            throw new IllegalStateException("Stored Session audit JSON is invalid", error);
        }
    }
}
