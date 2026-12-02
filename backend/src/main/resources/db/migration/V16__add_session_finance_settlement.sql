ALTER TABLE session_finances
    ADD COLUMN closed_at TIMESTAMPTZ;

ALTER TABLE session_participants
    ADD CONSTRAINT uk_session_participants_session_id_id
    UNIQUE (session_id, id);

CREATE TABLE session_finance_participant_payments (
    session_id UUID NOT NULL REFERENCES session_finances(session_id) ON DELETE CASCADE,
    session_participant_id UUID NOT NULL,
    amount_owed BIGINT NOT NULL DEFAULT 0 CHECK (amount_owed >= 0),
    amount_paid BIGINT NOT NULL DEFAULT 0 CHECK (amount_paid >= 0),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (session_id, session_participant_id),
    CONSTRAINT fk_session_finance_payment_participant
        FOREIGN KEY (session_id, session_participant_id)
        REFERENCES session_participants(session_id, id)
        ON DELETE CASCADE,
    CONSTRAINT chk_session_finance_payment_paid_not_over_owed
        CHECK (amount_paid <= amount_owed)
);

CREATE INDEX idx_session_finance_payments_session
    ON session_finance_participant_payments (session_id, session_participant_id);

CREATE OR REPLACE FUNCTION write_session_finance_payment_audit_event()
RETURNS TRIGGER AS $$
DECLARE
    target_session_id UUID := COALESCE(NEW.session_id, OLD.session_id);
    target_participant_id UUID := COALESCE(
        NEW.session_participant_id,
        OLD.session_participant_id
    );
BEGIN
    INSERT INTO session_audit_events (
        id,
        session_id,
        action,
        entity_type,
        entity_id,
        actor_type,
        actor_ref,
        before_state,
        after_state,
        occurred_at
    ) VALUES (
        gen_random_uuid(),
        target_session_id,
        CASE TG_OP
            WHEN 'INSERT' THEN 'FINANCE_PAYMENT_ADDED'
            WHEN 'DELETE' THEN 'FINANCE_PAYMENT_REMOVED'
            ELSE 'FINANCE_PAYMENT_UPDATED'
        END,
        'SESSION_FINANCE_PARTICIPANT_PAYMENTS',
        target_participant_id,
        COALESCE(
            NULLIF(current_setting('app.audit_actor_type', TRUE), ''),
            'HOST_RUNTIME'
        ),
        NULLIF(current_setting('app.audit_actor_ref', TRUE), ''),
        CASE WHEN TG_OP = 'INSERT' THEN NULL ELSE to_jsonb(OLD) END,
        CASE WHEN TG_OP = 'DELETE' THEN NULL ELSE to_jsonb(NEW) END,
        CURRENT_TIMESTAMP
    );

    RETURN COALESCE(NEW, OLD);
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_audit_session_finance_participant_payments
AFTER INSERT OR UPDATE OR DELETE ON session_finance_participant_payments
FOR EACH ROW EXECUTE FUNCTION write_session_finance_payment_audit_event();
