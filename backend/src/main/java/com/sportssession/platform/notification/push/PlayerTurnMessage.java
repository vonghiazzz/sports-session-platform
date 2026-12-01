package com.sportssession.platform.notification.push;

import java.util.UUID;

public record PlayerTurnMessage(
        String type,
        UUID matchId,
        String title,
        String body,
        String courtName
) {
    static PlayerTurnMessage forMatch(UUID matchId, String courtName) {
        String body = courtName == null
                ? "Vui lòng vào sân thi đấu — hãy xác nhận đã thấy."
                : "Vui lòng vào " + courtName + " — hãy xác nhận đã thấy.";
        return new PlayerTurnMessage(
                "PLAYER_TURN",
                matchId,
                "Tới lượt bạn!",
                body,
                courtName
        );
    }

    @Override
    public String toString() {
        return "PlayerTurnMessage[type=" + type + ", matchId=" + matchId + "]";
    }
}
