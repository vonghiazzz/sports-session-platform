ALTER TABLE session_finance_shuttle_items
    ADD COLUMN used_pieces INTEGER,
    ADD COLUMN pieces_per_tube INTEGER;

ALTER TABLE session_finance_shuttle_items
    ADD CONSTRAINT chk_session_finance_shuttle_piece_pricing
    CHECK (
        (used_pieces IS NULL AND pieces_per_tube IS NULL)
        OR (
            used_pieces IS NOT NULL
            AND pieces_per_tube IS NOT NULL
            AND used_pieces >= 0
            AND pieces_per_tube > 0
        )
    );
