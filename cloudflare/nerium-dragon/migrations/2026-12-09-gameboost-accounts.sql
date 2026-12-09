-- GameBoost Dragon account schema.
-- Keep the schema aligned with the account API while preserving the existing
-- pet_users / pet_total tables used by legacy game features.

CREATE TABLE IF NOT EXISTS community.dragon_accounts (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  game_user_id bigint GENERATED ALWAYS AS (-id) STORED,
  username text NOT NULL,
  display_name text NOT NULL,
  password_hash text NOT NULL,
  avatar_id text NOT NULL DEFAULT 'dragon',
  avatar_data_url text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  last_login_at timestamptz,
  email text,
  unlocked_rank_frames jsonb NOT NULL DEFAULT '[]'::jsonb,
  equipped_rank_frame text NOT NULL DEFAULT '',
  CONSTRAINT dragon_accounts_game_user_id_key UNIQUE (game_user_id),
  CONSTRAINT dragon_accounts_username_key UNIQUE (username),
  CONSTRAINT dragon_accounts_username_check
    CHECK (username ~ '^[a-z0-9_-]{3,24}$'),
  CONSTRAINT dragon_accounts_display_name_check
    CHECK (char_length(display_name) >= 2 AND char_length(display_name) <= 24),
  CONSTRAINT dragon_accounts_avatar_id_check
    CHECK (avatar_id = ANY (ARRAY['dragon','phoenix','knight','mage','wolf','crown','blade','shield'])),
  CONSTRAINT dragon_accounts_avatar_data_url_check
    CHECK (char_length(avatar_data_url) <= 200000),
  CONSTRAINT dragon_accounts_equipped_rank_frame_check
    CHECK (equipped_rank_frame = ANY (ARRAY['','gold','silver','bronze']))
);

CREATE INDEX IF NOT EXISTS dragon_accounts_updated_at_idx
  ON community.dragon_accounts(updated_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS dragon_accounts_email_lower_key
  ON community.dragon_accounts(lower(email));

CREATE TABLE IF NOT EXISTS community.dragon_recovery_codes (
  account_id bigint PRIMARY KEY
    REFERENCES community.dragon_accounts(id) ON DELETE CASCADE,
  code_hash text NOT NULL,
  failed_attempts integer NOT NULL DEFAULT 0,
  locked_until timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT dragon_recovery_codes_failed_attempts_check
    CHECK (failed_attempts >= 0)
);

CREATE INDEX IF NOT EXISTS dragon_recovery_codes_locked_until_idx
  ON community.dragon_recovery_codes(locked_until);

GRANT USAGE ON SCHEMA community TO community_app;
GRANT SELECT, INSERT, UPDATE, DELETE
  ON community.dragon_accounts, community.dragon_recovery_codes
  TO community_app;
GRANT USAGE, SELECT ON SEQUENCE community.dragon_accounts_id_seq TO community_app;
