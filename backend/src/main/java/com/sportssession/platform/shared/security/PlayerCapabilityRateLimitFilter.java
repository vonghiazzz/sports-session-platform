package com.sportssession.platform.shared.security;

import io.micrometer.core.instrument.Counter;
import io.micrometer.core.instrument.MeterRegistry;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Clock;
import java.util.HexFormat;
import java.util.Locale;
import java.util.Optional;
import java.util.UUID;

@Component
@Order(Ordered.HIGHEST_PRECEDENCE + 30)
public class PlayerCapabilityRateLimitFilter extends OncePerRequestFilter {
    static final String PLAYER_ACCESS_PREFIX = "/api/player-session-access/";
    private static final String SANITIZED_PATH = "/api/player-session-access/{token}";

    private final boolean enabled;
    private final boolean trustForwardedFor;
    private final int clientPerMinute;
    private final int readPerMinute;
    private final int mutationPerMinute;
    private final int ssePerMinute;
    private final FixedWindowRateLimiter limiter;
    private final Counter readRejected;
    private final Counter mutationRejected;
    private final Counter sseRejected;
    private final Counter clientRejected;
    private final Counter capacityRejected;

    @Autowired
    public PlayerCapabilityRateLimitFilter(
            Optional<MeterRegistry> registry,
            @Value("${app.security.player-capability-rate-limit.enabled:true}") boolean enabled,
            @Value("${app.security.player-capability-rate-limit.trust-forwarded-for:true}") boolean trustForwardedFor,
            @Value("${app.security.player-capability-rate-limit.client-per-minute:6000}") int clientPerMinute,
            @Value("${app.security.player-capability-rate-limit.read-per-minute:240}") int readPerMinute,
            @Value("${app.security.player-capability-rate-limit.mutation-per-minute:60}") int mutationPerMinute,
            @Value("${app.security.player-capability-rate-limit.sse-per-minute:30}") int ssePerMinute,
            @Value("${app.security.player-capability-rate-limit.max-keys:20000}") int maxKeys
    ) {
        this(registry.orElse(null), enabled, trustForwardedFor, clientPerMinute, readPerMinute,
                mutationPerMinute, ssePerMinute, maxKeys, Clock.systemUTC());
    }

    PlayerCapabilityRateLimitFilter(
            MeterRegistry registry,
            boolean enabled,
            boolean trustForwardedFor,
            int clientPerMinute,
            int readPerMinute,
            int mutationPerMinute,
            int ssePerMinute,
            int maxKeys,
            Clock clock
    ) {
        this.enabled = enabled;
        this.trustForwardedFor = trustForwardedFor;
        this.clientPerMinute = positive(clientPerMinute, "clientPerMinute");
        this.readPerMinute = positive(readPerMinute, "readPerMinute");
        this.mutationPerMinute = positive(mutationPerMinute, "mutationPerMinute");
        this.ssePerMinute = positive(ssePerMinute, "ssePerMinute");
        this.limiter = new FixedWindowRateLimiter(clock, maxKeys);
        this.readRejected = counter(registry, "read");
        this.mutationRejected = counter(registry, "mutation");
        this.sseRejected = counter(registry, "sse");
        this.clientRejected = counter(registry, "client");
        this.capacityRejected = counter(registry, "capacity");
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        return !enabled
                || "OPTIONS".equalsIgnoreCase(request.getMethod())
                || !request.getRequestURI().startsWith(PLAYER_ACCESS_PREFIX);
    }

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain
    ) throws ServletException, IOException {
        String clientFingerprint = fingerprint(resolveClientIdentity(request));
        FixedWindowRateLimiter.Decision clientDecision =
                limiter.tryAcquire("client:" + clientFingerprint, clientPerMinute);
        if (!clientDecision.allowed()) {
            reject(response, clientDecision, clientRejected);
            return;
        }

        UUID token = extractToken(request.getRequestURI());
        if (token != null) {
            Bucket bucket = bucket(request);
            FixedWindowRateLimiter.Decision tokenDecision = limiter.tryAcquire(
                    "token:" + fingerprint(token.toString()) + ":" + bucket.name(),
                    limit(bucket)
            );
            if (!tokenDecision.allowed()) {
                reject(response, tokenDecision, rejectedCounter(bucket));
                return;
            }
        }
        filterChain.doFilter(request, response);
    }

    private void reject(
            HttpServletResponse response,
            FixedWindowRateLimiter.Decision decision,
            Counter rejectedCounter
    ) throws IOException {
        increment(rejectedCounter);
        if (decision.capacityRejected()) increment(capacityRejected);
        response.setStatus(429);
        response.setHeader("Retry-After", Integer.toString(decision.retryAfterSeconds()));
        response.setContentType("application/json");
        response.setCharacterEncoding(StandardCharsets.UTF_8.name());
        response.getWriter().write(
                "{\"status\":429,\"error\":\"Too Many Requests\","
                        + "\"message\":\"Request rate limit exceeded\","
                        + "\"path\":\"" + SANITIZED_PATH + "\"}"
        );
    }

    private Bucket bucket(HttpServletRequest request) {
        if ("GET".equalsIgnoreCase(request.getMethod())
                && request.getRequestURI().endsWith("/events")) return Bucket.SSE;
        if (isMutation(request.getMethod())) return Bucket.MUTATION;
        return Bucket.READ;
    }

    private int limit(Bucket bucket) {
        return switch (bucket) {
            case READ -> readPerMinute;
            case MUTATION -> mutationPerMinute;
            case SSE -> ssePerMinute;
        };
    }

    private Counter rejectedCounter(Bucket bucket) {
        return switch (bucket) {
            case READ -> readRejected;
            case MUTATION -> mutationRejected;
            case SSE -> sseRejected;
        };
    }

    private String resolveClientIdentity(HttpServletRequest request) {
        if (trustForwardedFor) {
            String forwardedFor = request.getHeader("X-Forwarded-For");
            if (forwardedFor != null && !forwardedFor.isBlank()) {
                String[] values = forwardedFor.split(",");
                for (String value : values) {
                    String candidate = value.trim();
                    if (!candidate.isEmpty()) return candidate;
                }
            }
        }
        String remoteAddress = request.getRemoteAddr();
        return remoteAddress == null || remoteAddress.isBlank() ? "unknown" : remoteAddress;
    }

    private static UUID extractToken(String uri) {
        String remainder = uri.substring(PLAYER_ACCESS_PREFIX.length());
        int slash = remainder.indexOf('/');
        String tokenValue = slash >= 0 ? remainder.substring(0, slash) : remainder;
        if (tokenValue.isBlank()) return null;
        try {
            return UUID.fromString(tokenValue);
        } catch (IllegalArgumentException ignored) {
            return null;
        }
    }

    private static boolean isMutation(String method) {
        String normalized = method.toUpperCase(Locale.ROOT);
        return "POST".equals(normalized) || "PUT".equals(normalized)
                || "PATCH".equals(normalized) || "DELETE".equals(normalized);
    }

    private static String fingerprint(String value) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            return HexFormat.of().formatHex(digest.digest(value.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException exception) {
            throw new IllegalStateException("SHA-256 unavailable", exception);
        }
    }

    private static int positive(int value, String name) {
        if (value < 1) throw new IllegalArgumentException(name + " must be positive");
        return value;
    }

    private static Counter counter(MeterRegistry registry, String bucket) {
        if (registry == null) {
            return null;
        }
        return Counter.builder("sports.security.rate_limit.rejected")
                .tag("bucket", bucket)
                .description("Rejected Player capability requests")
                .register(registry);
    }

    private static void increment(Counter counter) {
        if (counter != null) {
            counter.increment();
        }
    }

    private enum Bucket { READ, MUTATION, SSE }
}
