-- Fair Dragon duels: synchronized rounds, technical retries and a three-round tie-break.
ALTER TABLE community.dragon_matches
  ADD COLUMN IF NOT EXISTS tiebreaker_started boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS answers_a jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS answers_b jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS round_pause_until timestamptz,
  ADD COLUMN IF NOT EXISTS round_pause_idx integer;

ALTER TABLE community.dragon_duel_history
  DROP CONSTRAINT IF EXISTS dragon_duel_history_winner_xp_awarded_check;
ALTER TABLE community.dragon_duel_history
  ADD CONSTRAINT dragon_duel_history_winner_xp_awarded_check CHECK (winner_xp_awarded >= 0);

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

    INSERT INTO dragon_matches(mid, a, b, rounds, sent, expires)
    VALUES (
      keyid,
      uid,
      other,
      args->'rounds',
      now(),
      least(now() + interval '12 hours', reset_at)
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
        round_pause_until = now() + interval '5 seconds',
        round_pause_idx = idx
    WHERE mid = m.mid;

    RETURN jsonb_build_object('ok', true, 'voided', true, 'idx', idx);
  END IF;

  IF op = 'answer' AND now() < m.expires THEN
    idx := CASE WHEN uid = m.a THEN m.aa ELSE m.bb END;

    IF idx >= jsonb_array_length(m.rounds)
       OR idx IS DISTINCT FROM (args->>'idx')::int THEN
      RETURN jsonb_build_object('ok', true, 'stale', true);
    END IF;

    IF idx > least(m.aa, m.bb)
       OR (m.round_pause_until IS NOT NULL AND now() < m.round_pause_until) THEN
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

    IF m.aa = m.bb AND m.aa < jsonb_array_length(m.rounds) AND jsonb_array_length(m.rounds) >= 8 THEN
      m.round_pause_until := now() + interval '5 seconds';
      m.round_pause_idx := idx;
    END IF;

    UPDATE dragon_matches
    SET aa = m.aa,
        bb = m.bb,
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
      RETURN jsonb_build_object('ok', true, 'wait', true);
    END IF;

    IF NOT m.tiebreaker_started AND m.aa < 5 THEN
      RETURN '{"ok":true}'::jsonb;
    END IF;

    IF NOT m.tiebreaker_started
       AND m.aa = 5
       AND m.sa = m.sb
       AND jsonb_array_length(m.rounds) >= 8 THEN
      UPDATE dragon_matches
      SET tiebreaker_started = true,
          round_pause_until = now() + interval '5 seconds',
          round_pause_idx = 4
      WHERE mid = m.mid;
      RETURN jsonb_build_object('ok', true, 'tiebreaker', true);
    END IF;

    IF m.tiebreaker_started AND m.aa < 8 THEN
      RETURN '{"ok":true}'::jsonb;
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
  SET finished = now(), da = m.da, db = m.db
  WHERE mid = m.mid;

  RETURN jsonb_build_object(
    'ok', true,
    'done', jsonb_build_array(m.a::text, m.b::text)
  );
END
$function$
;
REVOKE ALL ON FUNCTION community.dragon_round(bigint,text,uuid,jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION community.dragon_round(bigint,text,uuid,jsonb) TO community_app;
