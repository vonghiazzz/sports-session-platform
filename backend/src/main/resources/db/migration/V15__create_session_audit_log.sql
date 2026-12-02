CREATE TABLE session_audit_events (
    id UUID PRIMARY KEY,
    session_id UUID NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
    action VARCHAR(64) NOT NULL,
    entity_type VARCHAR(48) NOT NULL,
    entity_id UUID,
    actor_type VARCHAR(48) NOT NULL,
    actor_ref VARCHAR(160),
    before_state JSONB,
    after_state JSONB,
    occurred_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_session_audit_events_session_time
    ON session_audit_events (session_id, occurred_at DESC, id DESC);

CREATE OR REPLACE FUNCTION write_session_audit_event()
RETURNS TRIGGER AS $$
DECLARE
    old_json JSONB := CASE WHEN TG_OP = 'INSERT' THEN NULL ELSE to_jsonb(OLD) END;
    new_json JSONB := CASE WHEN TG_OP = 'DELETE' THEN NULL ELSE to_jsonb(NEW) END;
    safe_old JSONB;
    safe_new JSONB;
    target_session_id UUID;
    target_entity_id UUID;
    target_action TEXT;
    actor_type_value TEXT;
    actor_ref_value TEXT;
    match_id_value UUID;
BEGIN
    safe_old := old_json;
    safe_new := new_json;

    IF TG_TABLE_NAME = 'session_participants' THEN
        safe_old := safe_old - 'personal_access_token';
        safe_new := safe_new - 'personal_access_token';
    END IF;

    IF TG_TABLE_NAME = 'sessions' THEN
        target_session_id := COALESCE(
            (new_json ->> 'id')::UUID,
            (old_json ->> 'id')::UUID
        );
        target_entity_id := target_session_id;
        IF TG_OP = 'UPDATE' AND old_json ->> 'status' IS DISTINCT FROM new_json ->> 'status' THEN
            target_action := CASE new_json ->> 'status'
                WHEN 'IN_PROGRESS' THEN 'SESSION_STARTED'
                WHEN 'COMPLETED' THEN 'SESSION_COMPLETED'
                WHEN 'CANCELLED' THEN 'SESSION_CANCELLED'
                ELSE 'SESSION_UPDATED'
            END;
        ELSE
            RETURN COALESCE(NEW, OLD);
        END IF;
    ELSIF TG_TABLE_NAME = 'session_participants' THEN
        target_session_id := COALESCE(
            (new_json ->> 'session_id')::UUID,
            (old_json ->> 'session_id')::UUID
        );
        target_entity_id := COALESCE(
            (new_json ->> 'id')::UUID,
            (old_json ->> 'id')::UUID
        );
        IF TG_OP = 'UPDATE' AND old_json ->> 'status' IS DISTINCT FROM new_json ->> 'status' THEN
            target_action := CASE new_json ->> 'status'
                WHEN 'WAITING' THEN CASE old_json ->> 'status'
                    WHEN 'REGISTERED' THEN 'PARTICIPANT_CHECKED_IN'
                    WHEN 'PAUSED' THEN 'PARTICIPANT_RESUMED'
                    ELSE 'PARTICIPANT_WAITING'
                END
                WHEN 'PAUSED' THEN 'PARTICIPANT_PAUSED'
                WHEN 'PLAYING' THEN 'PARTICIPANT_STARTED_MATCH'
                WHEN 'LEFT' THEN 'PARTICIPANT_LEFT'
                ELSE 'PARTICIPANT_UPDATED'
            END;
        ELSE
            RETURN COALESCE(NEW, OLD);
        END IF;
    ELSIF TG_TABLE_NAME = 'session_courts' THEN
        target_session_id := COALESCE(
            (new_json ->> 'session_id')::UUID,
            (old_json ->> 'session_id')::UUID
        );
        target_entity_id := COALESCE(
            (new_json ->> 'id')::UUID,
            (old_json ->> 'id')::UUID
        );
        IF TG_OP = 'INSERT' THEN
            target_action := 'COURT_ADDED';
        ELSIF TG_OP = 'UPDATE' AND old_json ->> 'status' IS DISTINCT FROM new_json ->> 'status' THEN
            target_action := CASE new_json ->> 'status'
                WHEN 'AVAILABLE' THEN 'COURT_ENABLED'
                WHEN 'UNAVAILABLE' THEN 'COURT_DISABLED'
                ELSE 'COURT_STATUS_CHANGED'
            END;
        ELSE
            RETURN COALESCE(NEW, OLD);
        END IF;
    ELSIF TG_TABLE_NAME = 'matches' THEN
        target_session_id := COALESCE(
            (new_json ->> 'session_id')::UUID,
            (old_json ->> 'session_id')::UUID
        );
        target_entity_id := COALESCE(
            (new_json ->> 'id')::UUID,
            (old_json ->> 'id')::UUID
        );
        IF TG_OP = 'UPDATE' AND old_json ->> 'session_court_id' IS DISTINCT FROM new_json ->> 'session_court_id' THEN
            target_action := 'MATCH_COURT_CHANGED';
        ELSIF TG_OP = 'UPDATE' AND old_json ->> 'status' IS DISTINCT FROM new_json ->> 'status' THEN
            target_action := CASE new_json ->> 'status'
                WHEN 'PLAYING' THEN 'MATCH_STARTED'
                WHEN 'COMPLETED' THEN 'MATCH_COMPLETED'
                WHEN 'CANCELLED' THEN 'MATCH_CANCELLED'
                ELSE 'MATCH_UPDATED'
            END;
        ELSE
            RETURN COALESCE(NEW, OLD);
        END IF;
    ELSIF TG_TABLE_NAME = 'match_participants' THEN
        match_id_value := COALESCE(
            (new_json ->> 'match_id')::UUID,
            (old_json ->> 'match_id')::UUID
        );
        SELECT session_id INTO target_session_id
        FROM matches
        WHERE id = match_id_value;
        target_entity_id := match_id_value;
        IF TG_OP = 'UPDATE' AND old_json ->> 'session_participant_id'
                IS DISTINCT FROM new_json ->> 'session_participant_id' THEN
            target_action := 'MATCH_PLAYER_REPLACED';
        ELSE
            RETURN COALESCE(NEW, OLD);
        END IF;
    ELSIF TG_TABLE_NAME = 'match_plans' THEN
        target_session_id := COALESCE(
            (new_json ->> 'session_id')::UUID,
            (old_json ->> 'session_id')::UUID
        );
        target_entity_id := COALESCE(
            (new_json ->> 'id')::UUID,
            (old_json ->> 'id')::UUID
        );
        IF TG_OP = 'INSERT' THEN
            target_action := 'MATCH_PLAN_CREATED';
        ELSIF old_json ->> 'session_court_id' IS DISTINCT FROM new_json ->> 'session_court_id' THEN
            target_action := 'MATCH_PLAN_MOVED';
        ELSIF old_json ->> 'status' IS DISTINCT FROM new_json ->> 'status' THEN
            target_action := CASE new_json ->> 'status'
                WHEN 'QUEUED' THEN 'MATCH_PLAN_ENQUEUED'
                WHEN 'STARTED' THEN 'MATCH_PLAN_STARTED'
                WHEN 'CANCELLED' THEN 'MATCH_PLAN_CANCELLED'
                WHEN 'PLANNED' THEN 'MATCH_PLAN_PLANNED'
                ELSE 'MATCH_PLAN_UPDATED'
            END;
        ELSIF old_json ->> 'queue_position' IS DISTINCT FROM new_json ->> 'queue_position' THEN
            target_action := 'MATCH_PLAN_REORDERED';
        ELSE
            target_action := 'MATCH_PLAN_UPDATED';
        END IF;
    ELSIF TG_TABLE_NAME = 'session_finances' THEN
        target_session_id := COALESCE(
            (new_json ->> 'session_id')::UUID,
            (old_json ->> 'session_id')::UUID
        );
        target_entity_id := target_session_id;
        target_action := 'SESSION_FINANCE_UPDATED';
    ELSIF TG_TABLE_NAME = 'session_finance_shuttle_items' THEN
        target_session_id := COALESCE(
            (new_json ->> 'session_id')::UUID,
            (old_json ->> 'session_id')::UUID
        );
        target_entity_id := COALESCE(
            (new_json ->> 'id')::UUID,
            (old_json ->> 'id')::UUID
        );
        target_action := CASE TG_OP
            WHEN 'INSERT' THEN 'FINANCE_SHUTTLE_ADDED'
            WHEN 'DELETE' THEN 'FINANCE_SHUTTLE_REMOVED'
            ELSE 'FINANCE_SHUTTLE_UPDATED'
        END;
    ELSE
        RETURN COALESCE(NEW, OLD);
    END IF;

    IF target_session_id IS NULL THEN
        RETURN COALESCE(NEW, OLD);
    END IF;

    actor_type_value := COALESCE(
        NULLIF(current_setting('app.audit_actor_type', TRUE), ''),
        'HOST_RUNTIME'
    );
    actor_ref_value := NULLIF(
        current_setting('app.audit_actor_ref', TRUE),
        ''
    );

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
        target_action,
        upper(TG_TABLE_NAME),
        target_entity_id,
        actor_type_value,
        actor_ref_value,
        safe_old,
        safe_new,
        CURRENT_TIMESTAMP
    );

    RETURN COALESCE(NEW, OLD);
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_audit_sessions
AFTER UPDATE ON sessions
FOR EACH ROW EXECUTE FUNCTION write_session_audit_event();

CREATE TRIGGER trg_audit_session_participants
AFTER UPDATE ON session_participants
FOR EACH ROW EXECUTE FUNCTION write_session_audit_event();

CREATE TRIGGER trg_audit_session_courts
AFTER INSERT OR UPDATE ON session_courts
FOR EACH ROW EXECUTE FUNCTION write_session_audit_event();

CREATE TRIGGER trg_audit_matches
AFTER UPDATE ON matches
FOR EACH ROW EXECUTE FUNCTION write_session_audit_event();

CREATE TRIGGER trg_audit_match_participants
AFTER UPDATE ON match_participants
FOR EACH ROW EXECUTE FUNCTION write_session_audit_event();

CREATE TRIGGER trg_audit_match_plans
AFTER INSERT OR UPDATE ON match_plans
FOR EACH ROW EXECUTE FUNCTION write_session_audit_event();

CREATE TRIGGER trg_audit_session_finances
AFTER INSERT OR UPDATE ON session_finances
FOR EACH ROW EXECUTE FUNCTION write_session_audit_event();

CREATE TRIGGER trg_audit_session_finance_shuttles
AFTER INSERT OR UPDATE OR DELETE ON session_finance_shuttle_items
FOR EACH ROW EXECUTE FUNCTION write_session_audit_event();
