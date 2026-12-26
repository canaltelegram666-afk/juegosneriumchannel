CREATE TABLE IF NOT EXISTS community.dragon_push_announcements (
  id text PRIMARY KEY,
  title text NOT NULL CHECK (length(title) <= 120),
  body text NOT NULL CHECK (length(body) <= 240),
  created_at timestamptz NOT NULL DEFAULT now(),
  claimed_at timestamptz,
  sent_at timestamptz,
  delivery jsonb
);
