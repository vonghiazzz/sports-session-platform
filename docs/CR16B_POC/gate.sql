-- CR16B Round 3: sole SQL contract for DISPOSABLE PostgreSQL proof-of-concept.
-- NOT Flyway, NOT production. Run only through run.py in its new isolated container.
\set ON_ERROR_STOP on
BEGIN;
DO $$
BEGIN
    IF current_database() <> 'cr16b_poc'
       OR NOT EXISTS (SELECT 1 FROM pg_catalog.pg_class c
           JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace
           WHERE n.nspname='public' AND c.relname='cr16b_disposable_marker')
    THEN RAISE EXCEPTION 'DISPOSABLE DATABASE REQUIRED'; END IF;
END $$;

CREATE ROLE sports_schema_owner NOLOGIN;
CREATE ROLE sports_gate_owner NOLOGIN;
CREATE ROLE sports_audit_owner NOLOGIN;
CREATE ROLE sports_migrator LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS NOINHERIT;
CREATE ROLE sports_app_runtime LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS NOINHERIT;
CREATE ROLE sports_job_runtime LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS NOINHERIT;
CREATE ROLE sports_release_coordinator LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS NOINHERIT;
GRANT sports_schema_owner TO sports_migrator;
ALTER SCHEMA public OWNER TO sports_schema_owner;
ALTER SCHEMA sports_private OWNER TO sports_schema_owner;
REVOKE CREATE ON DATABASE cr16b_poc FROM PUBLIC;
REVOKE CREATE ON SCHEMA public, sports_private FROM PUBLIC;
REVOKE ALL ON SCHEMA sports_private FROM PUBLIC;
REVOKE ALL ON ALL TABLES IN SCHEMA public, sports_private FROM PUBLIC;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public, sports_private FROM PUBLIC;
GRANT USAGE ON SCHEMA public, sports_private TO sports_app_runtime, sports_job_runtime, sports_gate_owner;
GRANT USAGE ON SCHEMA public TO sports_audit_owner;
CREATE SCHEMA sports_ops AUTHORIZATION sports_gate_owner;
REVOKE ALL ON SCHEMA sports_ops FROM PUBLIC;
GRANT USAGE ON SCHEMA sports_ops TO sports_app_runtime, sports_job_runtime, sports_release_coordinator, sports_schema_owner;
ALTER DEFAULT PRIVILEGES FOR ROLE sports_gate_owner IN SCHEMA sports_ops REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;

-- Fixture-only Flyway metadata stand-in is not a Flyway history or migration result.
ALTER TABLE public.flyway_schema_history OWNER TO sports_schema_owner;

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'public.players',
    'public.player_sport_profiles',
    'public.venues',
    'public.courts',
    'public.sessions',
    'public.session_participants',
    'public.session_courts',
    'public.matches',
    'public.match_participants',
    'public.player_ratings',
    'public.rating_events',
    'public.match_plans',
    'public.match_plan_participants',
    'public.rating_adjustments',
    'public.session_finances',
    'public.session_finance_shuttle_items',
    'public.session_finance_participant_payments',
    'public.session_audit_events',
    'public.shuttle_catalog_presets',
    'sports_private.player_push_subscriptions',
    'sports_private.turn_calls'
  ] LOOP
    EXECUTE format('ALTER TABLE %s OWNER TO sports_schema_owner',t::regclass);
    EXECUTE format('GRANT SELECT ON %s TO sports_gate_owner',t::regclass);
    IF t = 'public.session_audit_events' THEN
      EXECUTE format('GRANT SELECT ON %s TO sports_app_runtime, sports_job_runtime',t::regclass);
    ELSE
      EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON %s TO sports_app_runtime, sports_job_runtime',t::regclass);
    END IF;
  END LOOP;
END $$;
GRANT USAGE ON SEQUENCE public.players_player_code_seq TO sports_app_runtime, sports_job_runtime;
GRANT SELECT ON public.matches TO sports_audit_owner;
GRANT INSERT ON public.session_audit_events TO sports_audit_owner;
ALTER FUNCTION public.write_session_audit_event() OWNER TO sports_audit_owner;
ALTER FUNCTION public.write_session_audit_event() SECURITY DEFINER;
ALTER FUNCTION public.write_session_audit_event() SET search_path TO pg_catalog, public, pg_temp;
ALTER FUNCTION public.write_session_finance_payment_audit_event() OWNER TO sports_audit_owner;
ALTER FUNCTION public.write_session_finance_payment_audit_event() SECURITY DEFINER;
ALTER FUNCTION public.write_session_finance_payment_audit_event() SET search_path TO pg_catalog, public, pg_temp;
REVOKE ALL ON FUNCTION public.write_session_audit_event(), public.write_session_finance_payment_audit_event() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.write_session_audit_event(), public.write_session_finance_payment_audit_event() TO sports_schema_owner;

SET ROLE sports_gate_owner;
CREATE TABLE sports_ops.release_gate_state (
  singleton_key smallint PRIMARY KEY CHECK (singleton_key=1),
  mode text NOT NULL CHECK (mode IN ('OPEN','QUIESCE_REQUESTED','DRAINING','DEPLOYING','VERIFYING','RECOVERY_REQUIRED','EMERGENCY_DEPLOYING')),
  state_version bigint NOT NULL DEFAULT 0 CHECK (state_version>=0),
  release_id uuid, release_class text CHECK (release_class IN ('SAFE_FRONTEND','BACKWARD_COMPATIBLE_BACKEND','RISKY_BACKEND','EXPAND_MIGRATION','CONTRACT_MIGRATION','EMERGENCY_SECURITY')),
  source_commit_sha text CHECK (source_commit_sha ~ '^[0-9a-f]{40}$'),
  artifact_digest text CHECK (artifact_digest ~ '^sha256:[0-9a-f]{64}$'),
  target_services text[] NOT NULL DEFAULT '{}',
  requested_by text, reason text, incident_id text,
  lease_owner text, lease_expires_at timestamptz, heartbeat_at timestamptz,
  active_session_count bigint CHECK (active_session_count>=0),
  active_state_anomaly_count bigint CHECK (active_state_anomaly_count>=0),
  active_state_observed_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
INSERT INTO sports_ops.release_gate_state(singleton_key,mode) VALUES(1,'OPEN');

CREATE TABLE sports_ops.release_gate_audit (
  event_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  release_id uuid NOT NULL, state_version bigint NOT NULL,
  previous_mode text NOT NULL, new_mode text NOT NULL,
  actor_ref text NOT NULL, source_commit_sha text NOT NULL, artifact_digest text NOT NULL,
  release_class text NOT NULL, target_services text[] NOT NULL, reason text NOT NULL,
  incident_id text, approver_one_ref text, approver_two_ref text,
  active_session_count bigint, anomaly_count bigint, observed_at timestamptz,
  occurred_at timestamptz NOT NULL DEFAULT clock_timestamp()
);

CREATE FUNCTION sports_ops.require_read_committed() RETURNS void
LANGUAGE plpgsql VOLATILE SET search_path = pg_catalog, pg_temp AS $$
BEGIN
  IF current_setting('transaction_isolation') <> 'read committed' THEN
    RAISE EXCEPTION USING ERRCODE='25000', MESSAGE='SPORTS_RELEASE_GATE_ISOLATION_REQUIRED';
  END IF;
END $$;

-- Call once at entry to EVERY business write transaction, before any domain lock,
-- SELECT FOR UPDATE, rating advisory lock, or DML. Triggers are mandatory backstops.
CREATE FUNCTION sports_ops.enter_write() RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE gate_mode text;
BEGIN
  PERFORM sports_ops.require_read_committed();
  PERFORM pg_catalog.pg_advisory_xact_lock_shared(16416,1);
  -- Separate SPI query AFTER lock; VOLATILE + READ COMMITTED is required.
  SELECT mode INTO gate_mode FROM sports_ops.release_gate_state WHERE singleton_key=1;
  IF gate_mode IS NULL OR gate_mode NOT IN ('OPEN','QUIESCE_REQUESTED') THEN
    RAISE EXCEPTION USING ERRCODE='55P03', MESSAGE='SPORTS_RELEASE_GATE_CLOSED';
  END IF;
END $$;

CREATE FUNCTION sports_ops.guard_business_write() RETURNS trigger
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
BEGIN
  PERFORM sports_ops.enter_write();
  IF TG_LEVEL='STATEMENT' THEN RETURN NULL; END IF;
  IF TG_OP='DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END $$;

CREATE FUNCTION sports_ops.guard_session_start() RETURNS trigger
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE gate_mode text; starts boolean;
BEGIN
  IF TG_OP='INSERT' THEN starts := NEW.status='IN_PROGRESS';
  ELSE starts := NEW.status='IN_PROGRESS' AND OLD.status IS DISTINCT FROM NEW.status; END IF;
  IF starts THEN
    PERFORM sports_ops.require_read_committed();
    PERFORM pg_catalog.pg_advisory_xact_lock_shared(16416,2);
    -- Never read before lock acquisition; not STABLE/IMMUTABLE.
    SELECT mode INTO gate_mode FROM sports_ops.release_gate_state WHERE singleton_key=1;
    IF gate_mode IS DISTINCT FROM 'OPEN' THEN
      RAISE EXCEPTION USING ERRCODE='55P03', MESSAGE='SPORTS_SESSION_START_BLOCKED_BY_RELEASE_GATE';
    END IF;
  END IF;
  RETURN NEW;
END $$;

CREATE FUNCTION sports_ops.reject_truncate() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, pg_temp AS $$
BEGIN
  RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='SPORTS_RELEASE_GATE_TRUNCATE_FORBIDDEN';
END $$;

CREATE FUNCTION sports_ops.reject_audit_mutation() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, pg_temp AS $$
BEGIN
  RAISE EXCEPTION USING ERRCODE='42501', MESSAGE='SPORTS_RELEASE_AUDIT_IS_APPEND_ONLY';
END $$;

CREATE TRIGGER trg_audit_no_change BEFORE UPDATE OR DELETE ON sports_ops.release_gate_audit
FOR EACH ROW EXECUTE FUNCTION sports_ops.reject_audit_mutation();
CREATE TRIGGER trg_audit_no_truncate BEFORE TRUNCATE ON sports_ops.release_gate_audit
FOR EACH STATEMENT EXECUTE FUNCTION sports_ops.reject_audit_mutation();

-- One statement / one observation. Caller must also verify writer identity;
-- pg_is_in_recovery() alone does not authenticate a server.
CREATE FUNCTION sports_ops.observe() RETURNS TABLE (
  observation_status text, active_session_count bigint, anomaly_count bigint,
  observed_at timestamptz, database_name name, server_address text,
  server_port integer, is_replica boolean
)
LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $observe$
WITH server_observation AS MATERIALIZED (
    SELECT pg_catalog.pg_is_in_recovery() AS is_replica,
           pg_catalog.clock_timestamp() AS observed_at,
           pg_catalog.current_database() AS database_name,
           pg_catalog.inet_server_addr()::text AS server_address,
           pg_catalog.inet_server_port() AS server_port
),
active_session_ids AS MATERIALIZED (
    SELECT s.id AS session_id
      FROM public.sessions s
     WHERE s.status = 'IN_PROGRESS'
    UNION
    SELECT m.session_id
      FROM public.matches m
     WHERE m.status = 'PLAYING'
    UNION
    SELECT p.session_id
      FROM public.session_participants p
     WHERE p.status = 'PLAYING'
    UNION
    SELECT c.session_id
      FROM public.session_courts c
     WHERE c.status = 'PLAYING'
),
reference_anomalies AS MATERIALIZED (
    SELECT 'playing_child.non_active_parent'::text AS source
      FROM active_session_ids a
      LEFT JOIN public.sessions s ON s.id = a.session_id
     WHERE s.id IS NULL OR s.status <> 'IN_PROGRESS'

    UNION ALL
    SELECT 'sessions.venue_id'::text AS source
      FROM public.sessions s
      LEFT JOIN public.venues v ON v.id = s.venue_id
     WHERE v.id IS NULL

    UNION ALL
    SELECT 'session_participants.parent_or_player'
      FROM public.session_participants p
      LEFT JOIN public.sessions s ON s.id = p.session_id
      LEFT JOIN public.players pl ON pl.id = p.player_id
     WHERE s.id IS NULL OR pl.id IS NULL

    UNION ALL
    SELECT 'session_courts.parent_or_court'
      FROM public.session_courts sc
      LEFT JOIN public.sessions s ON s.id = sc.session_id
      LEFT JOIN public.courts c ON c.id = sc.court_id
     WHERE s.id IS NULL OR c.id IS NULL OR c.venue_id <> s.venue_id

    UNION ALL
    SELECT 'matches.parent_or_session_court'
      FROM public.matches m
      LEFT JOIN public.sessions s ON s.id = m.session_id
      LEFT JOIN public.session_courts sc
        ON sc.id = m.session_court_id AND sc.session_id = m.session_id
     WHERE s.id IS NULL OR sc.id IS NULL

    UNION ALL
    SELECT 'match_participants.cross_session'
      FROM public.match_participants mp
      LEFT JOIN public.matches m ON m.id = mp.match_id
      LEFT JOIN public.session_participants sp
        ON sp.id = mp.session_participant_id
     WHERE m.id IS NULL OR sp.id IS NULL OR sp.session_id <> m.session_id

    UNION ALL
    SELECT 'match_plans.cross_session'
      FROM public.match_plans mp
      LEFT JOIN public.sessions s ON s.id = mp.session_id
      LEFT JOIN public.session_courts sc
        ON sc.id = mp.session_court_id AND sc.session_id = mp.session_id
      LEFT JOIN public.matches m
        ON m.id = mp.started_match_id AND m.session_id = mp.session_id
     WHERE s.id IS NULL OR sc.id IS NULL
        OR (mp.started_match_id IS NOT NULL AND m.id IS NULL)

    UNION ALL
    SELECT 'match_plan_participants.cross_session'
      FROM public.match_plan_participants mpp
      LEFT JOIN public.match_plans mp
        ON mp.id = mpp.match_plan_id AND mp.session_id = mpp.session_id
      LEFT JOIN public.session_participants sp
        ON sp.id = mpp.session_participant_id AND sp.session_id = mpp.session_id
     WHERE mp.id IS NULL OR sp.id IS NULL

    UNION ALL
    SELECT 'courts.venue'
      FROM public.courts c
      LEFT JOIN public.venues v ON v.id = c.venue_id
     WHERE v.id IS NULL

    UNION ALL
    SELECT 'player_sport_profiles.player'
      FROM public.player_sport_profiles psp
      LEFT JOIN public.players p ON p.id = psp.player_id
     WHERE p.id IS NULL

    UNION ALL
    SELECT 'player_ratings.player'
      FROM public.player_ratings pr
      LEFT JOIN public.players p ON p.id = pr.player_id
     WHERE p.id IS NULL

    UNION ALL
    SELECT 'session_finances.parent'
      FROM public.session_finances f
      LEFT JOIN public.sessions s ON s.id = f.session_id
     WHERE s.id IS NULL

    UNION ALL
    SELECT 'finance_shuttle_items.parent'
      FROM public.session_finance_shuttle_items i
      LEFT JOIN public.session_finances f ON f.session_id = i.session_id
     WHERE f.session_id IS NULL

    UNION ALL
    SELECT 'finance_payments.cross_session'
      FROM public.session_finance_participant_payments p
      LEFT JOIN public.session_finances f ON f.session_id = p.session_id
      LEFT JOIN public.session_participants sp
        ON sp.id = p.session_participant_id AND sp.session_id = p.session_id
     WHERE f.session_id IS NULL OR sp.id IS NULL

    UNION ALL
    SELECT 'session_audit_events.parent'
      FROM public.session_audit_events a
      LEFT JOIN public.sessions s ON s.id = a.session_id
     WHERE s.id IS NULL

    UNION ALL
    SELECT 'turn_calls.cross_session'
      FROM sports_private.turn_calls tc
      LEFT JOIN public.sessions s ON s.id = tc.session_id
      LEFT JOIN public.matches m
        ON m.id = tc.match_id AND m.session_id = tc.session_id
      LEFT JOIN public.session_participants sp
        ON sp.id = tc.session_participant_id AND sp.session_id = tc.session_id
      LEFT JOIN public.players p
        ON p.id = tc.player_id AND p.id = sp.player_id
      LEFT JOIN public.courts c ON c.id = tc.court_id
     WHERE s.id IS NULL OR m.id IS NULL OR sp.id IS NULL OR p.id IS NULL
        OR (tc.court_id IS NOT NULL AND
            (c.id IS NULL OR c.venue_id IS DISTINCT FROM s.venue_id
             OR NOT EXISTS (
                SELECT 1 FROM public.session_courts sc
                WHERE sc.session_id = tc.session_id AND sc.court_id = tc.court_id
             )))

    UNION ALL
    SELECT 'push_subscription.participant'
      FROM sports_private.player_push_subscriptions ps
      LEFT JOIN public.session_participants sp
        ON sp.id = ps.session_participant_id
     WHERE sp.id IS NULL

    UNION ALL
    SELECT 'rating_event.references'
      FROM public.rating_events re
      LEFT JOIN public.player_ratings pr ON pr.id = re.player_rating_id
      LEFT JOIN public.matches m ON m.id = re.match_id
     WHERE pr.id IS NULL OR m.id IS NULL
        OR NOT EXISTS (
            SELECT 1
              FROM public.match_participants mp
              JOIN public.session_participants sp
                ON sp.id = mp.session_participant_id
             WHERE mp.match_id = re.match_id
               AND sp.player_id = pr.player_id
        )

    UNION ALL
    SELECT 'rating_adjustment.parent'
      FROM public.rating_adjustments ra
      LEFT JOIN public.player_ratings pr ON pr.id = ra.player_rating_id
     WHERE pr.id IS NULL
),
active_count AS (
    SELECT COUNT(DISTINCT session_id)::bigint AS value
      FROM active_session_ids
),
anomaly_count AS (
    SELECT COUNT(*)::bigint AS value
      FROM reference_anomalies
)
SELECT
    CASE WHEN server.is_replica OR anomaly.value > 0
         THEN 'UNKNOWN' ELSE 'KNOWN' END AS observation_status,
    CASE WHEN server.is_replica OR anomaly.value > 0
         THEN NULL ELSE active.value END AS active_session_count,
    anomaly.value AS anomaly_count,
    server.observed_at,
    server.database_name,
    server.server_address,
    server.server_port,
    server.is_replica
FROM server_observation server
CROSS JOIN active_count active
CROSS JOIN anomaly_count anomaly;
$observe$;

CREATE FUNCTION sports_ops.quiesce(p_release uuid,p_version bigint,p_sha text,p_digest text,p_reason text)
RETURNS bigint LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE s sports_ops.release_gate_state%ROWTYPE;
BEGIN
  PERFORM sports_ops.require_read_committed();
  PERFORM pg_catalog.pg_advisory_xact_lock(16416,2);
  SELECT * INTO STRICT s FROM sports_ops.release_gate_state WHERE singleton_key=1 FOR UPDATE;
  IF s.mode <> 'OPEN' OR s.state_version IS DISTINCT FROM p_version OR p_release IS NULL
     OR p_sha IS NULL OR p_digest IS NULL OR coalesce(btrim(p_reason),'')='' THEN
    RAISE EXCEPTION 'INVALID_QUIESCE';
  END IF;
  UPDATE sports_ops.release_gate_state SET mode='QUIESCE_REQUESTED',state_version=s.state_version+1,
    release_id=p_release,release_class='RISKY_BACKEND',source_commit_sha=p_sha,artifact_digest=p_digest,
    reason=p_reason,requested_by=session_user,target_services=ARRAY['backend'],
    active_session_count=NULL,active_state_anomaly_count=NULL,active_state_observed_at=NULL,
    updated_at=clock_timestamp() WHERE singleton_key=1;
  INSERT INTO sports_ops.release_gate_audit(release_id,state_version,previous_mode,new_mode,actor_ref,
    source_commit_sha,artifact_digest,release_class,target_services,reason)
  VALUES(p_release,s.state_version+1,'OPEN','QUIESCE_REQUESTED',session_user,p_sha,p_digest,
    'RISKY_BACKEND',ARRAY['backend'],p_reason);
  RETURN s.state_version+1;
END $$;

CREATE FUNCTION sports_ops.drain(p_release uuid,p_version bigint)
RETURNS bigint LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE s sports_ops.release_gate_state%ROWTYPE; o record;
BEGIN
  PERFORM sports_ops.require_read_committed();
  PERFORM pg_catalog.pg_advisory_xact_lock(16416,1);
  SELECT * INTO STRICT s FROM sports_ops.release_gate_state WHERE singleton_key=1 FOR UPDATE;
  IF s.mode <> 'QUIESCE_REQUESTED' OR s.release_id IS DISTINCT FROM p_release
      OR s.state_version IS DISTINCT FROM p_version THEN RAISE EXCEPTION 'INVALID_DRAIN'; END IF;
  -- Fresh SPI statement after waiting on exclusive W; one observation for count and anomaly.
  SELECT * INTO STRICT o FROM sports_ops.observe();
  IF o.observation_status IS DISTINCT FROM 'KNOWN' OR o.active_session_count IS DISTINCT FROM 0::bigint
     OR o.anomaly_count IS DISTINCT FROM 0::bigint OR o.is_replica IS DISTINCT FROM false THEN
    RAISE EXCEPTION 'DRAIN_NO_GO';
  END IF;
  UPDATE sports_ops.release_gate_state SET mode='DRAINING',state_version=s.state_version+1,
    active_session_count=o.active_session_count,active_state_anomaly_count=o.anomaly_count,
    active_state_observed_at=o.observed_at,updated_at=clock_timestamp() WHERE singleton_key=1;
  INSERT INTO sports_ops.release_gate_audit(release_id,state_version,previous_mode,new_mode,actor_ref,
    source_commit_sha,artifact_digest,release_class,target_services,reason,active_session_count,anomaly_count,observed_at)
  VALUES(p_release,s.state_version+1,'QUIESCE_REQUESTED','DRAINING',session_user,s.source_commit_sha,
    s.artifact_digest,s.release_class,s.target_services,s.reason,o.active_session_count,o.anomaly_count,o.observed_at);
  RETURN s.state_version+1;
END $$;

-- No production deploy/reopen/emergency transition functions in this bounded POC.
-- Fixture reset is privileged test administration, never a coordinator capability.
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA sports_ops FROM PUBLIC;
GRANT EXECUTE ON FUNCTION sports_ops.enter_write() TO sports_app_runtime,sports_job_runtime;
GRANT EXECUTE ON FUNCTION sports_ops.observe(), sports_ops.quiesce(uuid,bigint,text,text,text),
    sports_ops.drain(uuid,bigint) TO sports_release_coordinator;
GRANT EXECUTE ON FUNCTION sports_ops.guard_business_write(),sports_ops.guard_session_start(),
    sports_ops.reject_truncate() TO sports_schema_owner;
RESET ROLE;

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'public.players',
    'public.player_sport_profiles',
    'public.venues',
    'public.courts',
    'public.sessions',
    'public.session_participants',
    'public.session_courts',
    'public.matches',
    'public.match_participants',
    'public.player_ratings',
    'public.rating_events',
    'public.match_plans',
    'public.match_plan_participants',
    'public.rating_adjustments',
    'public.session_finances',
    'public.session_finance_shuttle_items',
    'public.session_finance_participant_payments',
    'public.session_audit_events',
    'public.shuttle_catalog_presets',
    'sports_private.player_push_subscriptions',
    'sports_private.turn_calls'
  ] LOOP
    EXECUTE format('CREATE TRIGGER trg_00_release_write_statement BEFORE INSERT OR UPDATE OR DELETE ON %s FOR EACH STATEMENT EXECUTE FUNCTION sports_ops.guard_business_write()',t::regclass);
    EXECUTE format('CREATE TRIGGER trg_01_release_write_barrier BEFORE INSERT OR UPDATE OR DELETE ON %s FOR EACH ROW EXECUTE FUNCTION sports_ops.guard_business_write()',t::regclass);
    EXECUTE format('CREATE TRIGGER trg_00_release_no_truncate BEFORE TRUNCATE ON %s FOR EACH STATEMENT EXECUTE FUNCTION sports_ops.reject_truncate()',t::regclass);
  END LOOP;
END $$;
CREATE TRIGGER trg_02_release_session_admission BEFORE INSERT OR UPDATE ON public.sessions
FOR EACH ROW EXECUTE FUNCTION sports_ops.guard_session_start();
COMMIT;
