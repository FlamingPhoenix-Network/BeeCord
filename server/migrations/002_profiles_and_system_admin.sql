ALTER TABLE users
  ADD COLUMN display_name VARCHAR(32) NOT NULL DEFAULT '',
  ADD COLUMN about_me VARCHAR(500) NOT NULL DEFAULT '',
  ADD COLUMN avatar_url TEXT NOT NULL DEFAULT '',
  ADD COLUMN banner_url TEXT NOT NULL DEFAULT '',
  ADD COLUMN custom_status VARCHAR(128) NOT NULL DEFAULT '',
  ADD COLUMN system_role TEXT NOT NULL DEFAULT 'user'
    CHECK (system_role IN ('user', 'admin'));

UPDATE users SET display_name = username WHERE display_name = '';

CREATE TABLE badges (
  key TEXT PRIMARY KEY,
  name VARCHAR(60) NOT NULL,
  description VARCHAR(200) NOT NULL
);

INSERT INTO badges (key, name, description) VALUES
  ('system_administrator', 'System Administrator', 'BeeCord site administrator'),
  ('early_supporter', 'Early Supporter', 'Helped BeeCord get started'),
  ('community_helper', 'Community Helper', 'Helped make the community better'),
  ('bug_hunter', 'Bug Hunter', 'Helped find and report issues');

CREATE TABLE user_badges (
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  badge_key TEXT NOT NULL REFERENCES badges(key) ON DELETE CASCADE,
  awarded_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, badge_key)
);

CREATE INDEX user_badges_user_idx ON user_badges (user_id, created_at);

CREATE TABLE system_user_bans (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  actor_id UUID NOT NULL REFERENCES users(id),
  reason VARCHAR(300) NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

WITH first_user AS (
  SELECT id FROM users ORDER BY created_at, id LIMIT 1
)
UPDATE users SET system_role = 'admin'
WHERE id = (SELECT id FROM first_user);

INSERT INTO user_badges (user_id, badge_key)
SELECT id, 'system_administrator' FROM users WHERE system_role = 'admin'
ON CONFLICT DO NOTHING;
