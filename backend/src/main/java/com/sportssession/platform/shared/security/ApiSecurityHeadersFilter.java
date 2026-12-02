package com.sportssession.platform.shared.security;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;

@Component
@Order(Ordered.HIGHEST_PRECEDENCE + 20)
public class ApiSecurityHeadersFilter extends OncePerRequestFilter {

    private static final String API_PREFIX = "/api/";
    private static final String PLAYER_ACCESS_PREFIX = "/api/player-session-access/";

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        return !request.getRequestURI().startsWith(API_PREFIX);
    }

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain
    ) throws ServletException, IOException {
        response.setHeader("X-Content-Type-Options", "nosniff");
        response.setHeader("X-Frame-Options", "DENY");
        response.setHeader("Referrer-Policy", "no-referrer");
        response.setHeader("X-XSS-Protection", "0");
        response.setHeader(
                "Content-Security-Policy",
                "default-src 'none'; frame-ancestors 'none'; "
                        + "base-uri 'none'; form-action 'none'"
        );
        response.setHeader(
                "Permissions-Policy",
                "geolocation=(), microphone=(), payment=(), usb=()"
        );

        if (request.getRequestURI().startsWith(PLAYER_ACCESS_PREFIX)) {
            String cacheControl = request.getRequestURI().endsWith("/events")
                    ? "no-cache, no-store, no-transform"
                    : "no-store";
            response.setHeader("Cache-Control", cacheControl);
            response.setHeader("Pragma", "no-cache");
            response.setHeader("Expires", "0");
        }

        filterChain.doFilter(request, response);
    }
}
