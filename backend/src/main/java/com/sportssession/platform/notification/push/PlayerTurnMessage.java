package com.sportssession.platform.notification.push;

import com.fasterxml.jackson.annotation.JsonInclude;

import java.util.UUID;

@JsonInclude(JsonInclude.Include.NON_NULL)
public record PlayerTurnMessage(
        String type, UUID matchId, String title, String body, String courtName, String url
) {
    static PlayerTurnMessage forMatch(UUID matchId, String courtName, UUID personalAccessToken) {
        String body = courtName == null
                ? "Vui lòng vào sân thi đấu — hãy xác nhận đã thấy."
                : "Vui lòng vào " + courtName + " — hãy xác nhận đã thấy.";
        return new PlayerTurnMessage("PLAYER_TURN", matchId, "Tới lượt bạn!", body, courtName,
                "/player-session/" + personalAccessToken);
    }

    @Override
    public String toString() {
        return "PlayerTurnMessage[type=" + type + ", matchId=" + matchId + "]";
    }
}
