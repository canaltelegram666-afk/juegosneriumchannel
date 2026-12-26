CREATE TABLE IF NOT EXISTS community.dragon_gifts (
  gift_key text NOT NULL,
  game_user_id bigint NOT NULL REFERENCES community.dragon_accounts(game_user_id) ON DELETE CASCADE,
  xp integer NOT NULL CHECK (xp > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  claimed_at timestamptz,
  seen_at timestamptz,
  PRIMARY KEY (gift_key, game_user_id),
  CHECK (seen_at IS NULL OR claimed_at IS NOT NULL)
);

INSERT INTO community.dragon_gifts (gift_key, game_user_id, xp)
SELECT 'navidad-2026', a.game_user_id, 1000
FROM community.dragon_accounts AS a
JOIN community.dragon_game_states AS s USING (game_user_id)
ON CONFLICT (gift_key, game_user_id) DO NOTHING;
