-- Test-only role fixture. Execute only in the dedicated disposable Testcontainer.
CREATE ROLE notify04_runtime_test NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
CREATE ROLE notify04_worker_test NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
GRANT USAGE ON SCHEMA public, sports_private TO notify04_runtime_test, notify04_worker_test;
GRANT SELECT ON public.matches, public.sessions, public.match_participants,
    public.session_participants, public.session_courts, public.players, public.courts
    TO notify04_runtime_test, notify04_worker_test;
-- SELECT FOR UPDATE of Match/Session requires UPDATE privilege; runtime also
-- owns normal state transitions. Worker is not allowed to update those tables.
GRANT UPDATE ON public.matches, public.sessions TO notify04_runtime_test;
GRANT SELECT, INSERT, UPDATE ON sports_private.turn_calls,
    sports_private.match_call_reservations, sports_private.match_call_reservation_participants,
    sports_private.turn_call_notification_attempts TO notify04_runtime_test;
GRANT SELECT, INSERT ON sports_private.turn_call_notification_generations,
    sports_private.turn_call_acknowledgements TO notify04_runtime_test;
GRANT SELECT, UPDATE ON sports_private.turn_calls,
    sports_private.turn_call_notification_attempts TO notify04_worker_test;
GRANT SELECT ON sports_private.turn_call_notification_generations TO notify04_worker_test;
-- No table ownership, DDL, DELETE, TRUNCATE, trigger disabling or role membership
-- is granted. Production grants and separate datasource/login remain PM gated.
