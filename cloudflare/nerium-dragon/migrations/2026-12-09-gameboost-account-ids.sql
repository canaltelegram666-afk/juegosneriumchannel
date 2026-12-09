-- GameBoost Dragon account IDs must be negative because the Worker only accepts
-- signed web sessions whose account user ID is a negative integer.
-- The Worker connects as community_app, so grant it access to the new sequence.

CREATE SEQUENCE IF NOT EXISTS community.dragon_game_user_id_seq AS bigint;

SELECT setval(
  'community.dragon_game_user_id_seq'::regclass,
  GREATEST(
    COALESCE((SELECT max(abs(game_user_id)) FROM community.dragon_accounts), 0),
    COALESCE((SELECT max(id) FROM community.dragon_accounts), 0)
  ) + 1,
  false
);

UPDATE community.dragon_accounts
SET game_user_id = -nextval('community.dragon_game_user_id_seq'::regclass)
WHERE game_user_id IS NULL OR game_user_id >= 0;

ALTER TABLE community.dragon_accounts
  ALTER COLUMN game_user_id
  SET DEFAULT (-nextval('community.dragon_game_user_id_seq'::regclass));

ALTER TABLE community.dragon_accounts
  ALTER COLUMN game_user_id SET NOT NULL;

ALTER TABLE community.dragon_accounts
  DROP CONSTRAINT IF EXISTS dragon_accounts_game_user_id_negative_check;

ALTER TABLE community.dragon_accounts
  ADD CONSTRAINT dragon_accounts_game_user_id_negative_check
  CHECK (game_user_id < 0);

ALTER SEQUENCE community.dragon_game_user_id_seq
  OWNED BY community.dragon_accounts.game_user_id;

GRANT USAGE, SELECT ON SEQUENCE community.dragon_game_user_id_seq TO community_app;
