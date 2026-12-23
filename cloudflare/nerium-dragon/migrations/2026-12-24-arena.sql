CREATE TABLE community.dragon_matches(
 mid uuid PRIMARY KEY, a bigint NOT NULL REFERENCES community.dragon_accounts(game_user_id) ON DELETE CASCADE, b bigint NOT NULL REFERENCES community.dragon_accounts(game_user_id) ON DELETE CASCADE CHECK(a<>b), rounds jsonb NOT NULL,
 created timestamptz NOT NULL DEFAULT now(), sent timestamptz, expires timestamptz NOT NULL,
 aa int DEFAULT 0, bb int DEFAULT 0, sa int DEFAULT 0, sb int DEFAULT 0,
 ta bigint NOT NULL DEFAULT 0, tb bigint NOT NULL DEFAULT 0,
 finished timestamptz, da int DEFAULT 0, db int DEFAULT 0, reminded boolean DEFAULT false);
CREATE INDEX dragon_sent ON community.dragon_matches(a,created);
CREATE INDEX dragon_received ON community.dragon_matches(b,sent);
CREATE INDEX dragon_due ON community.dragon_matches(expires) WHERE finished IS NULL;
CREATE TABLE community.dragon_devices(endpoint text PRIMARY KEY, uid bigint NOT NULL REFERENCES community.dragon_accounts(game_user_id) ON DELETE CASCADE, subscription jsonb NOT NULL, prefs jsonb NOT NULL);
CREATE INDEX dragon_device_user ON community.dragon_devices(uid);
CREATE TABLE community.dragon_news(id text PRIMARY KEY, body text NOT NULL, published timestamptz DEFAULT now());
GRANT SELECT,INSERT,UPDATE,DELETE ON community.dragon_devices,community.dragon_news TO community_app;
GRANT SELECT ON community.dragon_matches TO community_app;
CREATE OR REPLACE FUNCTION community.dragon_round(uid bigint, op text, keyid uuid, args jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=community,pg_temp AS $arena$
DECLARE
 m dragon_matches%ROWTYPE; st jsonb; dm jsonb; who bigint; other bigint; n int; idx int; elapsed bigint;
 today date:=(now() AT TIME ZONE 'UTC')::date; reset_at timestamptz:=(today+1)::timestamp AT TIME ZONE 'UTC';
 wk date:=date_trunc('week',today::timestamp)::date; delta int; win bigint; loss bigint; reward int; penalty int;
 correct int; ch dragon_accounts%ROWTYPE; rt dragon_accounts%ROWTYPE;
BEGIN
 IF op='start' THEN
  IF today<'2026-12-24' OR jsonb_array_length(args->'rounds')<>5 THEN RETURN '{"error":"inactive"}'; END IF;
  SELECT game_user_id INTO other FROM dragon_accounts WHERE lower(username)=lower(args->>'rival');
  IF other IS NULL OR other=uid THEN RETURN '{"error":"rival"}'; END IF;
  PERFORM 1 FROM dragon_game_states WHERE game_user_id IN(uid,other) ORDER BY game_user_id FOR UPDATE;
  IF EXISTS(SELECT FROM dragon_matches WHERE mid=keyid AND a=uid) THEN RETURN '{"ok":true}'; END IF;
  IF NOT EXISTS(SELECT FROM dragon_game_states WHERE game_user_id=other AND state->>'duelsPaused' IS DISTINCT FROM 'true') THEN RETURN '{"error":"paused"}'; END IF;
  SELECT state INTO STRICT st FROM dragon_game_states WHERE game_user_id=uid;
  SELECT count(*) INTO n FROM dragon_matches WHERE a=uid AND created>=reset_at-interval '24 hours';
  IF n>=5+(CASE WHEN st->>'bonusDuelDate'=today::text THEN coalesce((st->>'bonusDuels')::int,0) ELSE 0 END) THEN RETURN '{"error":"limit"}'; END IF;
  INSERT INTO dragon_matches(mid,a,b,rounds,sent,expires)
  VALUES(keyid,uid,other,args->'rounds',now(),least(now()+interval '12 hours',reset_at));
  RETURN jsonb_build_object('ok',true,'notify',other::text);
 END IF;
 SELECT * INTO m FROM dragon_matches WHERE mid=keyid FOR UPDATE;
 IF NOT FOUND OR (uid<>m.a AND (uid<>m.b OR m.sent IS NULL) AND op<>'expire') THEN RETURN '{"error":"missing"}'; END IF;
 IF m.finished IS NOT NULL THEN RETURN '{"ok":true}'; END IF;
 IF now()<m.expires THEN
  IF op='expire' THEN RETURN '{"ok":true}'; END IF;
  idx:=CASE WHEN uid=m.a THEN m.aa ELSE m.bb END;
  IF idx>=5 OR idx IS DISTINCT FROM (args->>'idx')::int THEN RETURN '{"ok":true}'; END IF;
  elapsed:=(args->>'ms')::bigint;
  IF elapsed IS NULL OR elapsed NOT BETWEEN 1 AND 43200000 THEN RETURN '{"error":"invalid"}'; END IF;
  correct:=CASE WHEN m.rounds->idx->'solution'=args->'answer' THEN 1 ELSE 0 END;
  IF uid=m.a THEN
   m.aa:=m.aa+1; m.sa:=m.sa+correct; m.ta:=m.ta+elapsed;
  ELSE
   m.bb:=m.bb+1; m.sb:=m.sb+correct; m.tb:=m.tb+elapsed;
  END IF;
  UPDATE dragon_matches SET aa=m.aa,bb=m.bb,sa=m.sa,sb=m.sb,ta=m.ta,tb=m.tb WHERE mid=m.mid;
  IF m.aa<5 OR m.bb<5 THEN RETURN '{"ok":true}'::jsonb; END IF;
 END IF;
 IF m.sent IS NULL THEN
  UPDATE dragon_matches SET finished=now() WHERE mid=m.mid;
  RETURN '{"ok":true}';
 END IF;
 wk:=date_trunc('week',m.sent AT TIME ZONE 'UTC')::date;
 PERFORM 1 FROM dragon_game_states WHERE game_user_id IN(m.a,m.b) ORDER BY game_user_id FOR UPDATE;
 IF m.sa<>m.sb OR m.ta<>m.tb THEN
  win:=CASE WHEN m.sa>m.sb OR (m.sa=m.sb AND (m.tb=0 OR (m.ta>0 AND m.ta<m.tb))) THEN m.a ELSE m.b END;
  loss:=CASE WHEN win=m.a THEN m.b ELSE m.a END;
  SELECT greatest(0,(state->>'points')::bigint) INTO n FROM dragon_game_states WHERE game_user_id=loss;
  reward:=85+round(n*0.02); penalty:=least(n,15);
  m.da:=CASE WHEN win=m.a THEN reward ELSE -penalty END;
  m.db:=CASE WHEN win=m.b THEN reward ELSE -penalty END;
  SELECT * INTO STRICT ch FROM dragon_accounts WHERE game_user_id=m.a;
  SELECT * INTO STRICT rt FROM dragon_accounts WHERE game_user_id=m.b;
  INSERT INTO dragon_duel_history(duel_id,week_start_utc,challenger_game_user_id,opponent_game_user_id,challenger_username,challenger_display_name,opponent_username,opponent_display_name,challenger_won,winner_xp_awarded,loser_xp_lost,settlement)
  VALUES(m.mid,wk,m.a,m.b,ch.username,ch.display_name,rt.username,rt.display_name,win=m.a,reward,penalty,jsonb_build_object('a',m.sa,'b',m.sb,'ta',m.ta,'tb',m.tb));
 END IF;
 FOREACH who IN ARRAY ARRAY[m.a,m.b] LOOP
  SELECT state INTO STRICT st FROM dragon_game_states WHERE game_user_id=who;
  delta:=CASE WHEN who=m.a THEN m.da ELSE m.db END;
  IF coalesce(st->>'seasonStartUtc','')>wk::text THEN CONTINUE; END IF;
  dm:=coalesce(st->'dailyMissions','{}');
  IF who=win AND dm->>'date'=today::text AND (m.sent AT TIME ZONE 'UTC')::date=today THEN
    dm:=dm||jsonb_build_object('duelsWonToday',coalesce((dm->>'duelsWonToday')::int,0)+1);
  END IF;
  UPDATE dragon_game_states SET state=st||jsonb_build_object(
   'duelBalance',coalesce((st->>'duelBalance')::int,0)+delta,
   'points',greatest(0,coalesce((st->>'points')::bigint,0)+delta),
   'weeklyPoints',greatest(0,coalesce((st->>'weeklyPoints')::bigint,0)+delta),
   'duelsPlayed',coalesce((st->>'duelsPlayed')::int,0)+1,
   'duelsWon',coalesce((st->>'duelsWon')::int,0)+CASE WHEN who=win THEN 1 ELSE 0 END,
   'dailyMissions',dm),updated_at=now() WHERE game_user_id=who;
 END LOOP;
 UPDATE dragon_matches SET finished=now(),da=m.da,db=m.db WHERE mid=m.mid;
 RETURN jsonb_build_object('ok',true,'done',jsonb_build_array(m.a::text,m.b::text));
END $arena$;
REVOKE ALL ON FUNCTION community.dragon_round(bigint,text,uuid,jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION community.dragon_round(bigint,text,uuid,jsonb) TO community_app;
CREATE OR REPLACE FUNCTION community.dragon_tick() RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=community,pg_temp AS $tick$
DECLARE r record; messages jsonb:='[]'; reply jsonb;
BEGIN
 FOR r IN SELECT mid FROM dragon_matches WHERE finished IS NULL AND expires<=now() ORDER BY expires,mid FOR UPDATE SKIP LOCKED LOOP
  reply:=dragon_round(0,'expire',r.mid,'{}');
  IF reply?'done' THEN messages:=messages||jsonb_build_array(reply||jsonb_build_object('mid',r.mid)); END IF;
 END LOOP;
 FOR r IN UPDATE dragon_matches SET reminded=true WHERE finished IS NULL AND NOT reminded AND sent IS NOT NULL AND expires<=now()+interval '1 hour' AND expires>now() AND sent<now()-interval '5 minutes' RETURNING mid,a,b,aa,bb LOOP
  IF r.aa<5 THEN messages:=messages||jsonb_build_array(jsonb_build_object('mid',r.mid,'remind',r.a::text)); END IF;
  IF r.bb<5 THEN messages:=messages||jsonb_build_array(jsonb_build_object('mid',r.mid,'remind',r.b::text)); END IF;
 END LOOP;
 DELETE FROM dragon_matches WHERE created<(date_trunc('week',now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC') AND finished IS NOT NULL;
 RETURN messages;
END $tick$;
REVOKE ALL ON FUNCTION community.dragon_tick() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION community.dragon_tick() TO community_app;
