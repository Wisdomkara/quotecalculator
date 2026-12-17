"use client";

import { FormEvent, useState } from "react";
import { supabase } from "@/lib/supabase";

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

  return <main className="flex min-h-screen items-center justify-center px-4 py-8 text-[#193347]">
    <div className="glass-panel w-full max-w-md rounded-3xl p-7 sm:p-9">
      <div className="mb-8 grid size-12 place-items-center rounded-2xl bg-[#143e57] text-xl font-bold text-white">Q</div>
      <p className="text-xs font-bold uppercase tracking-[.16em] text-[#27759a]">Quotation Maker</p>
      <h1 className="mt-2 text-3xl font-bold tracking-tight">Sign in</h1>
      <p className="mt-3 text-sm leading-relaxed text-[#607d8e]">Enter an approved owner or staff email. We will send a secure sign-in link.</p>
      <form onSubmit={requestLink} className="mt-7">
        <label className="block text-sm font-semibold text-[#385266]">Email address
          <input type="email" required autoComplete="email" value={email} onChange={(event) => { setEmail(event.target.value); setSent(false); }}
            className="mt-2 h-13 w-full rounded-xl border border-[#c5dce7] bg-white px-4 text-base outline-none focus:border-[#2378a2]" placeholder="you@example.com" />
        </label>
        <button type="submit" disabled={busy || !email.trim()} className="mt-5 min-h-13 w-full rounded-xl bg-[#176b97] px-5 text-sm font-bold text-white disabled:bg-[#a9bdc9]">
          {busy ? "Sending…" : sent ? "Send another link" : "Send sign-in link"}
        </button>
      </form>
      {sent && <p role="status" className="mt-5 rounded-xl bg-[#e9f5ed] px-4 py-3 text-sm text-[#286143]">Check your inbox for the link. Open it on this device to sign in.</p>}
      {error && <p role="alert" className="mt-5 rounded-xl bg-[#fdf0ee] px-4 py-3 text-sm text-[#a04444]">{error}</p>}
    </div>
  </main>;
}
