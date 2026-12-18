import { createClient, SupabaseClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

const APPROVED_EMAIL_KEY = "quotation-maker-approved-email";

export const isSupabaseConfigured = Boolean(url && key);

let activeClient: SupabaseClient | null = null;
let activeEmailKey: string | null = null;

export function getStoredApprovedEmail() {
  if (typeof window === "undefined") return "";
  try {
    return (localStorage.getItem(APPROVED_EMAIL_KEY) || "").trim().toLowerCase();
  } catch {
    return "";
  }
}

export function setStoredApprovedEmail(email: string) {
  const clean = email.trim().toLowerCase();
  if (typeof window !== "undefined") {
    try {
      localStorage.setItem(APPROVED_EMAIL_KEY, clean);
    } catch {
      /* Ignore storage errors */
    }
  }
  activeClient = null;
  activeEmailKey = null;
}

export function clearStoredApprovedEmail() {
  if (typeof window !== "undefined") {
    try {
      localStorage.removeItem(APPROVED_EMAIL_KEY);
    } catch {
      /* Ignore storage errors */
    }
  }
  activeClient = null;
  activeEmailKey = null;
}

export function getSupabaseClient(emailOverride?: string): SupabaseClient | null {
  if (!url || !key) return null;
  const email = (emailOverride ?? getStoredApprovedEmail()).trim().toLowerCase();
  if (activeClient && activeEmailKey === email) return activeClient;

  activeClient = createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
    global: email ? { headers: { "x-approved-email": email } } : undefined,
  });
  activeEmailKey = email;
  return activeClient;
}
