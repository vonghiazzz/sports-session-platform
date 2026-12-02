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
import java.util.Optional;

@Component
@Order(Ordered.HIGHEST_PRECEDENCE + 31)
public class FrontendRuntimeErrorRateLimitFilter extends OncePerRequestFilter {
    static final String PATH = "/api/observability/frontend-errors";

    private final boolean enabled;
    private final boolean trustForwardedFor;
    private final int clientPerMinute;
    private final FixedWindowRateLimiter limiter;
    private final Counter rejected;
    private final Counter capacityRejected;

    @Autowired
    public FrontendRuntimeErrorRateLimitFilter(
            Optional<MeterRegistry> registry,
            @Value("${app.observability.frontend-errors.enabled:true}") boolean enabled,
            @Value("${app.observability.frontend-errors.rate-limit.trust-forwarded-for:true}")
            boolean trustForwardedFor,
            @Value("${app.observability.frontend-errors.rate-limit.client-per-minute:30}")
            int clientPerMinute,
            @Value("${app.observability.frontend-errors.rate-limit.max-keys:10000}") int maxKeys
    ) {
        this(registry.orElse(null), enabled, trustForwardedFor, clientPerMinute, maxKeys, Clock.systemUTC());
    }

    FrontendRuntimeErrorRateLimitFilter(
            MeterRegistry registry,
            boolean enabled,
            boolean trustForwardedFor,
            int clientPerMinute,
            int maxKeys,
            Clock clock
    ) {
        this.enabled = enabled;
        this.trustForwardedFor = trustForwardedFor;
        this.clientPerMinute = positive(clientPerMinute);
        this.limiter = new FixedWindowRateLimiter(clock, maxKeys);
        this.rejected = counter(registry, "frontend_error");
        this.capacityRejected = counter(registry, "frontend_error_capacity");
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        return !enabled
                || "OPTIONS".equalsIgnoreCase(request.getMethod())
                || !"POST".equalsIgnoreCase(request.getMethod())
                || !PATH.equals(request.getRequestURI());
    }

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain
    ) throws ServletException, IOException {
        String key = "frontend-error:" + fingerprint(resolveClientIdentity(request));
        FixedWindowRateLimiter.Decision decision = limiter.tryAcquire(key, clientPerMinute);
        if (!decision.allowed()) {
            increment(rejected);
            if (decision.capacityRejected()) increment(capacityRejected);
            response.setStatus(429);
            response.setHeader("Retry-After", Integer.toString(decision.retryAfterSeconds()));
            response.setContentType("application/json");
            response.setCharacterEncoding(StandardCharsets.UTF_8.name());
            response.getWriter().write(
                    "{\"status\":429,\"error\":\"Too Many Requests\","
                            + "\"message\":\"Request rate limit exceeded\","
                            + "\"path\":\"" + PATH + "\"}"
            );
            return;
        }
        filterChain.doFilter(request, response);
    }

    private String resolveClientIdentity(HttpServletRequest request) {
        if (trustForwardedFor) {
            String forwardedFor = request.getHeader("X-Forwarded-For");
            if (forwardedFor != null && !forwardedFor.isBlank()) {
                for (String value : forwardedFor.split(",")) {
                    String candidate = value.trim();
                    if (!candidate.isEmpty()) return candidate;
                }
            }
        }
        String remoteAddress = request.getRemoteAddr();
        return remoteAddress == null || remoteAddress.isBlank() ? "unknown" : remoteAddress;
    }

    private static String fingerprint(String value) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            return HexFormat.of().formatHex(digest.digest(value.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException exception) {
            throw new IllegalStateException("SHA-256 unavailable", exception);
        }
    }

    private static int positive(int value) {
        if (value < 1) throw new IllegalArgumentException("clientPerMinute must be positive");
        return value;
    }

    private static Counter counter(MeterRegistry registry, String bucket) {
        if (registry == null) return null;
        return Counter.builder("sports.security.rate_limit.rejected")
                .tag("bucket", bucket)
                .description("Rejected public telemetry requests")
                .register(registry);
    }

    private static void increment(Counter counter) {
        if (counter != null) counter.increment();
    }
}
