-- Synthetic fixture only, run as sports_app_runtime against the new container.
\set ON_ERROR_STOP on
BEGIN;
SELECT sports_ops.enter_write();
INSERT INTO public.venues(id,name,active,created_at,updated_at)
VALUES ('00000000-0000-0000-0000-000000000001','Fixture Venue',true,now(),now());
INSERT INTO public.courts(id,venue_id,name,sport_code,active,created_at,updated_at)
VALUES ('00000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000001','Court 1','BADMINTON',true,now(),now()),
       ('00000000-0000-0000-0000-000000000003','00000000-0000-0000-0000-000000000001','Court 2','BADMINTON',true,now(),now());
INSERT INTO public.sessions(id,venue_id,title,sport_code,match_format,planned_start_at,planned_end_at,status,version,created_at,updated_at)
VALUES ('00000000-0000-0000-0000-000000000011','00000000-0000-0000-0000-000000000001','A','BADMINTON','DOUBLES',now(),now()+interval '2 hours','PLANNED',0,now(),now()),
       ('00000000-0000-0000-0000-000000000012','00000000-0000-0000-0000-000000000001','B','BADMINTON','DOUBLES',now(),now()+interval '2 hours','PLANNED',0,now(),now());
INSERT INTO public.session_courts(id,session_id,court_id,status,added_at,version,created_at,updated_at)
VALUES ('00000000-0000-0000-0000-000000000021','00000000-0000-0000-0000-000000000011','00000000-0000-0000-0000-000000000002','AVAILABLE',now(),0,now(),now()),
       ('00000000-0000-0000-0000-000000000022','00000000-0000-0000-0000-000000000012','00000000-0000-0000-0000-000000000003','AVAILABLE',now(),0,now(),now());
INSERT INTO public.players(id,display_name,created_at,updated_at)
VALUES ('00000000-0000-0000-0000-000000000031','Fixture Player',now(),now());
INSERT INTO public.session_participants(id,session_id,player_id,status,joined_at,total_paused_seconds,version,created_at,updated_at,participant_code,personal_access_token)
VALUES ('00000000-0000-0000-0000-000000000041','00000000-0000-0000-0000-000000000012','00000000-0000-0000-0000-000000000031','REGISTERED',now(),0,0,now(),now(),1,gen_random_uuid());
INSERT INTO sports_private.player_push_subscriptions(id,session_participant_id,endpoint,p256dh,auth,created_at,updated_at)
VALUES ('00000000-0000-0000-0000-000000000051','00000000-0000-0000-0000-000000000041','https://example.invalid/fixture','synthetic','synthetic',now(),now());
INSERT INTO public.session_finances(session_id) VALUES ('00000000-0000-0000-0000-000000000012');
INSERT INTO public.session_finance_participant_payments(session_id,session_participant_id,amount_owed,amount_paid)
VALUES ('00000000-0000-0000-0000-000000000012','00000000-0000-0000-0000-000000000041',50000,0);
COMMIT;
