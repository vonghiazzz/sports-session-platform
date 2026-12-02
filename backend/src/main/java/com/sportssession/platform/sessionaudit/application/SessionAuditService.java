package com.sportssession.platform.sessionaudit.application;

import com.sportssession.platform.session.domain.SessionNotFoundException;
import com.sportssession.platform.session.infrastructure.SessionRepository;
import com.sportssession.platform.sessionaudit.domain.SessionAuditEvent;
import com.sportssession.platform.sessionaudit.infrastructure.SessionAuditRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.UUID;

@Service
public class SessionAuditService {

    public static final int DEFAULT_LIMIT = 100;
    public static final int MAX_LIMIT = 200;

    private final SessionAuditRepository auditRepository;
    private final SessionRepository sessionRepository;

    public SessionAuditService(
            SessionAuditRepository auditRepository,
            SessionRepository sessionRepository
    ) {
        this.auditRepository = auditRepository;
        this.sessionRepository = sessionRepository;
    }

    @Transactional(readOnly = true)
    public List<SessionAuditEvent> listRecent(UUID sessionId, Integer requestedLimit) {
        if (!sessionRepository.existsById(sessionId)) {
            throw new SessionNotFoundException(sessionId);
        }
        int limit = requestedLimit == null ? DEFAULT_LIMIT : requestedLimit;
        if (limit < 1 || limit > MAX_LIMIT) {
            throw new IllegalArgumentException(
                    "Audit limit must be between 1 and " + MAX_LIMIT
            );
        }
        return auditRepository.findRecent(sessionId, limit);
    }
}
