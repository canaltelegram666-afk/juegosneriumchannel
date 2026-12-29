-- Guarda la respuesta elegida por cada jugador para poder revisar el duelo terminado.
-- Conserva el orden canonico de opciones incluso cuando el cliente invierte las opciones del jugador B.
-- No modifica duelos ni puntuaciones ya existentes; los historicos anteriores muestran el acierto pero no el texto elegido.

DO $duel_review$
DECLARE
  fn regprocedure;
  d text;
  old_fragment text := 'jsonb_build_object(''correct'', correct, ''ms'', elapsed)';
  new_fragment text := 'jsonb_build_object(''correct'', correct, ''ms'', elapsed, ''answer'', CASE WHEN jsonb_typeof(args->''answer''->0) = ''number'' THEN jsonb_build_array(m.rounds->idx->''options''->(CASE WHEN uid = m.a THEN (args->''answer''->>0)::int ELSE jsonb_array_length(m.rounds->idx->''options'') - 1 - (args->''answer''->>0)::int END)) ELSE args->''answer'' END)';
  n int;
BEGIN
  fn := to_regprocedure('dragon.dragon_round(bigint,text,uuid,jsonb)');
  IF fn IS NULL THEN
    fn := to_regprocedure('community.dragon_round(bigint,text,uuid,jsonb)');
  END IF;
  IF fn IS NULL THEN
    RAISE EXCEPTION 'dragon_round function not found';
  END IF;
  d := pg_get_functiondef(fn);
  n := (length(d) - length(replace(d, old_fragment, ''))) / length(old_fragment);
  IF n <> 2 THEN
    RAISE EXCEPTION 'Expected 2 answer storage sites, found %; no function changed', n;
  END IF;
  d := replace(d, old_fragment, new_fragment);
  EXECUTE d;
END
$duel_review$;
