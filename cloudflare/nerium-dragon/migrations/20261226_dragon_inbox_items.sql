CREATE TABLE IF NOT EXISTS community.dragon_inbox_items (
  id BIGSERIAL PRIMARY KEY,
  item_key TEXT NOT NULL,
  game_user_id BIGINT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('message','reward')),
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  reward_xp INTEGER NOT NULL DEFAULT 0 CHECK (reward_xp >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  read_at TIMESTAMPTZ,
  claimed_at TIMESTAMPTZ,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  UNIQUE (item_key, game_user_id),
  CHECK (kind <> 'message' OR reward_xp = 0)
);

CREATE INDEX IF NOT EXISTS dragon_inbox_items_user_created_idx
  ON community.dragon_inbox_items (game_user_id, created_at DESC);

INSERT INTO community.dragon_inbox_items
  (item_key, game_user_id, kind, title, body, reward_xp, created_at, read_at, claimed_at, metadata)
SELECT gift_key, game_user_id, 'reward',
  CASE WHEN gift_key = 'navidad-2026' THEN '¡Tu regalo de Navidad te espera!' ELSE 'Tienes una recompensa' END,
  CASE WHEN gift_key = 'navidad-2026' THEN 'Gracias por formar parte de NERIUM. Reclama tus 1.000 XP para celebrar estas fiestas.' ELSE 'Has recibido una recompensa. Entra para reclamarla.' END,
  xp, created_at, seen_at, claimed_at, jsonb_build_object('source', 'dragon_gifts')
FROM community.dragon_gifts
ON CONFLICT (item_key, game_user_id) DO NOTHING;
