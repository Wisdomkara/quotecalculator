import { createClient, SupabaseClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

const SESSION_TOKEN_KEY = "quotation-maker-session-token";
const APPROVED_EMAIL_KEY = "quotation-maker-approved-email";

export const isSupabaseConfigured = Boolean(url && key);

let activeClient: SupabaseClient | null = null;
let activeTokenKey: string | null = null;

export function getStoredSessionToken() {
  if (typeof window === "undefined") return "";
  try {
    return (localStorage.getItem(SESSION_TOKEN_KEY) || "").trim();
  } catch {
    return "";
  }
}

export function getStoredApprovedEmail() {
  if (typeof window === "undefined") return "";
  try {
    return (localStorage.getItem(APPROVED_EMAIL_KEY) || "").trim().toLowerCase();
  } catch {
    return "";
  }
}

export function setStoredSession(token: string, email: string) {
  const cleanToken = token.trim();
  const cleanEmail = email.trim().toLowerCase();
  if (typeof window !== "undefined") {
    try {
      localStorage.setItem(SESSION_TOKEN_KEY, cleanToken);
      localStorage.setItem(APPROVED_EMAIL_KEY, cleanEmail);
    } catch {
      /* Ignore storage errors */
    }
  }
  activeClient = null;
  activeTokenKey = null;
}

export function clearStoredSession() {
  if (typeof window !== "undefined") {
    try {
      localStorage.removeItem(SESSION_TOKEN_KEY);
      localStorage.removeItem(APPROVED_EMAIL_KEY);
    } catch {
      /* Ignore storage errors */
    }
  }
  activeClient = null;
  activeTokenKey = null;
}

export function getSupabaseClient(tokenOverride?: string): SupabaseClient | null {
  if (!url || !key) return null;
  const token = (tokenOverride ?? getStoredSessionToken()).trim();
  if (activeClient && activeTokenKey === token) return activeClient;

  activeClient = createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
    global: token ? { headers: { "x-session-token": token } } : undefined,
  });
  activeTokenKey = token;
  return activeClient;
}
