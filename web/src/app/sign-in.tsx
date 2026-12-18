"use client";

import { FormEvent, useState } from "react";
import { AuthSession, checkApprovedEmail, setInitialPassword, signInWithPassword } from "@/lib/shared-data";
import { isSupabaseConfigured, setStoredSession } from "@/lib/supabase";
import { BorderBeam } from "@/components/ui/border-beam";
import { ThemeToggle } from "./theme-provider";

type Mode = "email" | "password" | "setup";

export default function SignIn({
  onSignedIn,
}: {
  onSignedIn: (session: AuthSession) => void;
}) {
  const [mode, setMode] = useState<Mode>("email");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const hasMinLength = password.length >= 8;
  const hasUppercase = /[A-Z]/.test(password);
  const hasNumber = /[0-9]/.test(password);
  const passwordsMatch = password.length > 0 && password === confirmPassword;
  const setupValid = hasMinLength && hasUppercase && hasNumber && passwordsMatch;

  function formatAuthError(err: unknown) {
    const message = err instanceof Error ? err.message : "Could not sign in right now.";
    if (message.toLowerCase().includes("could not find the function") || message.toLowerCase().includes("permission denied")) {
      return "Run the password SQL migration (20261218111000_approved_email_password_auth.sql) in Supabase SQL Editor first.";
    }
    return message;
  }

  async function handleEmailSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const clean = email.trim().toLowerCase();
    if (!isSupabaseConfigured || !clean || busy) return;
    setBusy(true);
    setError("");
    try {
      const result = await checkApprovedEmail(clean);
      if (!result.approved) {
        setError("This email is not on the approved list in Supabase SQL.");
        return;
      }
      setEmail(clean);
      setPassword("");
      setConfirmPassword("");
      setShowPassword(false);
      setMode(result.hasPassword ? "password" : "setup");
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setBusy(false);
    }
  }

  async function handlePasswordSignIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!isSupabaseConfigured || !password || busy) return;
    setBusy(true);
    setError("");
    try {
      const session = await signInWithPassword(email, password);
      setStoredSession(session.token, session.email);
      onSignedIn(session);
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleCreatePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!isSupabaseConfigured || !setupValid || busy) return;
    setBusy(true);
    setError("");
    try {
      const session = await setInitialPassword(email, password);
      setStoredSession(session.token, session.email);
      onSignedIn(session);
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setBusy(false);
    }
  }

  function changeEmail() {
    setMode("email");
    setPassword("");
    setConfirmPassword("");
    setError("");
  }

  const ruleClass = (ok: boolean) =>
    `flex items-center gap-2 text-xs font-semibold ${ok ? "text-[#245c3c]" : "text-[#6d7b89]"}`;

  return (
    <main className="relative flex min-h-screen items-center justify-center px-4 py-10 text-[#16263a]">
      <div className="fixed right-4 top-4 z-20">
        <ThemeToggle variant="header" />
      </div>
      <BorderBeam size="md" colorVariant="colorful" borderRadius={24} className="block w-full max-w-md">
        <div className="arch-card panel-enter w-full overflow-hidden rounded-3xl">
          <div className="brand-rule w-full" aria-hidden="true" />
          <div className="p-6 sm:p-9">
            <div className="mb-7 flex items-center gap-3">
              <span className="grid size-11 place-items-center rounded-2xl bg-[#0f3b6e] text-white shadow-sm" aria-hidden="true">
                <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z" />
                </svg>
              </span>
              <div>
                <p className="text-xs font-bold uppercase tracking-[.16em] text-[#e04826]">Crystal Water</p>
                <p className="text-sm font-bold text-[#0f3b6e]">Quotation Maker</p>
              </div>
            </div>

            {mode === "email" && (
              <div className="panel-enter">
                <h1 className="text-3xl font-bold tracking-tight text-[#0f3b6e]">Sign in</h1>
                <p className="mt-2.5 text-sm leading-relaxed text-[#5c6a78]">
                  Enter your SQL-approved company email address to continue with your password—no sign-in link needed.
                </p>
                <form onSubmit={handleEmailSubmit} className="mt-7">
                  <label className="block text-sm font-semibold text-[#2d3e50]">
                    Approved email address
                    <input
                      type="email"
                      required
                      autoFocus
                      autoComplete="email"
                      value={email}
                      onChange={(event) => { setEmail(event.target.value); setError(""); }}
                      className="mt-2 h-13 w-full rounded-xl border border-[#dcd9d0] bg-[#fcfbf9] px-4 text-base text-[#16263a] outline-none transition focus:border-[#0f3b6e] focus:bg-white focus:ring-3 focus:ring-[#0f3b6e]/12"
                      placeholder="you@example.com"
                    />
                  </label>
                  <button
                    type="submit"
                    disabled={busy || !email.trim()}
                    className="tap mt-5 min-h-13 w-full rounded-xl bg-[#0f3b6e] px-5 text-sm font-bold text-white shadow-sm hover:bg-[#0c2f59] disabled:bg-[#b5bec7]"
                  >
                    {busy ? "Checking email…" : "Continue"}
                  </button>
                </form>
              </div>
            )}

            {mode === "password" && (
              <div className="panel-enter">
                <h1 className="text-3xl font-bold tracking-tight text-[#0f3b6e]">Enter password</h1>
                <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-[#e3e1da] bg-[#faf9f6] px-3.5 py-2.5 text-xs">
                  <span className="truncate font-semibold text-[#2d3e50]">{email}</span>
                  <button type="button" onClick={changeEmail} className="tap shrink-0 font-bold text-[#e04826]">
                    Change
                  </button>
                </div>
                <form onSubmit={handlePasswordSignIn} className="mt-6">
                  <label className="block text-sm font-semibold text-[#2d3e50]">
                    Password
                    <div className="relative mt-2">
                      <input
                        type={showPassword ? "text" : "password"}
                        required
                        autoFocus
                        autoComplete="current-password"
                        value={password}
                        onChange={(event) => { setPassword(event.target.value); setError(""); }}
                        className="h-13 w-full rounded-xl border border-[#dcd9d0] bg-[#fcfbf9] pl-4 pr-16 text-base text-[#16263a] outline-none transition focus:border-[#0f3b6e] focus:bg-white focus:ring-3 focus:ring-[#0f3b6e]/12"
                        placeholder="Enter your password"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        className="tap absolute right-2 top-1/2 -translate-y-1/2 rounded-lg px-2.5 py-1.5 text-xs font-bold text-[#5c6a78] hover:text-[#0f3b6e]"
                      >
                        {showPassword ? "Hide" : "Show"}
                      </button>
                    </div>
                  </label>
                  <button
                    type="submit"
                    disabled={busy || !password}
                    className="tap mt-5 min-h-13 w-full rounded-xl bg-[#0f3b6e] px-5 text-sm font-bold text-white shadow-sm hover:bg-[#0c2f59] disabled:bg-[#b5bec7]"
                  >
                    {busy ? "Signing in…" : "Sign in"}
                  </button>
                </form>
              </div>
            )}

            {mode === "setup" && (
              <div className="panel-enter">
                <h1 className="text-2xl font-bold tracking-tight text-[#0f3b6e] sm:text-3xl">Create your password</h1>
                <p className="mt-2 text-sm text-[#5c6a78]">
                  First-time setup for your approved email. You will use this password next time you sign in.
                </p>
                <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-[#e3e1da] bg-[#faf9f6] px-3.5 py-2.5 text-xs">
                  <span className="truncate font-semibold text-[#2d3e50]">{email}</span>
                  <button type="button" onClick={changeEmail} className="tap shrink-0 font-bold text-[#e04826]">
                    Change
                  </button>
                </div>
                <form onSubmit={handleCreatePassword} className="mt-5 space-y-4">
                  <label className="block text-sm font-semibold text-[#2d3e50]">
                    New password
                    <div className="relative mt-2">
                      <input
                        type={showPassword ? "text" : "password"}
                        required
                        autoFocus
                        autoComplete="new-password"
                        value={password}
                        onChange={(event) => { setPassword(event.target.value); setError(""); }}
                        className="h-13 w-full rounded-xl border border-[#dcd9d0] bg-[#fcfbf9] pl-4 pr-16 text-base text-[#16263a] outline-none transition focus:border-[#0f3b6e] focus:bg-white focus:ring-3 focus:ring-[#0f3b6e]/12"
                        placeholder="Min. 8 chars, 1 capital, 1 number"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        className="tap absolute right-2 top-1/2 -translate-y-1/2 rounded-lg px-2.5 py-1.5 text-xs font-bold text-[#5c6a78] hover:text-[#0f3b6e]"
                      >
                        {showPassword ? "Hide" : "Show"}
                      </button>
                    </div>
                  </label>

                  <label className="block text-sm font-semibold text-[#2d3e50]">
                    Confirm password
                    <input
                      type={showPassword ? "text" : "password"}
                      required
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(event) => { setConfirmPassword(event.target.value); setError(""); }}
                      className="mt-2 h-13 w-full rounded-xl border border-[#dcd9d0] bg-[#fcfbf9] px-4 text-base text-[#16263a] outline-none transition focus:border-[#0f3b6e] focus:bg-white focus:ring-3 focus:ring-[#0f3b6e]/12"
                      placeholder="Re-enter your password"
                    />
                  </label>

                  <ul className="space-y-1.5 rounded-xl border border-[#eceae4] bg-[#faf9f6] p-3.5">
                    <li className={ruleClass(hasMinLength)}>
                      <span>{hasMinLength ? "✓" : "○"}</span> At least 8 characters
                    </li>
                    <li className={ruleClass(hasUppercase)}>
                      <span>{hasUppercase ? "✓" : "○"}</span> At least 1 uppercase letter (A–Z)
                    </li>
                    <li className={ruleClass(hasNumber)}>
                      <span>{hasNumber ? "✓" : "○"}</span> At least 1 number (0–9)
                    </li>
                    <li className={ruleClass(passwordsMatch)}>
                      <span>{passwordsMatch ? "✓" : "○"}</span> Passwords match
                    </li>
                  </ul>

                  <button
                    type="submit"
                    disabled={busy || !setupValid}
                    className="tap min-h-13 w-full rounded-xl bg-[#0f3b6e] px-5 text-sm font-bold text-white shadow-sm hover:bg-[#0c2f59] disabled:bg-[#b5bec7]"
                  >
                    {busy ? "Saving password…" : "Create password & sign in"}
                  </button>
                </form>
              </div>
            )}

            {error && (
              <p role="alert" className="panel-enter mt-5 rounded-xl border border-[#f5ccc4] bg-[#fff2ef] px-4 py-3 text-sm text-[#b93218]">
                {error}
              </p>
            )}
          </div>
        </div>
      </BorderBeam>
    </main>
  );
}
