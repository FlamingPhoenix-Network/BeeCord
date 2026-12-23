import { useApp } from "../context/AppContext";
import { useEffect, useState } from "../router";

const permissionOptions = [
  ["view_channels", "View channels"],
  ["send_messages", "Send messages"],
  ["connect_voice", "Join voice channels"],
  ["manage_messages", "Manage messages"],
  ["manage_channels", "Manage channels and categories"],
  ["manage_roles", "Manage roles and permissions"],
  ["manage_members", "Kick, ban, and manage members"],
  ["manage_invites", "Create server invites"],
  ["manage_server", "Manage server settings"],
];

export default function ServerSettingsModal({ serverId, onClose }) {
  const {
    channels,
    categories,
    getServerRoles,
    createServerRole,
    updateServerRole,
    deleteServerRole,
    getPermissionOverrides,
    updatePermissionOverride,
  } = useApp();
  const [tab, setTab] = useState("roles");
  const [roles, setRoles] = useState([]);
  const [selectedRoleId, setSelectedRoleId] = useState("");
  const [roleName, setRoleName] = useState("");
  const [roleColor, setRoleColor] = useState("#64748b");
  const [rolePermissions, setRolePermissions] = useState([]);
  const [isCreatingRole, setIsCreatingRole] = useState(false);
  const [scopeValue, setScopeValue] = useState("");
  const [scopeRoleId, setScopeRoleId] = useState("");
  const [overrides, setOverrides] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    getServerRoles(serverId)
      .then((result) => {
        if (!active) return;
        setRoles(result.roles);
        setSelectedRoleId(result.roles.find((role) => role.baseRole === "member")?.id || "");
        setScopeRoleId(result.roles.find((role) => role.baseRole !== "owner")?.id || "");
      })
      .catch((requestError) => {
        if (active) setError(requestError.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [serverId]);

  const selectedRole = roles.find((role) => role.id === selectedRoleId);

  useEffect(() => {
    setRoleName(isCreatingRole ? "" : selectedRole?.name || "");
    setRoleColor(isCreatingRole ? "#64748b" : selectedRole?.color || "#64748b");
    setRolePermissions(isCreatingRole ? [] : selectedRole?.permissions || []);
  }, [selectedRole?.id, isCreatingRole]);

  const selectedScope = scopeValue
    ? {
      type: scopeValue.split(":")[0],
      id: scopeValue.split(":")[1],
    }
    : null;

  useEffect(() => {
    if (tab !== "overrides" || !selectedScope) {
      setOverrides([]);
      return undefined;
    }
    let active = true;
    getPermissionOverrides(serverId, selectedScope.type, selectedScope.id)
      .then((result) => {
        if (active) setOverrides(result);
      })
      .catch((requestError) => {
        if (active) setError(requestError.message);
      });
    return () => {
      active = false;
    };
  }, [serverId, tab, scopeValue]);

  const selectedOverride = overrides.find((item) => item.roleId === scopeRoleId);

  function toggleRolePermission(permission) {
    setRolePermissions((current) => current.includes(permission)
      ? current.filter((item) => item !== permission)
      : [...current, permission]);
  }

  function setOverride(permission, value) {
    setOverrides((current) => {
      const next = current.filter((item) => item.roleId !== scopeRoleId);
      const existing = selectedOverride || {
        roleId: scopeRoleId,
        allowPermissions: [],
        denyPermissions: [],
      };
      const allowPermissions = existing.allowPermissions.filter((item) => item !== permission);
      const denyPermissions = existing.denyPermissions.filter((item) => item !== permission);
      if (value === "allow") allowPermissions.push(permission);
      if (value === "deny") denyPermissions.push(permission);
      if (allowPermissions.length || denyPermissions.length) {
        next.push({ ...existing, allowPermissions, denyPermissions });
      }
      return next;
    });
  }

  async function saveRole(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const details = { name: roleName, color: roleColor, permissions: rolePermissions };
      const role = isCreatingRole
        ? await createServerRole(serverId, details)
        : await updateServerRole(serverId, selectedRoleId, details);
      setRoles((current) => isCreatingRole
        ? [role, ...current]
        : current.map((item) => item.id === role.id ? role : item));
      setSelectedRoleId(role.id);
      setIsCreatingRole(false);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteRole() {
    if (!selectedRole || !window.confirm(`Delete the ${selectedRole.name} role? Members will lose it.`)) return;
    setBusy(true);
    setError("");
    try {
      await deleteServerRole(serverId, selectedRole.id);
      setRoles((current) => current.filter((role) => role.id !== selectedRole.id));
      setSelectedRoleId(roles.find((role) => role.id !== selectedRole.id)?.id || "");
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  async function saveOverrides() {
    if (!selectedScope || !scopeRoleId) return;
    const override = overrides.find((item) => item.roleId === scopeRoleId) || {
      allowPermissions: [],
      denyPermissions: [],
    };
    setBusy(true);
    setError("");
    try {
      await updatePermissionOverride(serverId, {
        scopeType: selectedScope.type,
        scopeId: selectedScope.id,
        roleId: scopeRoleId,
        allowPermissions: override.allowPermissions,
        denyPermissions: override.denyPermissions,
      });
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  const scopes = [
    ...categories.map((category) => ({
      value: `category:${category.id}`,
      label: `Category: ${category.name}`,
    })),
    ...channels.map((channel) => ({
      value: `channel:${channel.id}`,
      label: `Channel: ${channel.name}`,
    })),
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 backdrop-blur-sm sm:p-6"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="server-settings-title"
        className="flex max-h-[min(90dvh,52rem)] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-slate-700 bg-discord-bg shadow-2xl"
      >
        <header className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[.18em] text-amber-300">Server settings</p>
            <h2 id="server-settings-title" className="mt-1 text-lg font-bold text-white">Roles &amp; permissions</h2>
          </div>
          <button type="button" aria-label="Close server settings" className="rounded-lg px-3 py-2 text-slate-400 hover:bg-slate-800 hover:text-white" onClick={onClose}>×</button>
        </header>
        <div className="flex gap-2 border-b border-slate-800 px-5 py-3">
          {[
            ["roles", "Roles"],
            ["overrides", "Channel overrides"],
          ].map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => {
                setTab(value);
                setError("");
              }}
              className={`rounded-lg px-3 py-2 text-sm font-medium ${
                tab === value ? "bg-amber-400/10 text-amber-200" : "text-slate-400 hover:bg-slate-800 hover:text-white"
              }`}
            >{label}</button>
          ))}
        </div>
        {loading ? (
          <p className="p-8 text-sm text-slate-400">Loading server roles…</p>
        ) : (
          <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">
            {tab === "roles" ? (
              <div className="grid gap-5 md:grid-cols-[13rem_minmax(0,1fr)]">
                <div className="space-y-1">
                  {roles.filter((role) => role.baseRole !== "owner").map((role) => (
                    <button
                      key={role.id}
                      type="button"
                      onClick={() => {
                        setIsCreatingRole(false);
                        setSelectedRoleId(role.id);
                      }}
                      className={`flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm ${
                        role.id === selectedRoleId && !isCreatingRole
                          ? "bg-slate-700 text-white"
                          : "text-slate-400 hover:bg-slate-800 hover:text-white"
                      }`}
                    >
                      <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: role.color }} />
                      <span className="min-w-0 flex-1 truncate">{role.name}</span>
                      {role.isBuiltIn && <span className="text-[9px] uppercase text-slate-500">Base</span>}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => {
                      setIsCreatingRole(true);
                      setSelectedRoleId("");
                    }}
                    className={`mt-2 w-full rounded-lg border border-dashed px-3 py-2 text-left text-sm ${
                      isCreatingRole ? "border-amber-400 text-amber-200" : "border-slate-700 text-slate-400 hover:border-slate-500 hover:text-white"
                    }`}
                  >+ Create role</button>
                </div>
                <form onSubmit={saveRole} className="space-y-5">
                  <div className="flex flex-wrap items-end gap-3">
                    <label className="min-w-48 flex-1 text-xs font-semibold text-slate-400">
                      Role name
                      <input
                        className="input mt-1.5"
                        maxLength={32}
                        required
                        readOnly={selectedRole?.isBuiltIn}
                        value={roleName}
                        onChange={(event) => setRoleName(event.target.value)}
                      />
                    </label>
                    <label className="text-xs font-semibold text-slate-400">
                      Color
                      <input
                        className="mt-1.5 block h-10 w-16 cursor-pointer rounded-lg border border-slate-700 bg-slate-900 p-1"
                        type="color"
                        value={roleColor}
                        onChange={(event) => setRoleColor(event.target.value)}
                      />
                    </label>
                  </div>
                  <div>
                    <div className="mb-2">
                      <h3 className="text-sm font-semibold text-white">Server permissions</h3>
                      <p className="mt-1 text-xs text-slate-500">Higher roles manage lower roles. Owners always retain full access.</p>
                    </div>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {permissionOptions.map(([permission, label]) => (
                        <label key={permission} className="flex items-start gap-2 rounded-lg border border-slate-800 bg-slate-900/60 p-3 text-sm text-slate-300">
                          <input
                            className="mt-0.5 accent-amber-400"
                            type="checkbox"
                            checked={rolePermissions.includes(permission)}
                            disabled={permission === "manage_server" && selectedRole?.baseRole !== "admin"}
                            onChange={() => toggleRolePermission(permission)}
                          />
                          <span>{label}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                  {error && <p role="alert" className="rounded-lg border border-red-500/20 bg-red-950/50 p-3 text-sm text-red-200">{error}</p>}
                  <footer className="flex flex-wrap justify-between gap-3 border-t border-slate-800 pt-4">
                    {selectedRole && !selectedRole.isBuiltIn
                      ? <button type="button" className="btn-danger" disabled={busy} onClick={handleDeleteRole}>Delete role</button>
                      : <span />}
                    <button className="btn-primary ml-auto" disabled={busy || !roleName.trim()}>
                      {busy ? "Saving…" : isCreatingRole ? "Create role" : "Save role"}
                    </button>
                  </footer>
                </form>
              </div>
            ) : (
              <div className="mx-auto max-w-3xl space-y-5">
                <p className="text-sm leading-relaxed text-slate-400">
                  Overrides are applied after server role permissions. A channel override takes precedence over its category. If assigned roles conflict at the same level, an explicit allow wins.
                </p>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="text-xs font-semibold text-slate-400">
                    Category or channel
                    <select className="input mt-1.5" value={scopeValue} onChange={(event) => setScopeValue(event.target.value)}>
                      <option value="">Choose a target…</option>
                      {scopes.map((scope) => <option key={scope.value} value={scope.value}>{scope.label}</option>)}
                    </select>
                  </label>
                  <label className="text-xs font-semibold text-slate-400">
                    Role
                    <select className="input mt-1.5" value={scopeRoleId} onChange={(event) => setScopeRoleId(event.target.value)}>
                      <option value="">Choose a role…</option>
                      {roles.filter((role) => role.baseRole !== "owner").map((role) => (
                        <option key={role.id} value={role.id}>{role.name}</option>
                      ))}
                    </select>
                  </label>
                </div>
                {selectedScope && scopeRoleId ? (
                  <>
                    <div className="divide-y divide-slate-800 rounded-xl border border-slate-800">
                      {permissionOptions.filter(([permission]) => (
                        !["manage_roles", "manage_members", "manage_invites", "manage_server"].includes(permission)
                      )).map(([permission, label]) => {
                        const value = selectedOverride?.allowPermissions.includes(permission)
                          ? "allow"
                          : selectedOverride?.denyPermissions.includes(permission) ? "deny" : "inherit";
                        return (
                          <label key={permission} className="flex items-center justify-between gap-3 px-4 py-3 text-sm text-slate-300">
                            {label}
                            <select
                              className="input w-32"
                              value={value}
                              onChange={(event) => setOverride(permission, event.target.value)}
                            >
                              <option value="inherit">Inherit</option>
                              <option value="allow">Allow</option>
                              <option value="deny">Deny</option>
                            </select>
                          </label>
                        );
                      })}
                    </div>
                    {error && <p role="alert" className="rounded-lg border border-red-500/20 bg-red-950/50 p-3 text-sm text-red-200">{error}</p>}
                    <div className="flex justify-end">
                      <button type="button" className="btn-primary" disabled={busy} onClick={saveOverrides}>
                        {busy ? "Saving…" : "Save overrides"}
                      </button>
                    </div>
                  </>
                ) : (
                  <p className="rounded-xl border border-dashed border-slate-700 p-8 text-center text-sm text-slate-500">
                    Choose a category or channel and a role to configure overrides.
                  </p>
                )}
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
