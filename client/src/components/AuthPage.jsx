import { useState } from "react";
import { useApp } from "../context/AppContext";

export default function AuthPage() {
  const { login, register, authError } = useApp();
  const [mode, setMode] = useState("login");
  const [email, setEmail] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      if (mode === "register") {
        await register({ email, username, password });
      } else {
        await login({ email, password });
      }
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSubmitting(false);
    }
  }

  const message = error || authError;

  return (
    <main className="min-h-screen flex items-center justify-center bg-discord-bg px-4 py-10">
      <section className="w-full max-w-md rounded-2xl border border-slate-700 bg-discord-sidebar p-7 shadow-2xl">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-bee-500 text-xl font-bold text-white">B</div>
          <h1 className="text-2xl font-bold text-white">{mode === "register" ? "Join BeeCord" : "Welcome back"}</h1>
          <p className="mt-1 text-sm text-slate-400">
            {mode === "register" ? "Create your account and find your hive." : "Sign in to continue to your hive."}
          </p>
        </div>

        <div className="mb-5 grid grid-cols-2 rounded-lg bg-slate-900 p-1">
          {["login", "register"].map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => {
                setMode(item);
                setError("");
              }}
              className={`rounded-md py-2 text-sm font-medium capitalize ${mode === item ? "bg-slate-700 text-white" : "text-slate-400 hover:text-white"}`}
            >
              {item}
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === "register" && (
            <label className="block text-sm text-slate-300">
              Username
              <input
                className="input mt-1 w-full"
                autoComplete="username"
                minLength={3}
                maxLength={24}
                pattern="[A-Za-z0-9_]{3,24}"
                required
                value={username}
                onChange={(event) => setUsername(event.target.value)}
              />
              <span className="mt-1 block text-xs text-slate-500">3-24 letters, numbers, or underscores</span>
            </label>
          )}
          <label className="block text-sm text-slate-300">
            Email
            <input
              className="input mt-1 w-full"
              type="email"
              autoComplete="email"
              maxLength={254}
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </label>
          <label className="block text-sm text-slate-300">
            Password
            <input
              className="input mt-1 w-full"
              type="password"
              autoComplete={mode === "register" ? "new-password" : "current-password"}
              minLength={mode === "register" ? 12 : undefined}
              maxLength={72}
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
            {mode === "register" && <span className="mt-1 block text-xs text-slate-500">Use at least 12 characters.</span>}
          </label>

          {message && <p role="alert" className="rounded-lg border border-red-500/30 bg-red-900/20 p-3 text-sm text-red-300">{message}</p>}

          <button className="btn-primary w-full py-2.5" disabled={submitting}>
            {submitting ? "Please wait…" : mode === "register" ? "Create account" : "Sign in"}
          </button>
        </form>
        <p className="mt-5 text-center text-xs leading-relaxed text-slate-500">
          See the public{" "}
          <a
            className="text-amber-300 underline underline-offset-2 hover:text-amber-200"
            href={`${import.meta.env.BASE_URL}policy.html`}
          >
            Privacy &amp; Community Policy
          </a>
          .
        </p>
      </section>
    </main>
  );
}
