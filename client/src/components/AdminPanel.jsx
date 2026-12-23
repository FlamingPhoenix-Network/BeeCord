import { useApp } from "../context/AppContext";
import { useEffect, useState } from "../router";

export default function AdminPanel() {
  const {
    user,
    getAdminUsers,
    getAdminBadges,
    awardBadge,
    revokeBadge,
    setUserSuspension,
    setProfileUserId,
  } = useApp();
  const [users, setUsers] = useState([]);
  const [badges, setBadges] = useState([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [busyUserId, setBusyUserId] = useState("");
  const [error, setError] = useState("");

  async function refresh() {
    setError("");
    try {
      const [userList, badgeList] = await Promise.all([getAdminUsers(), getAdminBadges()]);
      setUsers(userList);
      setBadges(badgeList);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    refresh();
  }, []);

  async function changeBadge(target, badgeKey, grant) {
    setBusyUserId(target.id);
    setError("");
    try {
      if (grant) await awardBadge(target.id, badgeKey);
      else await revokeBadge(target.id, badgeKey);
      await refresh();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusyUserId("");
    }
  }

  async function toggleSuspension(target) {
    setBusyUserId(target.id);
    setError("");
    try {
      await setUserSuspension(target.id, !target.isBanned);
      await refresh();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusyUserId("");
    }
  }

  if (user.systemRole !== "admin") {
    return (
      <main className="flex h-full items-center justify-center p-6">
        <section className="card max-w-md p-6 text-center">
          <h1 className="text-lg font-semibold text-white">Administrator access required</h1>
          <p className="mt-2 text-sm text-slate-400">This area is only available to BeeCord system administrators.</p>
        </section>
      </main>
    );
  }

  const filteredUsers = users.filter((account) => (
    `${account.displayName} ${account.username} ${account.email}`.toLowerCase().includes(query.toLowerCase())
  ));
  const suspendedCount = users.filter((account) => account.isBanned).length;

  return (
    <main className="h-full min-w-0 flex-1 overflow-y-auto bg-discord-bg">
      <div className="mx-auto max-w-5xl space-y-6 p-4 sm:p-8">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-amber-300">BeeCord control room</p>
            <h1 className="mt-2 text-3xl font-bold tracking-tight text-white">System administration</h1>
            <p className="mt-2 text-sm text-slate-400">Manage accounts, suspensions, and community badges.</p>
          </div>
          <span className="rounded-full border border-amber-300/20 bg-amber-300/10 px-3 py-1.5 text-xs font-semibold text-amber-100">
            System Administrator
          </span>
        </header>

        <section className="grid gap-3 sm:grid-cols-2">
          <div className="card p-4">
            <p className="text-xs font-medium uppercase tracking-wider text-slate-500">Accounts</p>
            <p className="mt-2 text-2xl font-bold text-white">{users.length}</p>
          </div>
          <div className="card p-4">
            <p className="text-xs font-medium uppercase tracking-wider text-slate-500">Suspended accounts</p>
            <p className="mt-2 text-2xl font-bold text-white">{suspendedCount}</p>
          </div>
        </section>

        <section className="card overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-700/70 p-4">
            <div>
              <h2 className="font-semibold text-white">Accounts</h2>
              <p className="mt-1 text-xs text-slate-500">Profiles, badges, and account-level moderation.</p>
            </div>
            <input
              aria-label="Search accounts"
              className="input max-w-xs text-sm"
              placeholder="Search name or email"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </div>

          {error && <p role="alert" className="m-4 rounded-xl bg-red-950/50 p-3 text-sm text-red-200">{error}</p>}
          {loading && <p className="p-6 text-center text-sm text-slate-400">Loading accounts…</p>}
          {!loading && !error && filteredUsers.length === 0 && (
            <p className="p-6 text-center text-sm text-slate-400">No accounts match that search.</p>
          )}
          <div className="divide-y divide-slate-800/80">
            {filteredUsers.map((account) => (
              <article key={account.id} className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <button
                    className="truncate text-left font-semibold text-slate-100 hover:text-amber-200"
                    onClick={() => setProfileUserId(account.id)}
                  >
                    {account.displayName} <span className="font-normal text-slate-500">@{account.username}</span>
                  </button>
                  <p className="mt-1 truncate text-xs text-slate-500">{account.email}</p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {account.badges.map((badge) => (
                      <span key={badge.key} className="inline-flex items-center gap-1 rounded-full bg-amber-400/10 pl-2 pr-1 py-0.5 text-[10px] font-medium text-amber-100">
                        {badge.name}
                        {badge.key !== "system_administrator" && (
                          <button
                            type="button"
                            aria-label={`Remove ${badge.name} badge from ${account.username}`}
                            className="rounded-full px-1 text-amber-100/70 hover:bg-amber-200/20 hover:text-white"
                            disabled={busyUserId === account.id}
                            onClick={() => changeBadge(account, badge.key, false)}
                          >
                            ×
                          </button>
                        )}
                      </span>
                    ))}
                    {account.isBanned && (
                      <span className="rounded-full bg-red-400/10 px-2 py-0.5 text-[10px] font-medium text-red-200">Suspended</span>
                    )}
                  </div>
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <select
                    aria-label={`Award a badge to ${account.username}`}
                    className="input w-auto min-w-36 text-xs"
                    value=""
                    disabled={busyUserId === account.id}
                    onChange={(event) => {
                      if (event.target.value) changeBadge(account, event.target.value, true);
                    }}
                  >
                    <option value="">Award badge…</option>
                    {badges
                      .filter((badge) => !account.badges.some((assigned) => assigned.key === badge.key))
                      .map((badge) => <option key={badge.key} value={badge.key}>{badge.name}</option>)}
                  </select>
                  {account.systemRole !== "admin" && account.id !== user.id && (
                    <button
                      className={`rounded-lg px-3 py-2 text-xs font-medium transition-colors ${
                        account.isBanned
                          ? "bg-emerald-500/10 text-emerald-200 hover:bg-emerald-500/20"
                          : "bg-red-500/10 text-red-200 hover:bg-red-500/20"
                      }`}
                      disabled={busyUserId === account.id}
                      onClick={() => toggleSuspension(account)}
                    >
                      {account.isBanned ? "Restore account" : "Suspend"}
                    </button>
                  )}
                </div>
              </article>
            ))}
          </div>
        </section>
      </div>
    </main>
  );
}
