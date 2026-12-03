package com.sportssession.platform.notification.push;

import com.sportssession.platform.notification.turncall.TurnCall;

import java.util.UUID;

public record PlayerTurnMessage(
        String type,
        UUID matchId,
        UUID turnCallId,
        int notificationGeneration,
        int notificationAttempt,
        String title,
        String body,
        String courtName
) {
    static PlayerTurnMessage forCall(TurnCall call, String courtName) {
        String body = courtName == null
                ? "Vui lòng vào sân thi đấu — hãy xác nhận đã thấy."
                : "Vui lòng vào " + courtName + " — hãy xác nhận đã thấy.";
        return new PlayerTurnMessage(
                "PLAYER_TURN",
                call.matchId(),
                call.id(),
                1,
                call.reminderCount() + 1,
                "Tới lượt bạn!",
                body,
                courtName
        );
    }

    @Override
    public String toString() {
        return "PlayerTurnMessage[type=" + type
                + ", matchId=" + matchId
                + ", turnCallId=" + turnCallId
                + ", generation=" + notificationGeneration
                + ", attempt=" + notificationAttempt + "]";
    }
}
