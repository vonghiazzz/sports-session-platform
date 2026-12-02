ALTER TABLE session_finance_shuttle_items
    ADD COLUMN opening_pieces INTEGER,
    ADD COLUMN closing_pieces INTEGER;

ALTER TABLE session_finance_shuttle_items
    ADD CONSTRAINT chk_session_finance_shuttle_inventory
    CHECK (
        (opening_pieces IS NULL AND closing_pieces IS NULL)
        OR (
            opening_pieces IS NOT NULL
            AND closing_pieces IS NOT NULL
            AND opening_pieces >= 0
            AND closing_pieces >= 0
            AND closing_pieces <= opening_pieces
            AND used_pieces IS NOT NULL
            AND pieces_per_tube IS NOT NULL
            AND used_pieces = opening_pieces - closing_pieces
        )
    );
