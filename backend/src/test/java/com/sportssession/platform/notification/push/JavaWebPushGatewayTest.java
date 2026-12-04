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
                            .hasStackTraceContaining("WebPushConfiguration")
                            .satisfies(error -> assertThat(error.getMessage()).doesNotContain(marker));
                    StringWriterRedaction.assertNoValue(ctx.getStartupFailure(), marker);
                });
    }

    @Test
    void enabledContextLoadsAndRejectsMismatchedKeysOrInvalidSubject() throws Exception {
        Keys keys = keys();
        String subject = "mailto:sports@example.test";
        context.withPropertyValues("app.web-push.enabled=true",
                        "app.web-push.public-key=" + keys.publicKey(),
                        "app.web-push.private-key=" + keys.privateKey(), "app.web-push.subject=" + subject)
                .run(ctx -> assertThat(ctx).hasSingleBean(WebPushGateway.class));
        HttpClient client = mock(HttpClient.class);
        String otherPrivateKey = keys().privateKey();
        assertThatThrownBy(() -> new JavaWebPushGateway(keys.publicKey(), otherPrivateKey, subject, json, client))
                .isInstanceOf(IllegalStateException.class).hasNoCause();
        assertThatThrownBy(() -> new JavaWebPushGateway(keys.publicKey(), keys.privateKey(), "not-a-uri", json, client))
                .isInstanceOf(IllegalStateException.class).hasNoCause();
    }

    @Test
    @SuppressWarnings("unchecked")
    void producesUtf8PayloadAndEncryptedRequestWithVapidAndTtlUsingJava25() throws Exception {
        Keys vapid = keys();
        Keys browser = keys();
        HttpClient http = mock(HttpClient.class);
        HttpResponse<InputStream> response = mock(HttpResponse.class);
        when(response.statusCode()).thenReturn(410);
        when(response.body()).thenReturn(InputStream.nullInputStream());
        when(http.send(any(HttpRequest.class), org.mockito.ArgumentMatchers.<HttpResponse.BodyHandler<InputStream>>any()))
                .thenAnswer(call -> {
                    HttpRequest request = call.getArgument(0);
                    assertThat(request.method()).isEqualTo("POST");
                    assertThat(request.timeout()).contains(Duration.ofSeconds(5));
                    assertThat(request.headers().firstValue("TTL")).contains("90");
                    assertThat(request.headers().firstValue("Content-Encoding")).contains("aes128gcm");
                    assertThat(request.headers().firstValue("Authorization").orElseThrow()).startsWith("vapid t=");
                    assertThat(request.bodyPublisher().orElseThrow().contentLength()).isGreaterThan(0);
                    return response;
                });

        var gateway = new JavaWebPushGateway(vapid.publicKey(), vapid.privateKey(),
                "mailto:sports@example.test", json, http);
        var message = new PlayerTurnMessage("PLAYER_TURN", UUID.randomUUID(), UUID.randomUUID(), 1, 2,
                "Tới lượt bạn!", "Vui lòng vào Sân 2 — hãy xác nhận đã thấy.", "Sân 2");
        var target = new WebPushGateway.PushTarget("https://fcm.googleapis.com/wp/local-fixture",
                browser.publicKey(), Base64.getUrlEncoder().withoutPadding().encodeToString(new byte[16]));
        assertThat(gateway.send(target, message, 90)).isEqualTo(410);

        var decoded = json.readTree(json.writeValueAsBytes(message));
        assertThat(decoded.get("type").asText()).isEqualTo("PLAYER_TURN");
        assertThat(decoded.get("title").asText()).isEqualTo("Tới lượt bạn!");
        assertThat(decoded.get("body").asText()).isEqualTo("Vui lòng vào Sân 2 — hãy xác nhận đã thấy.");
        assertThat(decoded.get("courtName").asText()).isEqualTo("Sân 2");
        assertThat(decoded.get("matchId").asText()).isEqualTo(message.matchId().toString());
        assertThat(decoded.has("url")).isFalse();
        assertThat(decoded.get("turnCallId").asText()).isEqualTo(message.turnCallId().toString());
        assertThat(decoded.get("notificationGeneration").asInt()).isEqualTo(1);
        assertThat(decoded.get("notificationAttempt").asInt()).isEqualTo(2);
        assertThat(decoded.size()).isEqualTo(8);
        assertThat(message.toString()).doesNotContain("/player-session/");
        assertThat(target.toString()).isEqualTo("PushTarget[redacted]");
    }

    @ParameterizedTest
    @ValueSource(strings = {"http://fcm.googleapis.com/wp/sample", "https://localhost/push",
            "https://fcm.googleapis.com.example.test/wp/sample", "https://fcm.googleapis.com:8443/wp/sample"})
    void refusesUntrustedOutboundProviders(String endpoint) {
        assertThatThrownBy(() -> JavaWebPushGateway.requirePushProvider(endpoint))
                .isInstanceOf(IllegalArgumentException.class);
    }

    private static Keys keys() throws Exception {
        var generator = KeyPairGenerator.getInstance("EC");
        generator.initialize(new ECGenParameterSpec("secp256r1"));
        var pair = generator.generateKeyPair();
        var point = ((ECPublicKey) pair.getPublic()).getW();
        var rawPublic = java.nio.ByteBuffer.allocate(65).put((byte) 4)
                .put(unsigned32(point.getAffineX().toByteArray()))
                .put(unsigned32(point.getAffineY().toByteArray())).array();
        var rawPrivate = unsigned32(((ECPrivateKey) pair.getPrivate()).getS().toByteArray());
        var encoder = Base64.getUrlEncoder().withoutPadding();
        return new Keys(encoder.encodeToString(rawPublic), encoder.encodeToString(rawPrivate));
    }

    private static byte[] unsigned32(byte[] bytes) {
        byte[] result = new byte[32];
        int count = Math.min(bytes.length, result.length);
        System.arraycopy(bytes, bytes.length - count, result, result.length - count, count);
        return result;
    }

    private record Keys(String publicKey, String privateKey) {
        @Override
        public String toString() {
            return "Keys[redacted]";
        }
    }

    private static final class StringWriterRedaction {
        static void assertNoValue(Throwable error, String value) {
            var trace = new java.io.StringWriter();
            error.printStackTrace(new java.io.PrintWriter(trace));
            assertThat(trace.toString()).doesNotContain(value);
        }
    }
}
