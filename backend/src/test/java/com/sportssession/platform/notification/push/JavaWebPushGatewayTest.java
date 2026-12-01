package com.sportssession.platform.notification.push;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;

import java.io.InputStream;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.security.KeyPairGenerator;
import java.security.interfaces.ECPrivateKey;
import java.security.interfaces.ECPublicKey;
import java.security.spec.ECGenParameterSpec;
import java.time.Duration;
import java.util.Base64;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class JavaWebPushGatewayTest {
    private final ObjectMapper json = new ObjectMapper();
    private final ApplicationContextRunner context = new ApplicationContextRunner()
            .withBean(ObjectMapper.class, () -> json)
            .withUserConfiguration(WebPushConfiguration.class);

    @Test
    void disabledModeNeedsNoSecrets() {
        context.run(ctx -> assertThat(ctx).hasNotFailed().doesNotHaveBean(WebPushGateway.class));
    }

    @Test
    void invalidEnabledConfigurationFailsWithoutExposingValues() {
        String marker = "invalid-private-key-for-redaction-test";
        context.withPropertyValues("app.web-push.enabled=true", "app.web-push.public-key=",
                        "app.web-push.private-key=" + marker, "app.web-push.subject=")
                .run(ctx -> {
                    assertThat(ctx).hasFailed();
                    assertThat(ctx.getStartupFailure())
                            .hasStackTraceContaining("Enabled Web Push requires a matching P-256 VAPID key pair")
                     ...[truncated]