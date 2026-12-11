-- Weekly Dragon duel settlement and log.
-- The API shows the current UTC week; older rows are pruned by the weekly Worker schedule.
CREATE TABLE IF NOT EXISTS community.dragon_duel_history (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  duel_id uuid NOT NULL UNIQUE,
  week_start_utc date NOT NULL,
  challenger_game_user_id bigint NOT NULL REFERENCES community.dragon_accounts(game_user_id) ON DELETE CASCADE,
  opponent_game_user_id bigint NOT NULL REFERENCES community.dragon_accounts(game_user_id) ON DELETE CASCADE,
  challenger_username text NOT NULL,
  challenger_display_name text NOT NULL,
  opponent_username text NOT NULL,
  opponent_display_name text NOT NULL,
  challenger_won boolean NOT NULL,
  winner_xp_awarded integer NOT NULL CHECK (winner_xp_awarded >= 85),
  loser_xp_lost integer NOT NULL CHECK (loser_xp_lost BETWEEN 0 AND 15),
  settlement jsonb NOT NULL CHECK (jsonb_typeof(settlement) = 'object'),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT dragon_duel_history_no_self_duel CHECK (challenger_game_user_id <> opponent_game_user_id)
);
CREATE INDEX IF NOT EXISTS dragon_duel_history_week_created_idx ON community.dragon_duel_history(week_start_utc, created_at DESC, id DESC);

CREATE OR REPLACE FUNCTION community.record_dragon_duel(p_player_game_user_id bigint,p_rival_username text,p_player_won boolean,p_duel_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = community, pg_temp AS $function$
DECLARE
  v_player_username text; v_player_name text; v_rival_id bigint; v_rival_username text; v_rival_name text;
  v_player_state jsonb; v_rival_state jsonb; v_existing community.dragon_duel_history%ROWTYPE;
  v_week_start date := date_trunc('week', now() AT TIME ZONE 'UTC')::date; v_today date := (now() AT TIME ZONE 'UTC')::date;
  v_player_points bigint; v_rival_points bigint; v_player_weekly bigint; v_rival_weekly bigint; v_loser_points bigint;
  v_winner_reward integer; v_loser_penalty integer; v_player_delta integer; v_rival_delta integer;
  v_player_points_after bigint; v_rival_points_after bigint; v_player_weekly_after bigint; v_rival_weekly_after bigint;
  v_player_duels_played integer; v_rival_duels_played integer; v_player_duels_won integer; v_rival_duels_won integer;
  v_player_fury integer; v_daily jsonb; v_daily_wins integer; v_settlement jsonb;
  v_normalized_rival text := lower(regexp_replace(trim(COALESCE(p_rival_username, '')), '^@', ''));
BEGIN
  IF p_player_game_user_id IS NULL OR p_player_game_user_id >= 0 OR p_duel_id IS NULL OR p_player_won IS NULL OR v_normalized_rival !~ '^[a-z0-9_-]{3,24}$' THEN RETURN jsonb_build_object('ok',false,'error','invalid_duel'); END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(p_duel_id::text,0));
  SELECT * INTO v_existing FROM community.dragon_duel_history WHERE duel_id=p_duel_id;
  IF FOUND THEN
    IF v_existing.challenger_game_user_id<>p_player_game_user_id OR lower(v_existing.opponent_username)<>v_normalized_rival OR v_existing.challenger_won<>p_player_won THEN RETURN jsonb_build_object('ok',false,'error','duel_id_conflict'); END IF;
    RETURN v_existing.settlement || jsonb_build_object('alreadyRecorded',true);
  END IF;
  SELECT username,display_name INTO v_player_username,v_player_name FROM community.dragon_accounts WHERE game_user_id=p_player_game_user_id;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok',false,'error','player_not_found'); END IF;
  SELECT game_user_id,username,display_name INTO v_rival_id,v_rival_username,v_rival_name FROM community.dragon_accounts WHERE lower(regexp_replace(trim(username),'^@',''))=v_normalized_rival LIMIT 1;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok',false,'error','rival_not_found'); END IF;
  IF v_rival_id=p_player_game_user_id THEN RETURN jsonb_build_object('ok',false,'error','self_duel_not_allowed'); END IF;
  INSERT INTO community.dragon_game_states(game_user_id,state) VALUES(p_player_game_user_id,'{}'::jsonb),(v_rival_id,'{}'::jsonb) ON CONFLICT(game_user_id) DO NOTHING;
  PERFORM 1 FROM community.dragon_game_states WHERE game_user_id IN(p_player_game_user_id,v_rival_id) ORDER BY game_user_id FOR UPDATE;
  SELECT COALESCE(state,'{}'::jsonb) INTO v_player_state FROM community.dragon_game_states WHERE game_user_id=p_player_game_user_id;
  SELECT COALESCE(state,'{}'::jsonb) INTO v_rival_state FROM community.dragon_game_states WHERE game_user_id=v_rival_id;
  v_player_points:=GREATEST(0,COALESCE(NULLIF(v_player_state->>'points','')::bigint,0));
  v_rival_points:=GREATEST(0,COALESCE(NULLIF(v_rival_state->>'points','')::bigint,0));
  v_player_weekly:=CASE WHEN v_player_state->>'weeklyWindowUtcStart'=v_week_start::text THEN GREATEST(0,COALESCE(NULLIF(v_player_state->>'weeklyPoints','')::bigint,0)) ELSE 0 END;
  v_rival_weekly:=CASE WHEN v_rival_state->>'weeklyWindowUtcStart'=v_week_start::text THEN GREATEST(0,COALESCE(NULLIF(v_rival_state->>'weeklyPoints','')::bigint,0)) ELSE 0 END;
  v_loser_points:=CASE WHEN p_player_won THEN v_rival_points ELSE v_player_points END;
  v_winner_reward:=85+round(v_loser_points*0.02)::integer; v_loser_penalty:=LEAST(15,v_loser_points)::integer;
  IF p_player_won THEN
    v_player_delta:=v_winner_reward; v_rival_delta:=-v_loser_penalty;
    v_player_points_after:=v_player_points+v_winner_reward; v_rival_points_after:=v_rival_points-v_loser_penalty;
    v_player_weekly_after:=v_player_weekly+v_winner_reward; v_rival_weekly_after:=GREATEST(0,v_rival_weekly-v_loser_penalty);
  ELSE
    v_player_delta:=-v_loser_penalty; v_rival_delta:=v_winner_reward;
    v_player_points_after:=v_player_points-v_loser_penalty; v_rival_points_after:=v_rival_points+v_winner_reward;
    v_player_weekly_after:=GREATEST(0,v_player_weekly-v_loser_penalty); v_rival_weekly_after:=v_rival_weekly+v_winner_reward;
  END IF;
  v_player_duels_played:=COALESCE(NULLIF(v_player_state->>'duelsPlayed','')::integer,0)+1;
  v_rival_duels_played:=COALESCE(NULLIF(v_rival_state->>'duelsPlayed','')::integer,0)+1;
  v_player_duels_won:=COALESCE(NULLIF(v_player_state->>'duelsWon','')::integer,0)+CASE WHEN p_player_won THEN 1 ELSE 0 END;
  v_rival_duels_won:=COALESCE(NULLIF(v_rival_state->>'duelsWon','')::integer,0)+CASE WHEN p_player_won THEN 0 ELSE 1 END;
  v_player_fury:=LEAST(100,COALESCE(NULLIF(v_player_state->>'fury','')::integer,0)+CASE WHEN p_player_won THEN 35 ELSE 10 END);
  v_player_state:=jsonb_set(v_player_state,'{points}',to_jsonb(v_player_points_after),true);
  v_player_state:=jsonb_set(v_player_state,'{weeklyPoints}',to_jsonb(v_player_weekly_after),true);
  v_player_state:=jsonb_set(v_player_state,'{weeklyWindowUtcStart}',to_jsonb(v_week_start::text),true);
  v_player_state:=jsonb_set(v_player_state,'{duelsPlayed}',to_jsonb(v_player_duels_played),true);
  v_player_state:=jsonb_set(v_player_state,'{duelsWon}',to_jsonb(v_player_duels_won),true);
  v_player_state:=jsonb_set(v_player_state,'{fury}',to_jsonb(v_player_fury),true);
  IF p_player_won THEN
    v_daily:=COALESCE(v_player_state->'dailyMissions','{}'::jsonb);
    v_daily_wins:=CASE WHEN v_daily->>'date'=v_today::text THEN COALESCE(NULLIF(v_daily->>'duelsWonToday','')::integer,0)+1 ELSE 1 END;
    v_daily:=jsonb_set(v_daily,'{date}',to_jsonb(v_today::text),true);
    v_daily:=jsonb_set(v_daily,'{duelsWonToday}',to_jsonb(v_daily_wins),true);
    v_player_state:=jsonb_set(v_player_state,'{dailyMissions}',v_daily,true);
  END IF;
  v_rival_state:=jsonb_set(v_rival_state,'{points}',to_jsonb(v_rival_points_after),true);
  v_rival_state:=jsonb_set(v_rival_state,'{weeklyPoints}',to_jsonb(v_rival_weekly_after),true);
  v_rival_state:=jsonb_set(v_rival_state,'{weeklyWindowUtcStart}',to_jsonb(v_week_start::text),true);
  v_rival_state:=jsonb_set(v_rival_state,'{duelsPlayed}',to_jsonb(v_rival_duels_played),true);
  v_rival_state:=jsonb_set(v_rival_state,'{duelsWon}',to_jsonb(v_rival_duels_won),true);
  UPDATE community.dragon_game_states SET state=v_player_state,updated_at=now() WHERE game_user_id=p_player_game_user_id;
  UPDATE community.dragon_game_states SET state=v_rival_state,updated_at=now() WHERE game_user_id=v_rival_id;
  v_settlement:=jsonb_build_object('ok',true,'alreadyRecorded',false,'playerWon',p_player_won,'playerDelta',v_player_delta,'rivalDelta',v_rival_delta,'winnerXpAwarded',v_winner_reward,'loserXpLost',v_loser_penalty,'playerPoints',v_player_points_after,'playerWeeklyPoints',v_player_weekly_after,'rivalPoints',v_rival_points_after,'rivalWeeklyPoints',v_rival_weekly_after,'playerDuelsPlayed',v_player_duels_played,'playerDuelsWon',v_player_duels_won,'weekStartUtc',v_week_start::text);
  INSERT INTO community.dragon_duel_history(duel_id,week_start_utc,challenger_game_user_id,opponent_game_user_id,challenger_username,challenger_display_name,opponent_username,opponent_display_name,challenger_won,winner_xp_awarded,loser_xp_lost,settlement)
  VALUES(p_duel_id,v_week_start,p_player_game_user_id,v_rival_id,v_player_username,v_player_name,v_rival_username,v_rival_name,p_player_won,v_winner_reward,v_loser_penalty,v_settlement);
  RETURN v_settlement;
END;
$function$;
GRANT SELECT ON community.dragon_duel_history TO community_app;
GRANT EXECUTE ON FUNCTION community.record_dragon_duel(bigint,text,boolean,uuid) TO community_app;