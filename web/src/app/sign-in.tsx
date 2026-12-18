"use client";

import { FormEvent, useState } from "react";
import { ApprovedRole, loadApproval } from "@/lib/shared-data";
import { isSupabaseConfigured, setStoredApprovedEmail } from "@/lib/supabase";
import { BorderBeam } from "@/components/ui/border-beam";
import { ThemeToggle } from "./theme-provider";

export default function SignIn({
  onSignedIn,
}: {
  onSignedIn: (email: string, role: ApprovedRole) => void;
}) {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function handleSignIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const clean = email.trim().toLowerCase();
    if (!isSupabaseConfigured || !clean || busy) return;
    setBusy(true);
    setError("");
    try {
      const role = await loadApproval(clean);
      if (!role) {
        setError("This email is not on the approved list in Supabase SQL.");
        return;
      }
      setStoredApprovedEmail(clean);
      onSignedIn(clean, role);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Could not verify this email.";
      if (message.toLowerCase().includes("permission denied")) {
        setError("Direct email sign-in SQL has not been applied in Supabase yet. Run the latest migration in Supabase SQL Editor.");
      } else {
        setError(message);
      }
    } finally {
      setBusy(false);
    }
  }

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
            <h1 className="text-3xl font-bold tracking-tight text-[#0f3b6e]">Sign in</h1>
            <p className="mt-2.5 text-sm leading-relaxed text-[#5c6a78]">
              Enter an approved company email address added in Supabase SQL to open the workspace directly—no email link needed.
            </p>
            <form onSubmit={handleSignIn} className="mt-7">
              <label className="block text-sm font-semibold text-[#2d3e50]">
                Approved email address
                <input
                  type="email"
                  required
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
                {busy ? "Checking email…" : "Sign in"}
              </button>
            </form>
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
