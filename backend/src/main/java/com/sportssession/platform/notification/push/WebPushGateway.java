package com.sportssession.platform.notification.push;

public interface WebPushGateway {
    int send(PushTarget target, PlayerTurnMessage message, int ttlSeconds) throws Exception;

    record PushTarget(String endpoint, String p256dh, String auth) {
        @Override
        public String toString() {
            return "PushTarget[redacted]";
        }
    }
}
