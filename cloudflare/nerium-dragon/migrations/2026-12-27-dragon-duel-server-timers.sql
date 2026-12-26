-- Server-authoritative clocks for timed Dragon duel questions.
ALTER TABLE community.dragon_matches
  ADD COLUMN IF NOT EXISTS answer_started_at timestamptz,
  ADD COLUMN IF NOT EXISTS answer_started_uid bigint,
  ADD COLUMN IF NOT EXISTS answer_started_idx integer,
  ADD COLUMN IF NOT EXISTS answer_started_round_id text;
