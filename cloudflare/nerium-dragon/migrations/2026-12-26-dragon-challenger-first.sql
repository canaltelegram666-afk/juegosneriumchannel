-- Fix the opening turn: the challenger spends their opportunity and answers first.
-- Subsequent answers continue to alternate, each with a fresh one-hour deadline.
-- Strict alternating turns for Dragon duels. The challenged player starts.
-- Only the player named by turn_uid can answer; each saved answer gives the
-- opponent a fresh one-hour response window. The same applies to tie-break rounds.

ALTER TABLE community.dragon_matches
  ADD COLUMN IF NOT EXISTS turn_uid bigint;

UPDATE community.dragon_matches
SET turn_uid = CASE WHEN aa >= bb THEN b ELSE a END,
    expires = now() + interval '1 hour',
    reminded = false
WHERE finished IS NULL AND sent IS NOT NULL AND turn_uid IS NULL;

CREATE OR REPLACE FUNCTION community.dragon_round(uid bigint, op text, keyid uuid, args jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'community', 'pg_temp'
AS $function$
DECLARE
  m dragon_matches%ROWTYPE;
  st jsonb;
  dm jsonb;
  who bigint;
  other bigint;
  n int;
  idx int;
  elapsed bigint;
  correct int;
  rollback_a int := 0;
  rollback_b int := 0;
  rollback_ta bigint := 0;
  rollback_tb bigint := 0;
  keep_a jsonb;
  keep_b jsonb;
  win bigint;
  loss bigint;
  reward int;
  penalty int;
  delta int;
  roll_a int;
  roll_b int;
  today date := (now() AT TIME ZONE 'UTC')::date;
  reset_at timestamptz := ((now() AT TIME ZONE 'UTC')::date + 1)::timestamp AT TIME ZONE 'UTC';
  wk date := date_trunc('week', (now() AT TIME ZONE 'UTC'))::date;
  ch dragon_accounts%ROWTYPE;
  rt dragon_accounts%ROWTYPE;
BEGIN
  IF op = 'start' THEN
    IF today < '2026-12-24'
       OR jsonb_typeof(args->'rounds') <> 'array'
       OR jsonb_array_length(args->'rounds') NOT IN (5, 8) THEN
      RETURN '{"error":"inactive"}';
    END IF;

    SELECT game_user_id INTO other
    FROM dragon_accounts
    WHERE lower(username) = lower(args->>'rival');

    IF other IS NULL OR other = uid THEN
      RETURN '{"error":"rival"}';
    END IF;

    PERFORM 1
    FROM dragon_game_states
    WHERE game_user_id IN (uid, other)
    ORDER BY game_user_id
    FOR UPDATE;

    IF EXISTS (SELECT FROM dragon_matches WHERE mid = keyid AND a = uid) THEN
      RETURN '{"ok":true}';
    END IF;

    IF NOT EXISTS (
      SELECT FROM dragon_game_states
      WHERE game_user_id = other
        AND state->>'duelsPaused' IS DISTINCT FROM 'true'
    ) THEN
      RETURN '{"error":"paused"}';
    END IF;

    SELECT state INTO STRICT st
    FROM dragon_game_states
    WHERE game_user_id = uid;

    SELECT count(*) INTO n
    FROM dragon_matches
    WHERE a = uid
      AND created >= reset_at - interval '24 hours';

    IF n >= 5 + (
      CASE
        WHEN st->>'bonusDuelDate' = today::text
          THEN coalesce((st->>'bonusDuels')::int, 0)
        ELSE 0
      END
    ) THEN
      RETURN '{"error":"limit"}';
    END IF;

    INSERT INTO dragon_matches(mid, a, b, rounds, sent, expires, turn_uid)
    VALUES (
      keyid,
      uid,
      other,
      args->'rounds',
      now(),
      now() + interval '1 hour',
      uid
    );

    RETURN jsonb_build_object('ok', true, 'notify', other::text);
  END IF;

  SELECT * INTO m
  FROM dragon_matches
  WHERE mid = keyid
  FOR UPDATE;

  IF NOT FOUND
     OR (uid <> m.a AND (uid <> m.b OR m.sent IS NULL) AND op <> 'expire') THEN
    RETURN '{"error":"missing"}';
  END IF;

  IF m.finished IS NOT NULL THEN
    RETURN '{"ok":true}';
  END IF;

  IF op = 'network' AND now() < m.expires THEN
    idx := (args->>'idx')::int;

    IF idx < 0
       OR idx >= jsonb_array_length(m.rounds)
       OR coalesce(jsonb_typeof(args->'round'), '') <> 'object' THEN
      RETURN '{"error":"invalid"}';
    END IF;

    IF coalesce(args->>'roundId', '') = ''
       OR args->>'roundId' IS DISTINCT FROM m.rounds->idx->>'id' THEN
      RETURN jsonb_build_object('ok', true, 'stale', true);
    END IF;

    -- A network error may invalidate the current shared round, or the
    -- immediately preceding round during the inter-round grace window.
    IF idx <> least(m.aa, m.bb)
       AND idx <> least(m.aa, m.bb) - 1 THEN
      RETURN jsonb_build_object('ok', true, 'stale', true);
    END IF;

    SELECT
      coalesce(sum(coalesce((value->>'correct')::int, 0)), 0),
      coalesce(sum(coalesce((value->>'ms')::bigint, 0)), 0)
    INTO rollback_a, rollback_ta
    FROM jsonb_each(coalesce(m.answers_a, '{}'::jsonb))
    WHERE key::int >= idx;

    SELECT
      coalesce(sum(coalesce((value->>'correct')::int, 0)), 0),
      coalesce(sum(coalesce((value->>'ms')::bigint, 0)), 0)
    INTO rollback_b, rollback_tb
    FROM jsonb_each(coalesce(m.answers_b, '{}'::jsonb))
    WHERE key::int >= idx;

    SELECT coalesce(jsonb_object_agg(key, value), '{}'::jsonb)
    INTO keep_a
    FROM jsonb_each(coalesce(m.answers_a, '{}'::jsonb))
    WHERE key::int < idx;

    SELECT coalesce(jsonb_object_agg(key, value), '{}'::jsonb)
    INTO keep_b
    FROM jsonb_each(coalesce(m.answers_b, '{}'::jsonb))
    WHERE key::int < idx;

    UPDATE dragon_matches
    SET rounds = jsonb_set(m.rounds, ARRAY[idx::text], args->'round', false),
        aa = least(m.aa, idx),
        bb = least(m.bb, idx),
        sa = greatest(0, m.sa - rollback_a),
        sb = greatest(0, m.sb - rollback_b),
        ta = greatest(0, m.ta - rollback_ta),
        tb = greatest(0, m.tb - rollback_tb),
        answers_a = keep_a,
        answers_b = keep_b,
        tiebreaker_started = CASE WHEN idx < 5 THEN false ELSE m.tiebreaker_started END,
        round_pause_until = NULL,
        round_pause_idx = NULL
    WHERE mid = m.mid;

    RETURN jsonb_build_object('ok', true, 'voided', true, 'idx', idx);
  END IF;

  IF op = 'answer' AND now() < m.expires THEN
    idx := CASE WHEN uid = m.a THEN m.aa ELSE m.bb END;

    IF uid <> m.turn_uid THEN
      RETURN jsonb_build_object('ok', true, 'wait', true, 'turn', m.turn_uid::text, 'waitUntil', m.expires);
    END IF;

    IF idx >= jsonb_array_length(m.rounds)
       OR idx IS DISTINCT FROM (args->>'idx')::int THEN
      RETURN jsonb_build_object('ok', true, 'stale', true);
    END IF;

    IF idx <> least(m.aa, m.bb) THEN
      RETURN jsonb_build_object('ok', true, 'wait', true);
    END IF;

    IF args ? 'roundId'
       AND coalesce(args->>'roundId', '') <> coalesce(m.rounds->idx->>'id', '') THEN
      RETURN jsonb_build_object('ok', true, 'stale', true);
    END IF;

    elapsed := (args->>'ms')::bigint;

    IF elapsed IS NULL OR elapsed NOT BETWEEN 1 AND 43200000
       OR jsonb_typeof(args->'answer') <> 'array'
       OR jsonb_array_length(args->'answer') > 5 THEN
      RETURN '{"error":"invalid"}';
    END IF;

    correct := CASE
      WHEN m.rounds->idx->'solution' = args->'answer' THEN 1
      ELSE 0
    END;

    IF uid = m.a THEN
      m.aa := m.aa + 1;
      m.sa := m.sa + correct;
      m.ta := m.ta + elapsed;
      m.answers_a := jsonb_set(
        coalesce(m.answers_a, '{}'::jsonb),
        ARRAY[idx::text],
        jsonb_build_object('correct', correct, 'ms', elapsed),
        true
      );
    ELSE
      m.bb := m.bb + 1;
      m.sb := m.sb + correct;
      m.tb := m.tb + elapsed;
      m.answers_b := jsonb_set(
        coalesce(m.answers_b, '{}'::jsonb),
        ARRAY[idx::text],
        jsonb_build_object('correct', correct, 'ms', elapsed),
        true
      );
    END IF;

    other := CASE WHEN uid = m.a THEN m.b ELSE m.a END;
    m.turn_uid := other;
    m.expires := now() + interval '1 hour';

    UPDATE dragon_matches
    SET aa = m.aa,
        bb = m.bb,
        turn_uid = m.turn_uid,
        expires = m.expires,
        reminded = false,
        sa = m.sa,
        sb = m.sb,
        ta = m.ta,
        tb = m.tb,
        answers_a = m.answers_a,
        answers_b = m.answers_b,
        round_pause_until = m.round_pause_until,
        round_pause_idx = m.round_pause_idx
    WHERE mid = m.mid;

    IF m.aa <> m.bb THEN
      RETURN jsonb_build_object('ok', true, 'wait', true, 'turn', m.turn_uid::text, 'waitUntil', m.expires);
    END IF;

    IF NOT m.tiebreaker_started AND m.aa < 5 THEN
      RETURN jsonb_build_object('ok', true, 'turn', m.turn_uid::text, 'waitUntil', m.expires);
    END IF;

    IF NOT m.tiebreaker_started
       AND m.aa = 5
       AND m.sa = m.sb
       AND jsonb_array_length(m.rounds) >= 8 THEN
      UPDATE dragon_matches
      SET tiebreaker_started = true,
          round_pause_until = NULL,
          round_pause_idx = NULL
      WHERE mid = m.mid;
      RETURN jsonb_build_object('ok', true, 'tiebreaker', true, 'turn', m.turn_uid::text, 'waitUntil', m.expires);
    END IF;

    IF m.tiebreaker_started AND m.aa < 8 THEN
      RETURN jsonb_build_object('ok', true, 'turn', m.turn_uid::text, 'waitUntil', m.expires);
    END IF;
  END IF;

  IF m.sent IS NULL THEN
    UPDATE dragon_matches SET finished = now() WHERE mid = m.mid;
    RETURN '{"ok":true}'::jsonb;
  END IF;

  wk := date_trunc('week', m.sent AT TIME ZONE 'UTC')::date;

  PERFORM 1
  FROM dragon_game_states
  WHERE game_user_id IN (m.a, m.b)
  ORDER BY game_user_id
  FOR UPDATE;

  -- If the tie-breaker expired before both players completed all three
  -- extra rounds, neither player wins from a partial tie-break result.
  IF m.tiebreaker_started AND (m.aa < 8 OR m.bb < 8) THEN
    win := NULL;
    loss := NULL;
  ELSIF m.sa > m.sb THEN
    win := m.a;
    loss := m.b;
  ELSIF m.sb > m.sa THEN
    win := m.b;
    loss := m.a;
  ELSE
    win := NULL;
    loss := NULL;
    IF m.tiebreaker_started AND m.aa >= 8 AND m.bb >= 8 THEN
      -- Final server-side dice roll: if both roll the same value,
      -- reroll both until there is a decisive winner.
      LOOP
        roll_a := 1 + floor(random() * 6)::int;
        roll_b := 1 + floor(random() * 6)::int;
        EXIT WHEN roll_a <> roll_b;
      END LOOP;

      IF roll_a > roll_b THEN
        win := m.a;
        loss := m.b;
      ELSE
        win := m.b;
        loss := m.a;
      END IF;
    END IF;
  END IF;

  IF win IS NOT NULL THEN
    SELECT greatest(0, (state->>'points')::bigint) INTO n
    FROM dragon_game_states
    WHERE game_user_id = loss;

    reward := 85 + round(n * 0.02);
    penalty := least(n, 15);
    m.da := CASE WHEN win = m.a THEN reward ELSE -penalty END;
    m.db := CASE WHEN win = m.b THEN reward ELSE -penalty END;
  ELSE
    reward := 0;
    penalty := 0;
    m.da := 0;
    m.db := 0;
  END IF;

  SELECT * INTO STRICT ch
  FROM dragon_accounts
  WHERE game_user_id = m.a;

  SELECT * INTO STRICT rt
  FROM dragon_accounts
  WHERE game_user_id = m.b;

  INSERT INTO dragon_duel_history(
    duel_id,
    week_start_utc,
    challenger_game_user_id,
    opponent_game_user_id,
    challenger_username,
    challenger_display_name,
    opponent_username,
    opponent_display_name,
    challenger_won,
    winner_xp_awarded,
    loser_xp_lost,
    settlement
  )
  VALUES (
    m.mid,
    wk,
    m.a,
    m.b,
    ch.username,
    ch.display_name,
    rt.username,
    rt.display_name,
    coalesce(win = m.a, false),
    reward,
    penalty,
    jsonb_build_object(
      'a', m.sa,
      'b', m.sb,
      'ta', m.ta,
      'tb', m.tb,
      'draw', win IS NULL,
      'tiebreaker', m.tiebreaker_started,
      'diceA', roll_a,
      'diceB', roll_b,
      'diceRoll', roll_a IS NOT NULL AND roll_b IS NOT NULL,
      'winnerXpAwarded', reward,
      'loserXpLost', penalty
    )
  );

  FOREACH who IN ARRAY ARRAY[m.a, m.b] LOOP
    SELECT state INTO STRICT st
    FROM dragon_game_states
    WHERE game_user_id = who;

    delta := CASE
      WHEN who = m.a THEN coalesce(m.da, 0)
      ELSE coalesce(m.db, 0)
    END;

    IF coalesce(st->>'seasonStartUtc', '') > wk::text THEN
      CONTINUE;
    END IF;

    dm := coalesce(st->'dailyMissions', '{}'::jsonb);

    IF who = win
       AND dm->>'date' = today::text
       AND (m.sent AT TIME ZONE 'UTC')::date = today THEN
      dm := dm || jsonb_build_object(
        'duelsWonToday',
        coalesce((dm->>'duelsWonToday')::int, 0) + 1
      );
    END IF;

    UPDATE dragon_game_states
    SET state = st || jsonb_build_object(
      'duelBalance', coalesce((st->>'duelBalance')::int, 0) + delta,
      'points', greatest(0, coalesce((st->>'points')::bigint, 0) + delta),
      'weeklyPoints', greatest(0, coalesce((st->>'weeklyPoints')::bigint, 0) + delta),
      'duelsPlayed', coalesce((st->>'duelsPlayed')::int, 0) + 1,
      'duelsWon', coalesce((st->>'duelsWon')::int, 0)
        + CASE WHEN win IS NOT NULL AND who = win THEN 1 ELSE 0 END,
      'dailyMissions', dm
    ),
    updated_at = now()
    WHERE game_user_id = who;
  END LOOP;

  UPDATE dragon_matches
  SET finished = now(), da = m.da, db = m.db,
      dice_a = roll_a, dice_b = roll_b
  WHERE mid = m.mid;

  RETURN jsonb_build_object(
    'ok', true,
    'done', jsonb_build_array(m.a::text, m.b::text)
  );
END
$function$
;

CREATE OR REPLACE FUNCTION community.dragon_tick()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'community', 'pg_temp'
AS $function$
DECLARE r record; messages jsonb:='[]'; reply jsonb;
BEGIN
 FOR r IN SELECT mid FROM dragon_matches WHERE finished IS NULL AND expires<=now() ORDER BY expires,mid FOR UPDATE SKIP LOCKED LOOP
  reply:=dragon_round(0,'expire',r.mid,'{}');
  IF reply?'done' THEN messages:=messages||jsonb_build_array(reply||jsonb_build_object('mid',r.mid)); END IF;
 END LOOP;
 FOR r IN UPDATE dragon_matches SET reminded=true WHERE finished IS NULL AND NOT reminded AND sent IS NOT NULL AND expires<=now()+interval '15 minutes' AND expires>now() AND sent<now()-interval '5 minutes' RETURNING mid,turn_uid LOOP
  IF r.turn_uid IS NOT NULL THEN messages:=messages||jsonb_build_array(jsonb_build_object('mid',r.mid,'remind',r.turn_uid::text)); END IF;
 END LOOP;
 DELETE FROM dragon_matches WHERE created<(date_trunc('week',now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC') AND finished IS NOT NULL;
 RETURN messages;
END $function$
;

