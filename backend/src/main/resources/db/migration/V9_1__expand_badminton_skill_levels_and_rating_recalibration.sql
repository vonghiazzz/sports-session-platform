ALTER TABLE player_sport_profiles
    DROP CONSTRAINT chk_player_sport_profiles_skill_level;

ALTER TABLE player_sport_profiles
    ADD CONSTRAINT chk_player_sport_profiles_skill_level
        CHECK (skill_level IN (
            'NEWBIE',
            'WEAK_MINUS',
            'WEAK',
            'WEAK_PLUS',
            'LOWER_INTERMEDIATE_MINUS',
            'LOWER_INTERMEDIATE',
            'LOWER_INTERMEDIATE_PLUS',
            'INTERMEDIATE_MINUS',
            'INTERMEDIATE',
            'INTERMEDIATE_PLUS',
            'UPPER_INTERMEDIATE',
            'GOOD_MINUS',
            'GOOD',
            'GOOD_PLUS'
        ));

ALTER TABLE player_ratings
    DROP CONSTRAINT chk_player_ratings_initial_skill_level;

ALTER TABLE player_ratings
    ADD CONSTRAINT chk_player_ratings_initial_skill_level
        CHECK (initial_skill_level IN (
            'NEWBIE',
            'WEAK_MINUS',
            'WEAK',
            'WEAK_PLUS',
            'LOWER_INTERMEDIATE_MINUS',
            'LOWER_INTERMEDIATE',
            'LOWER_INTERMEDIATE_PLUS',
            'INTERMEDIATE_MINUS',
            'INTERMEDIATE',
            'INTERMEDIATE_PLUS',
            'UPPER_INTERMEDIATE',
            'GOOD_MINUS',
            'GOOD',
            'GOOD_PLUS'
        ));

CREATE TABLE rating_adjustments (
    id UUID PRIMARY KEY,
    player_rating_id UUID NOT NULL,
    previous_skill_level VARCHAR(32) NOT NULL,
    new_skill_level VARCHAR(32) NOT NULL,
    before_rating NUMERIC(18,9) NOT NULL,
    after_rating NUMERIC(18,9) NOT NULL,
    before_uncertainty NUMERIC(18,9) NOT NULL,
    after_uncertainty NUMERIC(18,9) NOT NULL,
    rated_matches INTEGER NOT NULL,
    reason VARCHAR(64) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL,
    CONSTRAINT fk_rating_adjustments_player_rating
        FOREIGN KEY (player_rating_id) REFERENCES player_ratings (id),
    CONSTRAINT chk_rating_adjustments_previous_skill_level
        CHECK (previous_skill_level IN (
            'NEWBIE','WEAK_MINUS','WEAK','WEAK_PLUS',
            'LOWER_INTERMEDIATE_MINUS','LOWER_INTERMEDIATE',
            'LOWER_INTERMEDIATE_PLUS','INTERMEDIATE_MINUS',
            'INTERMEDIATE','INTERMEDIATE_PLUS','UPPER_INTERMEDIATE',
            'GOOD_MINUS','GOOD','GOOD_PLUS'
        )),
    CONSTRAINT chk_rating_adjustments_new_skill_level
        CHECK (new_skill_level IN (
            'NEWBIE','WEAK_MINUS','WEAK','WEAK_PLUS',
            'LOWER_INTERMEDIATE_MINUS','LOWER_INTERMEDIATE',
            'LOWER_INTERMEDIATE_PLUS','INTERMEDIATE_MINUS',
            'INTERMEDIATE','INTERMEDIATE_PLUS','UPPER_INTERMEDIATE',
            'GOOD_MINUS','GOOD','GOOD_PLUS'
        )),
    CONSTRAINT chk_rating_adjustments_before_rating_not_nan
        CHECK (before_rating <> 'NaN'::numeric),
    CONSTRAINT chk_rating_adjustments_after_rating_not_nan
        CHECK (after_rating <> 'NaN'::numeric),
    CONSTRAINT chk_rating_adjustments_before_uncertainty_positive
        CHECK (before_uncertainty <> 'NaN'::numeric AND before_uncertainty > 0),
    CONSTRAINT chk_rating_adjustments_after_uncertainty_positive
        CHECK (after_uncertainty <> 'NaN'::numeric AND after_uncertainty > 0),
    CONSTRAINT chk_rating_adjustments_rated_matches_non_negative
        CHECK (rated_matches >= 0),
    CONSTRAINT chk_rating_adjustments_reason
        CHECK (reason = 'MANUAL_SKILL_RECALIBRATION')
);

CREATE INDEX idx_rating_adjustments_player_rating_created_at_id
    ON rating_adjustments (player_rating_id, created_at, id);
