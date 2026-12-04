-- Disposable test grants after actual proposal DDL. LOGIN roles were created
-- before Spring startup with random test credentials by the migration owner.
GRANT USAGE ON SCHEMA public, sports_private TO notify04_runtime_test, notify04_worker_test;
GRANT SELECT (id,session_id,status) ON public.matches TO notify04_worker_test;
GRANT SELECT (id,status) ON public.sessions TO notify04_worker_test;
GRANT SELECT (match_id,session_participant_id) ON public.match_participants TO notify04_worker_test;
GRANT SELECT (id,session_id,player_id) ON public.session_participants TO notify04_worker_test;
GRANT SELECT (id,display_name) ON public.players TO notify04_worker_test;
GRANT SELECT (id,name) ON public.courts TO notify04_worker_test;
GRANT SELECT, INSERT, UPDATE ON sports_private.match_call_reservations,
    sports_private.match_call_reservation_participants TO notify04_runtime_test;
GRANT SELECT, INSERT ON sports_private.turn_call_notification_generations,
    sports_private.turn_call_acknowledgements, sports_private.turn_call_notification_attempts TO notify04_runtime_test;
GRANT UPDATE (status) ON sports_private.turn_call_notification_attempts TO notify04_runtime_test;
GRANT SELECT ON sports_private.turn_calls, sports_private.turn_call_notification_generations,
    sports_private.turn_call_notification_attempts TO notify04_worker_test;
GRANT UPDATE (reminder_count,last_reminder_at,next_reminder_at,updated_at)
    ON sports_private.turn_calls TO notify04_worker_test;
GRANT UPDATE (status,claim_token,claimed_at,claim_expires_at,delivered_at,failed_at,failure_code)
    ON sports_private.turn_call_notification_attempts TO notify04_worker_test;
GRANT SELECT (id,session_participant_id,endpoint,p256dh,auth,updated_at), DELETE
    ON sports_private.player_push_subscriptions TO notify04_worker_test;
-- No owner membership, CREATE, DDL, DELETE/TRUNCATE of history or mutation of
-- Match/Session, reservation, acknowledgement or participant credentials by jobs.
