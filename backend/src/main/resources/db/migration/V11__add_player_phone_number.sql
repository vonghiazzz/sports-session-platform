ALTER TABLE players
    ADD COLUMN phone_number VARCHAR(32);

ALTER TABLE players
    ADD CONSTRAINT chk_players_phone_number_e164
        CHECK (
            phone_number IS NULL
            OR phone_number ~ '^\+[1-9][0-9]{7,14}$'
        );

CREATE UNIQUE INDEX uk_players_phone_number
    ON players (phone_number)
    WHERE phone_number IS NOT NULL;
