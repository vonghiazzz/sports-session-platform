package com.sportssession.platform.player.application;

import com.sportssession.platform.player.domain.DuplicatePlayerSportProfileException;
import com.sportssession.platform.player.domain.Player;
import com.sportssession.platform.player.domain.PlayerNotFoundException;
import com.sportssession.platform.player.domain.PlayerPhoneAlreadySetException;
import com.sportssession.platform.player.domain.PlayerPhoneNumber;
import com.sportssession.platform.player.domain.PlayerSportProfile;
import com.sportssession.platform.player.domain.PlayerSportProfileNotFoundException;
import com.sportssession.platform.player.domain.PlayerSkillConflictException;
import com.sportssession.platform.player.infrastructure.PlayerEntity;
import com.sportssession.platform.player.infrastructure.PlayerRepository;
import com.sportssession.platform.player.infrastructure.PlayerSportProfileEntity;
import com.sportssession.platform.player.infrastructure.PlayerSportProfileRepository;
import com.sportssession.platform.shared.domain.MatchFormat;
import com.sportssession.platform.shared.domain.SportCode;
import org.hibernate.exception.ConstraintViolationException;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
public class PlayerService {

    private static final String PLAYER_SPORT_UNIQUE_CONSTRAINT =
            "uk_player_sport_profiles_player_sport";

    private final PlayerRepository playerRepository;
    private final PlayerSportProfileRepository profileRepository;
    private final PlayerManagementRatingReader ratingReader;
    private final PlayerManagementRatingHistoryReader ratingHistoryReader;
    private final PlayerRatingRecalibrator ratingRecalibrator;

    public PlayerService(
            PlayerRepository playerRepository,
            PlayerSportProfileRepository profileRepository,
            PlayerManagementRatingReader ratingReader,
            PlayerManagementRatingHistoryReader ratingHistoryReader,
            PlayerRatingRecalibrator ratingRecalibrator
    ) {
        this.playerRepository = playerRepository;
        this.profileRepository = profileRepository;
        this.ratingReader = ratingReader;
        this.ratingHistoryReader = ratingHistoryReader;
        this.ratingRecalibrator = ratingRecalibrator;
    }

    @Transactional
    public PlayerResult createPlayer(CreatePlayerCommand command) {
        Instant now = Instant.now();
        Player newPlayer = Player.create(command.displayName(), now);
        Objects.requireNonNull(command.sport(), "sport is required");
        Player player = playerRepository.saveAndFlush(PlayerEntity.from(newPlayer))
                .toDomain();
        if (command.skillLevel() == null) {
            return result(player, List.of());
        }
        PlayerSportProfile profile = PlayerSportProfile.create(
                player.id(), command.sport(), command.skillLevel(), now);
        try {
            profileRepository.saveAndFlush(PlayerSportProfileEntity.from(profile));
        } catch (DataIntegrityViolationException exception) {
            if (violatesPlayerSportUniqueConstraint(exception)) {
                throw new DuplicatePlayerSportProfileException(exception);
            }
            throw exception;
        }

        return result(player, List.of(profile));
    }

    @Transactional(readOnly = true)
    public PlayerResult getPlayer(UUID playerId) {
        Player player = playerRepository.findById(playerId)
                .map(PlayerEntity::toDomain)
                .orElseThrow(() -> new PlayerNotFoundException(playerId));
        List<PlayerSportProfile> profiles = profileRepository
                .findAllByPlayerIdOrderByCreatedAtAsc(playerId)
                .stream()
                .map(PlayerSportProfileEntity::toDomain)
                .toList();
        return result(player, profiles);
    }

    @Transactional(readOnly = true)
    public List<PlayerResult> searchPlayers(String name) {
        String normalizedName = name == null ? null : name.strip();
        List<PlayerEntity> entities;
        if (normalizedName == null || normalizedName.isEmpty()) {
            entities = playerRepository.findAllByOrderByCreatedAtAscIdAsc();
        } else {
            Long playerCode = parsePlayerCode(normalizedName);
            entities = playerCode == null
                    ? playerRepository
                            .findByDisplayNameContainingIgnoreCaseOrderByCreatedAtAscIdAsc(
                                    normalizedName)
                    : playerRepository
                            .findByPlayerCodeOrDisplayNameContainingIgnoreCaseOrderByCreatedAtAscIdAsc(
                                    playerCode,
                                    normalizedName);
        }

        if (entities.isEmpty()) {
            return List.of();
        }

        Map<UUID, List<PlayerSportProfile>> profilesByPlayer = profileRepository
                .findAllByPlayerIdInOrderByCreatedAtAsc(
                        entities.stream().map(PlayerEntity::getId).toList())
                .stream()
                .map(PlayerSportProfileEntity::toDomain)
                .collect(Collectors.groupingBy(PlayerSportProfile::playerId));

        List<Player> players = entities.stream()
                .map(PlayerEntity::toDomain)
                .toList();
        List<PlayerSportProfile> profiles = players.stream()
                .flatMap(player -> profilesByPlayer
                        .getOrDefault(player.id(), List.of())
                        .stream())
                .toList();
        requireLegitimateUnassessed(players.stream()
                .map(Player::id)
                .filter(id -> profilesByPlayer.getOrDefault(id, List.of()).stream()
                        .noneMatch(profile -> profile.sportCode() == SportCode.BADMINTON))
                .toList(), SportCode.BADMINTON);
        Map<UUID, PlayerManagementRatingSnapshot> ratings =
                readEffectiveRatings(profiles);

        return players.stream()
                .map(player -> result(
                        player,
                        profilesByPlayer.getOrDefault(player.id(), List.of()),
                        ratings
                ))
                .toList();
    }

    @Transactional
    public PlayerResult updateSkillLevel(UpdatePlayerSkillLevelCommand command) {
        Objects.requireNonNull(command, "command is required");
        Objects.requireNonNull(command.playerId(), "playerId is required");
        Objects.requireNonNull(command.sportCode(), "sportCode is required");
        Objects.requireNonNull(command.skillLevel(), "skillLevel is required");

        Player player = playerRepository.findByIdForUpdate(command.playerId())
                .map(PlayerEntity::toDomain)
                .orElseThrow(() -> new PlayerNotFoundException(command.playerId()));
        PlayerSportProfileEntity profileEntity = profileRepository
                .findByPlayerIdAndSportCode(
                        command.playerId(),
                        command.sportCode()
                )
                .orElse(null);

        if (profileEntity == null) {
            requireLegitimateUnassessed(List.of(command.playerId()), command.sportCode());
            if (command.recalibrateRating()) {
                throw new PlayerSkillConflictException(
                        "First skill assessment cannot recalibrate Rating");
            }
            PlayerSportProfile first = PlayerSportProfile.create(
                    player.id(), command.sportCode(), command.skillLevel(), Instant.now());
            try {
                profileRepository.saveAndFlush(PlayerSportProfileEntity.from(first));
            } catch (DataIntegrityViolationException exception) {
                if (violatesPlayerSportUniqueConstraint(exception)) {
                    throw new DuplicatePlayerSportProfileException(exception);
                }
                throw exception;
            }
            return result(player, profileRepository.findAllByPlayerIdOrderByCreatedAtAsc(player.id())
                    .stream().map(PlayerSportProfileEntity::toDomain).toList());
        }

        PlayerSportProfile current = profileEntity.toDomain();
        Instant updatedAt = Instant.now();
        PlayerSportProfile updated = current.changeSkillLevel(
                command.skillLevel(),
                updatedAt
        );
        profileEntity.applyProfile(updated);
        profileRepository.flush();

        if (command.recalibrateRating()) {
            ratingRecalibrator.recalibrate(
                    command.playerId(),
                    command.sportCode(),
                    MatchFormat.DOUBLES,
                    current.skillLevel(),
                    command.skillLevel(),
                    updatedAt
            );
        }

        List<PlayerSportProfile> profiles = profileRepository
                .findAllByPlayerIdOrderByCreatedAtAsc(command.playerId())
                .stream()
                .map(PlayerSportProfileEntity::toDomain)
                .toList();
        return result(player, profiles);
    }

    @Transactional
    public PlayerResult updateIdentity(UpdatePlayerIdentityCommand command) {
        Objects.requireNonNull(command, "command is required");
        PlayerEntity entity = playerRepository.findByIdForUpdate(command.playerId())
                .orElseThrow(() -> new PlayerNotFoundException(command.playerId()));

        String phoneNumber = entity.getPhoneNumber();
        if (command.clearPhoneNumber()) {
            phoneNumber = null;
        } else if (command.newPhoneNumber() != null
                && !command.newPhoneNumber().isBlank()) {
            phoneNumber = PlayerPhoneNumber.normalize(command.newPhoneNumber());
        }

        Player updated = entity.toDomain().updateIdentity(
                command.displayName(),
                phoneNumber,
                Instant.now()
        );
        entity.applyIdentity(updated);
        playerRepository.flush();

        List<PlayerSportProfile> profiles = profileRepository
                .findAllByPlayerIdOrderByCreatedAtAsc(command.playerId())
                .stream()
                .map(PlayerSportProfileEntity::toDomain)
                .toList();
        return result(entity.toDomain(), profiles);
    }

    @Transactional
    public PlayerResult setPhoneNumberIfMissing(
            UUID playerId,
            String rawPhoneNumber
    ) {
        PlayerEntity entity = playerRepository.findByIdForUpdate(playerId)
                .orElseThrow(() -> new PlayerNotFoundException(playerId));
        String normalized = PlayerPhoneNumber.normalize(rawPhoneNumber);

        if (entity.getPhoneNumber() != null) {
            if (!entity.getPhoneNumber().equals(normalized)) {
                throw new PlayerPhoneAlreadySetException();
            }
        } else {
            Player updated = entity.toDomain().updateIdentity(
                    entity.getDisplayName(),
                    normalized,
                    Instant.now()
            );
            entity.applyIdentity(updated);
            playerRepository.flush();
        }

        List<PlayerSportProfile> profiles = profileRepository
                .findAllByPlayerIdOrderByCreatedAtAsc(playerId)
                .stream()
                .map(PlayerSportProfileEntity::toDomain)
                .toList();
        return result(entity.toDomain(), profiles);
    }

    @Transactional(readOnly = true)
    public PlayerManagementRatingHistoryResult getRatingHistory(
            UUID playerId,
            SportCode sportCode,
            MatchFormat matchFormat
    ) {
        Objects.requireNonNull(playerId, "playerId is required");
        Objects.requireNonNull(sportCode, "sportCode is required");
        Objects.requireNonNull(matchFormat, "matchFormat is required");

        if (!playerRepository.existsById(playerId)) {
            throw new PlayerNotFoundException(playerId);
        }
        if (!profileRepository.existsByPlayerIdAndSportCode(
                playerId,
                sportCode
        )) {
            requireLegitimateUnassessed(List.of(playerId), sportCode);
            throw new PlayerSportProfileNotFoundException(
                    playerId,
                    sportCode
            );
        }
        return new PlayerManagementRatingHistoryResult(
                playerId,
                sportCode,
                matchFormat,
                ratingHistoryReader.readHistory(
                        playerId,
                        sportCode,
                        matchFormat
                )
        );
    }

    private PlayerResult result(
            Player player,
            List<PlayerSportProfile> profiles
    ) {
        if (profiles.stream().noneMatch(profile -> profile.sportCode() == SportCode.BADMINTON)) {
            requireLegitimateUnassessed(List.of(player.id()), SportCode.BADMINTON);
        }
        return result(player, profiles, readEffectiveRatings(profiles));
    }

    private PlayerResult result(
            Player player,
            List<PlayerSportProfile> profiles,
            Map<UUID, PlayerManagementRatingSnapshot> ratings
    ) {
        return new PlayerResult(
                player,
                profiles.stream()
                        .map(profile -> new PlayerSportProfileResult(
                                profile,
                                Objects.requireNonNull(
                                        ratings.get(profile.id()),
                                        "Rating is required for profile " + profile.id()
                                )
                        ))
                        .toList()
        );
    }

    private Map<UUID, PlayerManagementRatingSnapshot> readEffectiveRatings(
            List<PlayerSportProfile> profiles
    ) {
        return ratingReader.readEffectiveRatings(
                profiles,
                MatchFormat.DOUBLES
        );
    }

    private void requireLegitimateUnassessed(Collection<UUID> playerIds, SportCode sportCode) {
        if (!playerIds.isEmpty() && profileRepository.countVerifiedUnassessed(
                playerIds, sportCode.name()) != playerIds.size()) {
            throw new PlayerSkillConflictException(
                    "Player skill/profile or Rating state is inconsistent; review required");
        }
    }

    private boolean violatesPlayerSportUniqueConstraint(Throwable exception) {
        Throwable current = exception;
        while (current != null) {
            if (current instanceof ConstraintViolationException constraintViolation
                    && PLAYER_SPORT_UNIQUE_CONSTRAINT.equals(
                            constraintViolation.getConstraintName())) {
                return true;
            }
            current = current.getCause();
        }
        return false;
    }

    private static Long parsePlayerCode(String search) {
        String digits = search.length() > 1
                && (search.charAt(0) == 'P' || search.charAt(0) == 'p')
                ? search.substring(1)
                : search;
        if (digits.isEmpty() || !digits.chars().allMatch(Character::isDigit)) {
            return null;
        }
        try {
            long value = Long.parseLong(digits);
            return value > 0 ? value : null;
        } catch (NumberFormatException exception) {
            return null;
        }
    }
}
