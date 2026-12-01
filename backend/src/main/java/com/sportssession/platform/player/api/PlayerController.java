package com.sportssession.platform.player.api;

import com.sportssession.platform.player.application.CreatePlayerCommand;
import com.sportssession.platform.player.application.PlayerResult;
import com.sportssession.platform.player.application.PlayerService;
import com.sportssession.platform.player.application.UpdatePlayerIdentityCommand;
import com.sportssession.platform.player.application.UpdatePlayerSkillLevelCommand;
import com.sportssession.platform.shared.domain.MatchFormat;
import com.sportssession.platform.shared.domain.SportCode;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.support.ServletUriComponentsBuilder;

import java.net.URI;
import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/players")
public class PlayerController {

    private final PlayerService playerService;

    public PlayerController(PlayerService playerService) {
        this.playerService = playerService;
    }

    @PostMapping
    public ResponseEntity<PlayerResponse> createPlayer(
            @Valid @RequestBody CreatePlayerRequest request
    ) {
        PlayerResult created = playerService.createPlayer(new CreatePlayerCommand(
                request.displayName(), request.sport(), request.skillLevel()));
        URI location = ServletUriComponentsBuilder.fromCurrentRequest()
                .path("/{playerId}")
                .buildAndExpand(created.player().id())
                .toUri();
        return ResponseEntity.created(location).body(PlayerResponse.from(created));
    }

    @GetMapping("/{playerId}")
    public PlayerResponse getPlayer(@PathVariable UUID playerId) {
        return PlayerResponse.from(playerService.getPlayer(playerId));
    }

    @GetMapping
    public List<PlayerResponse> searchPlayers(
            @RequestParam(required = false) String name
    ) {
        return playerService.searchPlayers(name).stream()
                .map(PlayerResponse::from)
                .toList();
    }

    @PutMapping("/{playerId}/identity")
    public PlayerResponse updateIdentity(
            @PathVariable UUID playerId,
            @Valid @RequestBody UpdatePlayerIdentityRequest request
    ) {
        return PlayerResponse.from(playerService.updateIdentity(
                new UpdatePlayerIdentityCommand(
                        playerId,
                        request.displayName(),
                        request.newPhoneNumber(),
                        request.clearPhoneNumber()
                )
        ));
    }

    @PutMapping("/{playerId}/sports/{sportCode}/skill-level")
    public PlayerResponse updateSkillLevel(
            @PathVariable UUID playerId,
            @PathVariable SportCode sportCode,
            @Valid @RequestBody UpdatePlayerSkillLevelRequest request
    ) {
        return PlayerResponse.from(playerService.updateSkillLevel(
                new UpdatePlayerSkillLevelCommand(
                        playerId,
                        sportCode,
                        request.skillLevel(),
                        request.recalibrateRating()
                )
        ));
    }

    @GetMapping(
            "/{playerId}/sports/{sportCode}/ratings/{matchFormat}/history"
    )
    public PlayerRatingHistoryResponse getRatingHistory(
            @PathVariable UUID playerId,
            @PathVariable SportCode sportCode,
            @PathVariable MatchFormat matchFormat
    ) {
        return PlayerRatingHistoryResponse.from(
                playerService.getRatingHistory(
                        playerId,
                        sportCode,
                        matchFormat
                )
        );
    }
}
