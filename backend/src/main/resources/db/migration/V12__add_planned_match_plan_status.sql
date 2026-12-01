ALTER TABLE match_plans
    DROP CONSTRAINT chk_match_plans_status;

ALTER TABLE match_plans
    ADD CONSTRAINT chk_match_plans_status CHECK (
        status IN ('PLANNED', 'QUEUED', 'STARTED', 'CANCELLED')
    );

ALTER TABLE match_plans
    DROP CONSTRAINT chk_match_plans_state_consistency;

ALTER TABLE match_plans
    ADD CONSTRAINT chk_match_plans_state_consistency CHECK (
        (status = 'PLANNED'
            AND queue_position IS NULL
            AND started_match_id IS NULL
            AND started_at IS NULL
            AND cancelled_at IS NULL)
        OR
        (status = 'QUEUED'
            AND queue_position > 0
            AND started_match_id IS NULL
            AND started_at IS NULL
            AND cancelled_at IS NULL)
        OR
        (status = 'STARTED'
            AND queue_position IS NULL
            AND started_match_id IS NOT NULL
            AND started_at IS NOT NULL
            AND cancelled_at IS NULL)
        OR
        (status = 'CANCELLED'
            AND queue_position IS NULL
            AND started_match_id IS NULL
            AND started_at IS NULL
            AND cancelled_at IS NOT NULL)
    );
