-- Test-only legacy V18 data. No production or external connections.
INSERT INTO public.venues(id,name,active,created_at,updated_at)
VALUES ('10000000-0000-0000-0000-000000000001','Fixture venue',true,now(),now());
INSERT INTO public.courts(id,venue_id,name,sport_code,active,created_at,updated_at)
VALUES ('20000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001','Fixture court','BADMINTON',true,now(),now());
INSERT INTO public.sessions(id,venue_id,title,sport_code,match_format,planned_start_at,planned_end_at,status,started_at,version,created_at,updated_at)
VALUES ('30000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001','Legacy fixture','BADMINTON','DOUBLES',now()-interval '1 hour',now()+interval '1 hour','IN_PROGRESS',now()-interval '1 hour',0,now()-interval '1 hour',now());
INSERT INTO public.session_courts(id,session_id,court_id,status,added_at,version,created_at,updated_at)
VALUES ('40000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001','PLAYING',now()-interval '1 hour',0,now()-interval '1 hour',now());
INSERT INTO public.players(id,display_name,created_at,updated_at)
SELECT gen_random_uuid(),'Fixture player '||n,now(),now() FROM generate_series(1,4) n;
INSERT INTO public.session_participants(id,session_id,player_id,status,joined_at,checked_in_at,total_paused_seconds,version,created_at,updated_at,participant_code,personal_access_token)
SELECT gen_random_uuid(),'30000000-0000-0000-0000-000000000001',id,'PLAYING',now()-interval '1 hour',now()-interval '1 hour',0,0,now()-interval '1 hour',now(),row_number() over(order by display_name),gen_random_uuid()
FROM public.players;
INSERT INTO public.matches(id,session_id,session_court_id,status,source,result_version,created_at,started_at,updated_at,version)
VALUES ('50000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-000000000001','PLAYING','MANUAL',0,now()-interval '1 minute',now()-interval '1 minute',now(),0);
INSERT INTO public.match_participants(id,match_id,session_participant_id,team_side,team_slot)
SELECT gen_random_uuid(),'50000000-0000-0000-0000-000000000001',id,
CASE WHEN participant_code<=2 THEN 'A' ELSE 'B' END, ((participant_code-1)%2)+1
FROM public.session_participants;
INSERT INTO sports_private.turn_calls(id,match_id,session_id,session_participant_id,player_id,court_id,created_at,acknowledged_at,arrived_at,expires_at,next_reminder_at,reminder_count,last_reminder_at,updated_at)
SELECT gen_random_uuid(),'50000000-0000-0000-0000-000000000001',session_id,id,player_id,'20000000-0000-0000-0000-000000000001',
now()-interval '60 seconds',
CASE WHEN participant_code=1 THEN now()-interval '55 seconds' END,
CASE WHEN participant_code=2 THEN now()-interval '50 seconds' END,
now()-interval '30 seconds',
CASE WHEN participant_code>=3 THEN now()-interval '50 seconds' END,1,now()-interval '60 seconds',now()
FROM public.session_participants;
