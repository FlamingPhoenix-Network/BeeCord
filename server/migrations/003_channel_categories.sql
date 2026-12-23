CREATE TABLE server_categories (
  id UUID PRIMARY KEY,
  server_id UUID NOT NULL REFERENCES servers(id) ON DELETE CASCADE,
  name VARCHAR(100) NOT NULL CHECK (LENGTH(BTRIM(name)) > 0),
  position INTEGER NOT NULL DEFAULT 0 CHECK (position >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX server_categories_order_idx
  ON server_categories (server_id, position, created_at);

ALTER TABLE channels
  ADD COLUMN category_id UUID REFERENCES server_categories(id) ON DELETE SET NULL,
  ADD COLUMN position INTEGER NOT NULL DEFAULT 0 CHECK (position >= 0);

CREATE INDEX channels_category_order_idx
  ON channels (server_id, category_id, position, created_at);
