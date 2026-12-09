-- GameBoost Dragon: persistent account profile and cross-device game progress.
-- Existing dragon_accounts / dragon_recovery_codes tables are retained.
-- No email address is required by this account flow.

ALTER TABLE community.dragon_accounts
  ALTER COLUMN avatar_id SET DEFAULT 'dragon';

ALTER TABLE community.dragon_accounts
  DROP CONSTRAINT IF EXISTS dragon_accounts_avatar_id_check;

ALTER TABLE community.dragon_accounts
  ADD CONSTRAINT dragon_accounts_avatar_id_check
  CHECK (avatar_id = ANY (ARRAY['dragon','phoenix','knight','mage','wolf','crown','blade','shield']));

CREATE TABLE IF NOT EXISTS community.dragon_game_states (
  game_user_id bigint PRIMARY KEY
    REFERENCES community.dragon_accounts(game_user_id) ON DELETE CASCADE,
  state jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT dragon_game_states_state_object_check
    CHECK (jsonb_typeof(state) = 'object')
);

CREATE INDEX IF NOT EXISTS dragon_game_states_updated_at_idx
  ON community.dragon_game_states(updated_at DESC);

GRANT SELECT, INSERT, UPDATE, DELETE
  ON community.dragon_game_states TO community_app;
