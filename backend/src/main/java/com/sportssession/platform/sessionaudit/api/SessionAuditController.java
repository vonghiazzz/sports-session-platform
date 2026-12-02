package com.sportssession.platform.sessionaudit.api;

import com.sportssession.platform.sessionaudit.application.SessionAuditService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/sessions/{sessionId}/audit-events")
public class SessionAuditController {

    private final SessionAuditService service;

    public SessionAuditController(SessionAuditService service) {
        this.service = service;
    }

    @GetMapping
    public List<SessionAuditEventResponse> list(
            @PathVariable UUID sessionId,
            @RequestParam(required = false) Integer limit
    ) {
        return service.listRecent(sessionId, limit).stream()
                .map(SessionAuditEventResponse::from)
                .toList();
    }
}
