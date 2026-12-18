"use client";

import { FormEvent, useState } from "react";
import { supabase } from "@/lib/supabase";
import { BorderBeam } from "@/components/ui/border-beam";
import { ThemeToggle } from "./theme-provider";

export default function SignIn() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");

  async function requestLink(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || !email.trim()) return;
    setBusy(true); setError("");
    const { error } = await supabase.auth.signInWithOtp({
      email: email.trim().toLowerCase(),
      options: { emailRedirectTo: window.location.origin },
    });
    setBusy(false);
    if (error) setError(error.message);
    else setSent(true);
  }

  return (
    <main className="relative flex min-h-screen items-center justify-center px-4 py-10 text-[#16263a]">
      <div className="fixed right-4 top-4 z-20">
        <ThemeToggle variant="header" />
      </div>
      <BorderBeam size="md" colorVariant="colorful" borderRadius={24} className="block w-full max-w-md">
        <div className="arch-card panel-enter w-full overflow-hidden rounded-3xl">
        <div className="brand-rule w-full" aria-hidden="true" />
        <div className="p-7 sm:p-9">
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
            Enter an approved company email address. We will send a secure magic sign-in link.
          </p>
          <form onSubmit={requestLink} className="mt-7">
            <label className="block text-sm font-semibold text-[#2d3e50]">
              Email address
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(event) => { setEmail(event.target.value); setSent(false); }}
                className="mt-2 h-13 w-full rounded-xl border border-[#dcd9d0] bg-[#fcfbf9] px-4 text-base text-[#16263a] outline-none transition focus:border-[#0f3b6e] focus:bg-white focus:ring-3 focus:ring-[#0f3b6e]/12"
                placeholder="you@example.com"
              />
            </label>
            <button
              type="submit"
              disabled={busy || !email.trim()}
              className="tap mt-5 min-h-13 w-full rounded-xl bg-[#0f3b6e] px-5 text-sm font-bold text-white shadow-sm hover:bg-[#0c2f59] disabled:bg-[#b5bec7]"
            >
              {busy ? "Sending…" : sent ? "Send another link" : "Send sign-in link"}
            </button>
          </form>
          {sent && <p role="status" className="panel-enter mt-5 rounded-xl border border-[#c9e5d3] bg-[#edf8f1] px-4 py-3 text-sm text-[#245c3c]">Check your inbox for the link. Open it on this device to sign in.</p>}
          {error && <p role="alert" className="panel-enter mt-5 rounded-xl border border-[#f5ccc4] bg-[#fff2ef] px-4 py-3 text-sm text-[#b93218]">{error}</p>}
        </div>
      </div>
      </BorderBeam>
    </main>
  );
}
