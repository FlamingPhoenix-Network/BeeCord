ALTER TABLE server_categories
  ADD CONSTRAINT server_categories_server_id_id_unique UNIQUE (server_id, id);

ALTER TABLE channels
  ADD CONSTRAINT channels_server_id_id_unique UNIQUE (server_id, id);

CREATE TABLE server_roles (
  id UUID PRIMARY KEY,
  server_id UUID NOT NULL REFERENCES servers(id) ON DELETE CASCADE,
  name VARCHAR(32) NOT NULL CHECK (LENGTH(BTRIM(name)) > 0),
  base_role TEXT CHECK (base_role IN ('owner', 'admin', 'moderator', 'member')),
  color VARCHAR(7) NOT NULL DEFAULT '#64748b' CHECK (color ~ '^#[0-9A-Fa-f]{6}$'),
  position INTEGER NOT NULL DEFAULT 0 CHECK (position >= 0),
  permissions TEXT[] NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (server_id, id)
);

CREATE UNIQUE INDEX server_roles_name_idx ON server_roles (server_id, LOWER(name));
CREATE UNIQUE INDEX server_roles_base_role_idx ON server_roles (server_id, base_role)
  WHERE base_role IS NOT NULL;
CREATE INDEX server_roles_position_idx ON server_roles (server_id, position DESC);

CREATE TABLE server_member_roles (
  server_id UUID NOT NULL,
  user_id UUID NOT NULL,
  role_id UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (server_id, user_id, role_id),
  FOREIGN KEY (server_id, user_id)
    REFERENCES server_members(server_id, user_id) ON DELETE CASCADE,
  FOREIGN KEY (server_id, role_id)
    REFERENCES server_roles(server_id, id) ON DELETE CASCADE
);

CREATE TABLE server_permission_overrides (
  id UUID PRIMARY KEY,
  server_id UUID NOT NULL,
  role_id UUID NOT NULL,
  category_id UUID,
  channel_id UUID,
  allow_permissions TEXT[] NOT NULL DEFAULT '{}',
  deny_permissions TEXT[] NOT NULL DEFAULT '{}',
  CHECK ((category_id IS NOT NULL) <> (channel_id IS NOT NULL)),
  CHECK (NOT (allow_permissions && deny_permissions)),
  FOREIGN KEY (server_id, role_id)
    REFERENCES server_roles(server_id, id) ON DELETE CASCADE,
  FOREIGN KEY (server_id, category_id)
    REFERENCES server_categories(server_id, id) ON DELETE CASCADE,
  FOREIGN KEY (server_id, channel_id)
    REFERENCES channels(server_id, id) ON DELETE CASCADE
);

CREATE UNIQUE INDEX server_permission_overrides_category_idx
  ON server_permission_overrides (server_id, category_id, role_id)
  WHERE category_id IS NOT NULL;
CREATE UNIQUE INDEX server_permission_overrides_channel_idx
  ON server_permission_overrides (server_id, channel_id, role_id)
  WHERE channel_id IS NOT NULL;
CREATE INDEX server_permission_overrides_role_idx
  ON server_permission_overrides (server_id, role_id);

INSERT INTO server_roles (id, server_id, name, base_role, color, position, permissions)
SELECT gen_random_uuid(), s.id, role.name, role.base_role, role.color, role.position, role.permissions
FROM servers s
CROSS JOIN (VALUES
  ('Member', 'member', '#64748b', 10, ARRAY['view_channels', 'send_messages', 'connect_voice']::TEXT[]),
  ('Moderator', 'moderator', '#22c55e', 50, ARRAY['view_channels', 'send_messages', 'connect_voice', 'manage_messages', 'manage_channels', 'manage_members', 'manage_invites']::TEXT[]),
  ('Admin', 'admin', '#f59e0b', 80, ARRAY['view_channels', 'send_messages', 'connect_voice', 'manage_messages', 'manage_channels', 'manage_roles', 'manage_members', 'manage_invites', 'manage_server']::TEXT[]),
  ('Owner', 'owner', '#ef4444', 100, ARRAY['view_channels', 'send_messages', 'connect_voice', 'manage_messages', 'manage_channels', 'manage_roles', 'manage_members', 'manage_invites', 'manage_server']::TEXT[])
) AS role(name, base_role, color, position, permissions);
