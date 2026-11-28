package com.sportssession.platform.notification.push;

import com.fasterxml.jackson.databind.ObjectMapper;
import nl.martijndwars.webpush.AbstractPushService;
import nl.martijndwars.webpush.Encoding;
import nl.martijndwars.webpush.Notification;
import nl.martijndwars.webpush.Utils;
import org.bouncycastle.jce.provider.BouncyCastleProvider;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.security.GeneralSecurityException;
import java.security.Security;
import java.time.Duration;
import java.util.Base64;
import java.util.Locale;

final class JavaWebPushGateway implements WebPushGateway {
    private final RequestEncoder encoder;
    private final ObjectMapper json;
    private final HttpClient client;

    JavaWebPushGateway(String publicKey, String privateKey, String subject, ObjectMapper json, HttpClient client) {
        this.encoder = configureVapid(publicKey, privateKey, subject);
        this.json = json;
        this.client = client;
    }

    @Override
    public int send(PushTarget target, PlayerTurnMessage message, int ttlSeconds) throws Exception {
        // A token holder can submit a subscription. The URL is untrusted input.
        requirePushProvider(target.endpoint());
        Notification notification = new Notification(
                target.endpoint(), target.p256dh(), target.auth(), json.writeValueAsBytes(message), ttlSeconds
        );
        var encoded = encoder.encode(notification);
        var request = HttpRequest.newBuilder(requirePushProvider(encoded.getUrl()))
                .timeout(Duration.ofSeconds(5))
                .POST(HttpRequest.BodyPublishers.ofByteArray(encoded.getBody()));
        encoded.getHeaders().forEach(request::header);

        var response = client.send(request.build(), HttpResponse.BodyHandlers.ofInputStream());
        // Only status is needed. Closing cancels the response body without draining it.
        response.body().close();
        return response.statusCode();
    }

    static URI requirePushProvider(String endpoint) {
        URI uri = URI.create(endpoint);
        String host = uri.getHost() == null ? "" : uri.getHost().toLowerCase(Locale.ROOT);
        boolean supportedHost = host.equals("fcm.googleapis.com")
                || host.equals("updates.push.services.mozilla.com")
                || host.endsWith(".push.apple.com");
        if (!supportedHost || !"https".equalsIgnoreCase(uri.getScheme())
                || (uri.getPort() != -1 && uri.getPort() != 443)
                || uri.getRawUserInfo() != null || uri.getRawFragment() != null) {
            throw new IllegalArgumentException("Unsupported push provider");
        }
        return uri;
    }

    private static RequestEncoder configureVapid(String publicKey, String privateKey, String subject) {
        try {
            byte[] publicBytes = Base64.getUrlDecoder().decode(publicKey.trim());
            byte[] privateBytes = Base64.getUrlDecoder().decode(privateKey.trim());
            if (publicBytes.length != 65 || publicBytes[0] != 4 || privateBytes.length != 32
                    || !validSubject(URI.create(subject.trim()))) {
                throw new IllegalArgumentException();
            }
            if (Security.getProvider("BC") == null) {
                Security.addProvider(new BouncyCastleProvider());
            }
            RequestEncoder encoder = new RequestEncoder(publicKey.trim(), privateKey.trim(), subject.trim());
            if (!Utils.verifyKeyPair(encoder.getPrivateKey(), encoder.getPublicKey())) {
                throw new IllegalArgumentException();
            }
            return encoder;
        } catch (GeneralSecurityException | RuntimeException exception) {
            // Parser/provider exceptions can include input. Keep startup diagnostics value-free.
            throw new IllegalStateException(
                    "Enabled Web Push requires a matching P-256 VAPID key pair and a mailto or HTTPS subject"
            );
        }
    }

    private static boolean validSubject(URI subject) {
        if (subject.getRawFragment() != null) {
            return false;
        }
        if ("mailto".equalsIgnoreCase(subject.getScheme())) {
            return subject.getRawSchemeSpecificPart().matches("[^@?\\s]+@[^@?\\s]+");
        }
        return "https".equalsIgnoreCase(subject.getScheme())
                && subject.getHost() != null && subject.getRawUserInfo() == null;
    }

    private static final class RequestEncoder extends AbstractPushService<RequestEncoder> {
        RequestEncoder(String publicKey, String privateKey, String subject) throws GeneralSecurityException {
            super(publicKey, privateKey, subject);
        }

        nl.martijndwars.webpush.HttpRequest encode(Notification notification) throws Exception {
            return prepareRequest(notification, Encoding.AES128GCM);
        }
    }
}
