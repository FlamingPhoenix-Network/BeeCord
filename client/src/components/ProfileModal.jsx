import { useApp } from "../context/AppContext";
import { useEffect, useState } from "../router";

const emptyProfile = {
  username: "",
  displayName: "",
  aboutMe: "",
  avatarUrl: "",
  bannerUrl: "",
  customStatus: "",
  badges: [],
  createdAt: null,
};

function Avatar({ profile, size = "h-20 w-20" }) {
  return (
    <div className={`relative flex ${size} shrink-0 items-center justify-center overflow-hidden rounded-full border-4 border-slate-900 bg-amber-500 text-2xl font-bold text-slate-950`}>
      {profile.displayName?.charAt(0).toUpperCase() || profile.username?.charAt(0).toUpperCase() || "B"}
      {profile.avatarUrl && (
        <img
          src={profile.avatarUrl}
          alt=""
          className="absolute inset-0 h-full w-full object-cover"
          onError={(event) => event.currentTarget.remove()}
        />
      )}
    </div>
  );
}

export default function ProfileModal() {
  const { profileUserId, setProfileUserId, user, getProfile, updateProfile } = useApp();
  const [profile, setProfile] = useState(null);
  const [draft, setDraft] = useState(emptyProfile);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const isSelf = profileUserId === user?.id;

  useEffect(() => {
    if (!profileUserId) return undefined;
    let active = true;
    setLoading(true);
    setError("");
    getProfile(profileUserId)
      .then((nextProfile) => {
        if (!active) return;
        setProfile(nextProfile);
        setDraft({
          username: nextProfile.username || "",
          displayName: nextProfile.displayName || nextProfile.username || "",
          aboutMe: nextProfile.aboutMe || "",
          avatarUrl: nextProfile.avatarUrl || "",
          bannerUrl: nextProfile.bannerUrl || "",
          customStatus: nextProfile.customStatus || "",
        });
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
  }, [profileUserId, getProfile]);

  if (!profileUserId) return null;

  async function saveProfile(event) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      const updated = await updateProfile(draft);
      setProfile(updated);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 backdrop-blur-sm sm:p-6"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) setProfileUserId(null);
      }}
    >
      <section
        aria-labelledby="profile-title"
        aria-modal="true"
        className="max-h-[92dvh] w-full max-w-xl overflow-hidden rounded-3xl border border-slate-700/80 bg-slate-900 shadow-2xl shadow-black/50"
        role="dialog"
      >
        <div className="relative h-32 overflow-hidden bg-gradient-to-br from-amber-500/50 via-amber-900/30 to-slate-800 sm:h-40">
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(251,191,36,0.35),transparent_55%)]" />
          {profile?.bannerUrl && (
            <img
              src={profile.bannerUrl}
              alt=""
              className="absolute inset-0 h-full w-full object-cover"
              onError={(event) => event.currentTarget.remove()}
            />
          )}
          <button
            type="button"
            aria-label="Close profile"
            className="absolute right-3 top-3 rounded-full bg-black/40 px-3 py-1.5 text-sm text-white transition-colors hover:bg-black/70"
            onClick={() => setProfileUserId(null)}
          >
            Close
          </button>
          <div className="absolute -bottom-1 left-5">
            {profile && <Avatar profile={profile} />}
          </div>
        </div>

        <div className="max-h-[calc(92dvh-8rem)] overflow-y-auto px-5 pb-6 pt-5 sm:max-h-[calc(92dvh-10rem)] sm:px-7">
          {loading && <p className="py-8 text-center text-sm text-slate-400">Loading profile…</p>}
          {!loading && error && <p role="alert" className="rounded-xl bg-red-950/50 p-3 text-sm text-red-200">{error}</p>}
          {!loading && profile && (
            <>
              <div className="mb-5 flex flex-wrap items-start justify-between gap-3 pl-24">
                <div className="min-w-0">
                  <h2 id="profile-title" className="truncate text-xl font-bold text-white">{profile.displayName}</h2>
                  <p className="text-sm text-slate-400">@{profile.username}</p>
                </div>
                {profile.systemRole === "admin" && (
                  <span className="rounded-full border border-amber-400/30 bg-amber-400/10 px-3 py-1 text-xs font-semibold text-amber-200">
                    System Administrator
                  </span>
                )}
              </div>

              {profile.customStatus && (
                <p className="mb-4 rounded-xl bg-slate-800/80 px-3 py-2 text-sm text-slate-300">
                  {profile.customStatus}
                </p>
              )}
              {profile.badges?.length > 0 && (
                <section className="mb-5">
                  <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">Badges</h3>
                  <div className="flex flex-wrap gap-2">
                    {profile.badges.map((badge) => (
                      <span key={badge.key} title={badge.description} className="rounded-full border border-amber-300/20 bg-amber-400/10 px-3 py-1 text-xs font-medium text-amber-100">
                        {badge.name}
                      </span>
                    ))}
                  </div>
                </section>
              )}

              {isSelf ? (
                <form onSubmit={saveProfile} className="space-y-3 border-t border-slate-800 pt-5">
                  <h3 className="text-sm font-semibold text-white">Customize your profile</h3>
                  <label className="block text-xs font-medium text-slate-400">
                    Display name
                    <input
                      className="input mt-1 text-sm"
                      maxLength={32}
                      required
                      value={draft.displayName}
                      onChange={(event) => setDraft({ ...draft, displayName: event.target.value })}
                    />
                  </label>
                  <label className="block text-xs font-medium text-slate-400">
                    Username
                    <input
                      className="input mt-1 text-sm"
                      maxLength={24}
                      minLength={3}
                      pattern="[A-Za-z0-9_]{3,24}"
                      required
                      value={draft.username}
                      onChange={(event) => setDraft({ ...draft, username: event.target.value })}
                    />
                  </label>
                  <label className="block text-xs font-medium text-slate-400">
                    About me
                    <textarea
                      className="input mt-1 min-h-24 resize-y text-sm"
                      maxLength={500}
                      value={draft.aboutMe}
                      onChange={(event) => setDraft({ ...draft, aboutMe: event.target.value })}
                    />
                  </label>
                  <label className="block text-xs font-medium text-slate-400">
                    Status
                    <input
                      className="input mt-1 text-sm"
                      maxLength={128}
                      value={draft.customStatus}
                      onChange={(event) => setDraft({ ...draft, customStatus: event.target.value })}
                    />
                  </label>
                  <label className="block text-xs font-medium text-slate-400">
                    Avatar image URL (HTTPS)
                    <input
                      className="input mt-1 text-sm"
                      type="url"
                      value={draft.avatarUrl}
                      onChange={(event) => setDraft({ ...draft, avatarUrl: event.target.value })}
                    />
                  </label>
                  <label className="block text-xs font-medium text-slate-400">
                    Banner image URL (HTTPS)
                    <input
                      className="input mt-1 text-sm"
                      type="url"
                      value={draft.bannerUrl}
                      onChange={(event) => setDraft({ ...draft, bannerUrl: event.target.value })}
                    />
                  </label>
                  {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
                  <button className="btn-primary w-full" disabled={saving}>
                    {saving ? "Saving…" : "Save profile"}
                  </button>
                </form>
              ) : (
                <section className="border-t border-slate-800 pt-5">
                  <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">About me</h3>
                  <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-300">
                    {profile.aboutMe || "This user hasn’t added an about me yet."}
                  </p>
                </section>
              )}
              <p className="mt-5 text-xs text-slate-500">
                Joined {profile.createdAt ? new Date(profile.createdAt).toLocaleDateString(undefined, { month: "long", year: "numeric" }) : "BeeCord"}
              </p>
            </>
          )}
        </div>
      </section>
    </div>
  );
}
