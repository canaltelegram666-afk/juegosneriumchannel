-- NERIUM DRAGON · Ruleta diaria
-- Añade el estado de la ruleta y la operación atómica que aplica premios/penalizaciones.
-- Ejecutar en la base Neon de producción antes de desplegar el Worker actualizado.

ALTER TABLE community.pet_users
  ADD COLUMN IF NOT EXISTS last_wheel timestamptz;

ALTER TABLE community.pet_users
  ADD COLUMN IF NOT EXISTS wheel_extra_spins integer NOT NULL DEFAULT 0;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'pet_users_wheel_extra_spins_nonnegative'
  ) THEN
    ALTER TABLE community.pet_users
      ADD CONSTRAINT pet_users_wheel_extra_spins_nonnegative
      CHECK (wheel_extra_spins >= 0);
  END IF;
END
$$;

CREATE OR REPLACE FUNCTION community.do_wheel_spin(p_telegram_id bigint)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'community', 'pg_temp'
AS $function$
DECLARE
  v_user record;
  v_now timestamptz := clock_timestamp();
  v_day_start timestamptz := date_trunc('day', v_now AT TIME ZONE 'UTC') AT TIME ZONE 'UTC';
  v_reset_at timestamptz;
  v_is_extra boolean;
  v_sector integer;
  v_base_reward integer := 0;
  v_multiplier integer := 1;
  v_requested integer := 0;
  v_new_points bigint := 0;
  v_earned integer := 0;
  v_total bigint := 0;
  v_extra_after integer := 0;
BEGIN
  v_reset_at := v_day_start + interval '1 day';

  SELECT * INTO v_user
  FROM pet_users
  WHERE telegram_id = p_telegram_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN json_build_object('ok', false, 'reason', 'not_registered');
  END IF;

  v_is_extra := COALESCE(v_user.wheel_extra_spins, 0) > 0;

  IF NOT v_is_extra AND v_user.last_wheel IS NOT NULL AND v_user.last_wheel >= v_day_start THEN
    RETURN json_build_object(
      'ok', false,
      'reason', 'daily_limit',
      'next_ms', GREATEST(0, EXTRACT(EPOCH FROM (v_reset_at - v_now)) * 1000),
      'reset_at', v_reset_at
    );
  END IF;

  v_multiplier := CASE WHEN v_is_extra THEN 2 ELSE 1 END;
  v_extra_after := GREATEST(0, COALESCE(v_user.wheel_extra_spins, 0) - CASE WHEN v_is_extra THEN 1 ELSE 0 END);
  v_sector := FLOOR(RANDOM() * 12)::integer;

  -- El sector ×2 concede una tirada extra; si se obtuvo usando una extra,
  -- se consume la anterior y se concede una nueva.
  IF v_sector = 11 THEN
    v_extra_after := v_extra_after + 1;

    UPDATE pet_users
    SET last_wheel = CASE WHEN v_is_extra THEN last_wheel ELSE v_now END,
        wheel_extra_spins = v_extra_after
    WHERE telegram_id = p_telegram_id;

    RETURN json_build_object(
      'ok', true,
      'sector_index', v_sector,
      'extra_spin', true,
      'earned', 0,
      'multiplier', v_multiplier,
      'base_reward', 0,
      'extra_spins', v_extra_after
    );
  END IF;

  -- Índices alineados con los 12 sectores de la ruleta actual.
  v_base_reward := CASE v_sector
    WHEN 0 THEN 1
    WHEN 1 THEN 2
    WHEN 2 THEN 3
    WHEN 3 THEN 4
    WHEN 4 THEN 5
    WHEN 5 THEN 6
    WHEN 6 THEN 7
    WHEN 7 THEN -1
    WHEN 8 THEN -2
    WHEN 9 THEN -3
    WHEN 10 THEN -4
  END;

  -- En una tirada extra se duplican los premios, pero las pérdidas
  -- siguen limitadas a un máximo de 4 puntos.
  v_requested := CASE
    WHEN v_base_reward < 0 THEN GREATEST(-4, v_base_reward * v_multiplier)
    ELSE v_base_reward * v_multiplier
  END;

  -- El saldo del jugador nunca puede quedar por debajo de cero.
  v_new_points := GREATEST(0, COALESCE(v_user.points, 0) + v_requested);
  v_earned := (v_new_points - COALESCE(v_user.points, 0))::integer;

  UPDATE pet_users
  SET points = v_new_points,
      last_wheel = CASE WHEN v_is_extra THEN last_wheel ELSE v_now END,
      wheel_extra_spins = v_extra_after
  WHERE telegram_id = p_telegram_id;

  -- pet_total representa la suma de los puntos actuales de los jugadores.
  UPDATE pet_total
  SET total_points = GREATEST(0, COALESCE(total_points, 0) + v_earned),
      updated_at = v_now
  WHERE id = 1;

  SELECT total_points INTO v_total FROM pet_total WHERE id = 1;

  RETURN json_build_object(
    'ok', true,
    'sector_index', v_sector,
    'extra_spin', false,
    'earned', v_earned,
    'multiplier', v_multiplier,
    'base_reward', v_base_reward,
    'total', COALESCE(v_total, 0),
    'extra_spins', v_extra_after
  );
END;
$function$;
