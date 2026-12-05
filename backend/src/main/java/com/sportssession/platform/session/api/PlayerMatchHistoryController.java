package com.sportssession.platform.session.api;

import com.sportssession.platform.session.application.PlayerMatchHistoryService;
import com.sportssession.platform.session.domain.PlayerSessionAccessNotFoundException;
import org.springframework.http.ResponseEntity;
import org.springframework.util.MultiValueMap;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

@RestController
public class PlayerMatchHistoryController {
    private final PlayerMatchHistoryService history;

    public PlayerMatchHistoryController(PlayerMatchHistoryService history) {
        this.history = history;
    }

    @GetMapping("/api/player-session-access/{token}/match-history")
    public ResponseEntity<?> get(@PathVariable("token") String token,
                                 @RequestParam MultiValueMap<String, String> params) {
        UUID capability;
        int page;
        int size;
        try {
            capability = UUID.fromString(token);
            if (!capability.toString().equalsIgnoreCase(token)
                    || !Set.of("page", "size").containsAll(params.keySet())) {
                return error(400, "Invalid history request");
            }
            page = number(params, "page", 0);
            size = number(params, "size", 10);
            if (page < 0 || size < 1 || size > 50 || (long) page * size > 10_000) {
                return error(400, "Invalid history pagination");
            }
        } catch (IllegalArgumentException exception) {
            return error(400, "Invalid history request");
        }
        try {
            return ResponseEntity.ok().header("Cache-Control", "private, no-store")
                    .body(history.get(capability, page, size));
        } catch (PlayerSessionAccessNotFoundException exception) {
            return error(404, "Player Session access was not found");
        } catch (RuntimeException exception) {
            return error(500, "Player match history is unavailable");
        }
    }

    private static int number(MultiValueMap<String, String> params, String key, int fallback) {
        if (!params.containsKey(key)) return fallback;
        var values = params.get(key);
        if (values == null || values.size() != 1 || !values.getFirst().matches("[0-9]+")) {
            throw new IllegalArgumentException("Invalid pagination");
        }
        return Integer.parseInt(values.getFirst());
    }

    private static ResponseEntity<Map<String, Object>> error(int status, String message) {
        return ResponseEntity.status(status).header("Cache-Control", "private, no-store")
                .body(Map.of("status", status, "message", message));
    }
}
