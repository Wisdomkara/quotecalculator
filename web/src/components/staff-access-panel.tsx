"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { BorderBeam } from "@/components/ui/border-beam";
import {
  ApprovedUserRecord,
  createStaffUser,
  listApprovedUsers,
  resetStaffPassword,
  setStaffActive,
} from "@/lib/shared-data";

const field =
  "mt-2 h-12 w-full rounded-xl border border-[#dcd9d0] bg-[#fcfbf9] px-3.5 text-base text-[#16263a] outline-none transition focus:border-[#0f3b6e] focus:bg-white focus:ring-3 focus:ring-[#0f3b6e]/12";
const label = "block text-xs font-bold uppercase tracking-[.08em] text-[#5c6a78]";
const card = "arch-card rounded-2xl p-4 sm:p-6";

function generateStrongPassword() {
  const words = ["Crystal", "Water", "Quote", "Lokoja", "Staff", "Access"];
  const word = words[Math.floor(Math.random() * words.length)];
  const num = Math.floor(1000 + Math.random() * 9000);
  return `${word}${num}`;
}

function formatRole(role: ApprovedUserRecord["role"]) {
  if (role === "software-developer") return "Developer";
  if (role === "owner") return "Owner";
  return "Staff";
}

function formatRpcError(err: unknown) {
  const message = err instanceof Error ? err.message : "Something went wrong.";
  if (message.toLowerCase().includes("could not find the function") || message.toLowerCase().includes("permission denied")) {
    return "Run the new SQL migration (supabase/migrations/20261219020000_quote_cover_vat_ref_and_staff_management.sql) in Supabase SQL Editor first.";
  }
  return message;
}

export default function StaffAccessPanel({
  currentEmail,
  onFeedback,
}: {
  currentEmail: string;
  onFeedback: (message: string) => void;
}) {
  const [users, setUsers] = useState<ApprovedUserRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const [newEmail, setNewEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [showNewPassword, setShowNewPassword] = useState(true);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState("");
  const [lastCreated, setLastCreated] = useState<{ email: string; password: string } | null>(null);

  const [resetEmail, setResetEmail] = useState("");
  const [resetPasswordDraft, setResetPasswordDraft] = useState("");
  const [showResetPassword, setShowResetPassword] = useState(true);
  const [busyEmail, setBusyEmail] = useState("");
  const [actionError, setActionError] = useState("");

  const hasMinLen = newPassword.length >= 8;
  const hasUpper = /[A-Z]/.test(newPassword);
  const hasNum = /[0-9]/.test(newPassword);
  const createPasswordValid = hasMinLen && hasUpper && hasNum;

  const resetValid =
    resetPasswordDraft.length >= 8 &&
    /[A-Z]/.test(resetPasswordDraft) &&
    /[0-9]/.test(resetPasswordDraft);

  const refreshUsers = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const list = await listApprovedUsers();
      setUsers(list);
    } catch (err) {
      setLoadError(formatRpcError(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    listApprovedUsers()
      .then((list) => {
        if (active) {
          setUsers(list);
          setLoadError("");
        }
      })
      .catch((err) => {
        if (active) setLoadError(formatRpcError(err));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleCreateStaff(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleanEmail = newEmail.trim().toLowerCase();
    if (!cleanEmail || !createPasswordValid || creating) return;
    setCreating(true);
    setCreateError("");
    try {
      await createStaffUser(cleanEmail, newPassword);
      setLastCreated({ email: cleanEmail, password: newPassword });
      setNewEmail("");
      setNewPassword("");
      onFeedback(`Staff access created for ${cleanEmail}`);
      await refreshUsers();
    } catch (err) {
      setCreateError(formatRpcError(err));
    } finally {
      setCreating(false);
    }
  }

  async function handleResetPassword(email: string) {
    if (!resetValid || busyEmail) return;
    setBusyEmail(email);
    setActionError("");
    try {
      await resetStaffPassword(email, resetPasswordDraft);
      setLastCreated({ email, password: resetPasswordDraft });
      setResetEmail("");
      setResetPasswordDraft("");
      onFeedback(`Password updated for ${email}`);
      await refreshUsers();
    } catch (err) {
      setActionError(formatRpcError(err));
    } finally {
      setBusyEmail("");
    }
  }

  async function handleToggleActive(user: ApprovedUserRecord) {
    if (busyEmail) return;
    const nextActive = !user.active;
    if (!nextActive && !window.confirm(`Deactivate ${user.email}? They will be signed out immediately.`)) {
      return;
    }
    setBusyEmail(user.email);
    setActionError("");
    try {
      await setStaffActive(user.email, nextActive);
      onFeedback(nextActive ? `${user.email} reactivated` : `${user.email} deactivated`);
      await refreshUsers();
    } catch (err) {
      setActionError(formatRpcError(err));
    } finally {
      setBusyEmail("");
    }
  }

  async function copyCredentials(email: string, password: string) {
    const text = `Crystal Water Quotation Maker Login\nEmail: ${email}\nPassword: ${password}`;
    try {
      await navigator.clipboard.writeText(text);
      onFeedback("Login details copied to clipboard");
    } catch {
      onFeedback("Could not copy automatically — please copy manually.");
    }
  }

  return (
    <section className="mx-auto max-w-4xl space-y-6">
      <BorderBeam size="md" colorVariant="colorful" borderRadius={16} className="block w-full">
        <div className={card}>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-[#0f3b6e]">Create staff login</h2>
              <p className="mt-1 text-xs text-[#6d7b89]">
                Assign an email and password so a staff member can sign in right away. Only Owners and Developers can access this page.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setNewPassword(generateStrongPassword());
                setShowNewPassword(true);
              }}
              className="tap min-h-10 rounded-xl border border-[#0f3b6e] bg-white px-3.5 text-xs font-bold text-[#0f3b6e] hover:bg-[#f1f5fa]"
            >
              Generate password
            </button>
          </div>

          <form onSubmit={handleCreateStaff} className="mt-5 grid gap-4 sm:grid-cols-2">
            <label className={label}>
              Staff email
              <input
                type="email"
                required
                value={newEmail}
                onChange={(e) => {
                  setNewEmail(e.target.value);
                  setCreateError("");
                }}
                placeholder="staff@crystalwater.com"
                className={field}
              />
            </label>

            <label className={label}>
              Assigned password
              <div className="relative mt-2">
                <input
                  type={showNewPassword ? "text" : "password"}
                  required
                  value={newPassword}
                  onChange={(e) => {
                    setNewPassword(e.target.value);
                    setCreateError("");
                  }}
                  placeholder="Min 8 chars, 1 capital, 1 number"
                  className="h-12 w-full rounded-xl border border-[#dcd9d0] bg-[#fcfbf9] pl-3.5 pr-16 text-base text-[#16263a] outline-none transition focus:border-[#0f3b6e] focus:bg-white focus:ring-3 focus:ring-[#0f3b6e]/12"
                />
                <button
                  type="button"
                  onClick={() => setShowNewPassword((prev) => !prev)}
                  className="tap absolute right-2 top-1/2 -translate-y-1/2 rounded-lg px-2.5 py-1.5 text-xs font-bold text-[#5c6a78] hover:text-[#0f3b6e]"
                >
                  {showNewPassword ? "Hide" : "Show"}
                </button>
              </div>
            </label>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 rounded-xl border border-[#eceae4] bg-[#faf9f6] px-3.5 py-2.5 text-xs font-semibold sm:col-span-2">
              <span className={hasMinLen ? "text-[#245c3c]" : "text-[#6d7b89]"}>{hasMinLen ? "✓" : "○"} 8+ characters</span>
              <span className={hasUpper ? "text-[#245c3c]" : "text-[#6d7b89]"}>{hasUpper ? "✓" : "○"} 1 uppercase letter</span>
              <span className={hasNum ? "text-[#245c3c]" : "text-[#6d7b89]"}>{hasNum ? "✓" : "○"} 1 number</span>
            </div>

            {createError && (
              <p role="alert" className="rounded-xl border border-[#f5ccc4] bg-[#fff2ef] px-4 py-3 text-sm text-[#b93218] sm:col-span-2">
                {createError}
              </p>
            )}

            <div className="sm:col-span-2">
              <button
                type="submit"
                disabled={creating || !newEmail.trim() || !createPasswordValid}
                className="tap min-h-12 w-full rounded-xl bg-[#0f3b6e] px-5 text-sm font-bold text-white shadow-xs hover:bg-[#0c2f59] disabled:bg-[#b5bec7] sm:w-auto"
              >
                {creating ? "Creating staff access…" : "+ Create staff access"}
              </button>
            </div>
          </form>

          {lastCreated && (
            <div className="panel-enter mt-5 rounded-xl border border-[#c9e5d3] bg-[#edf8f1] p-4 text-sm text-[#1e4d32]">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-bold">Credentials ready to share</p>
                  <p className="mt-1 text-xs">
                    Email: <strong>{lastCreated.email}</strong> · Password: <strong>{lastCreated.password}</strong>
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => void copyCredentials(lastCreated.email, lastCreated.password)}
                    className="tap min-h-10 rounded-xl bg-[#245c3c] px-3.5 text-xs font-bold text-white hover:bg-[#1b472e]"
                  >
                    Copy login details
                  </button>
                  <button
                    type="button"
                    onClick={() => setLastCreated(null)}
                    className="tap min-h-10 rounded-xl border border-[#9ecfb2] px-3 text-xs font-bold text-[#245c3c]"
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </BorderBeam>

      <BorderBeam size="md" colorVariant="colorful" borderRadius={16} className="block w-full">
        <div className={card}>
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-[#0f3b6e]">Approved accounts</h2>
              <p className="mt-0.5 text-xs text-[#6d7b89]">
                View all accounts, reset staff passwords, or deactivate staff access at any time.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void refreshUsers()}
              disabled={loading}
              className="tap min-h-10 rounded-xl border border-[#dcd9d0] bg-[#fcfbf9] px-3.5 text-xs font-bold text-[#425466] hover:border-[#0f3b6e] hover:text-[#0f3b6e]"
            >
              {loading ? "Refreshing…" : "Refresh"}
            </button>
          </div>

          {loadError && (
            <p role="alert" className="mt-4 rounded-xl border border-[#f5ccc4] bg-[#fff2ef] px-4 py-3 text-sm text-[#b93218]">
              {loadError}
            </p>
          )}
          {actionError && (
            <p role="alert" className="mt-4 rounded-xl border border-[#f5ccc4] bg-[#fff2ef] px-4 py-3 text-sm text-[#b93218]">
              {actionError}
            </p>
          )}

          {!loading && !loadError && (
            <div className="mt-4 divide-y divide-[#eceae4]">
              {users.map((user) => {
                const isStaff = user.role === "staff";
                const isSelf = user.email.toLowerCase() === currentEmail.toLowerCase();
                const isEditingReset = resetEmail === user.email;
                const isBusy = busyEmail === user.email;

                return (
                  <div key={user.email} className="py-4 first:pt-2 last:pb-0">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <strong className="truncate text-sm text-[#16263a]">{user.email}</strong>
                          {isSelf && (
                            <span className="rounded-full bg-[#edf4fb] px-2 py-0.5 text-[10px] font-bold uppercase tracking-[.08em] text-[#0f3b6e]">
                              You
                            </span>
                          )}
                        </div>
                        <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
                          <span
                            className={`rounded-full px-2.5 py-0.5 ${
                              user.role === "owner"
                                ? "bg-[#0f3b6e] text-white"
                                : user.role === "software-developer"
                                  ? "bg-[#fff1ed] text-[#e04826]"
                                  : "bg-[#f4f2ec] text-[#425466]"
                            }`}
                          >
                            {formatRole(user.role)}
                          </span>
                          <span
                            className={`rounded-full px-2.5 py-0.5 ${
                              user.active ? "bg-[#edf8f1] text-[#245c3c]" : "bg-[#fff2ef] text-[#b93218]"
                            }`}
                          >
                            {user.active ? "Active" : "Deactivated"}
                          </span>
                          <span className="rounded-full bg-[#faf9f6] px-2.5 py-0.5 text-[#6d7b89]">
                            {user.hasPassword ? "Password set" : "Pending first sign-in"}
                          </span>
                        </div>
                      </div>

                      {isStaff ? (
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => {
                              if (isEditingReset) {
                                setResetEmail("");
                                setResetPasswordDraft("");
                              } else {
                                setResetEmail(user.email);
                                setResetPasswordDraft("");
                                setActionError("");
                              }
                            }}
                            className="tap min-h-10 rounded-xl border border-[#0f3b6e] bg-white px-3.5 text-xs font-bold text-[#0f3b6e] hover:bg-[#f1f5fa]"
                          >
                            {isEditingReset ? "Cancel" : "Reset password"}
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleToggleActive(user)}
                            className={`tap min-h-10 rounded-xl px-3.5 text-xs font-bold ${
                              user.active
                                ? "border border-[#f5ccc4] bg-[#fff2ef] text-[#b93218] hover:bg-[#ffe5df]"
                                : "bg-[#245c3c] text-white hover:bg-[#1b472e]"
                            }`}
                          >
                            {isBusy ? "Saving…" : user.active ? "Deactivate" : "Activate"}
                          </button>
                        </div>
                      ) : (
                        <span className="rounded-full border border-[#e3e1da] bg-[#faf9f6] px-3 py-1 text-[11px] font-semibold text-[#6d7b89]">
                          Protected role
                        </span>
                      )}
                    </div>

                    {isEditingReset && (
                      <div className="panel-enter mt-3 rounded-xl border border-[#e3e1da] bg-[#faf9f6] p-3.5">
                        <div className="flex flex-wrap items-end gap-2.5">
                          <label className={`${label} flex-1 min-w-52`}>
                            New password for {user.email}
                            <div className="relative mt-2">
                              <input
                                type={showResetPassword ? "text" : "password"}
                                value={resetPasswordDraft}
                                onChange={(e) => setResetPasswordDraft(e.target.value)}
                                placeholder="Min 8 chars, 1 capital, 1 number"
                                className="h-11 w-full rounded-xl border border-[#dcd9d0] bg-white pl-3.5 pr-16 text-sm text-[#16263a] outline-none focus:border-[#0f3b6e]"
                              />
                              <button
                                type="button"
                                onClick={() => setShowResetPassword((prev) => !prev)}
                                className="tap absolute right-2 top-1/2 -translate-y-1/2 rounded-lg px-2 py-1 text-xs font-bold text-[#5c6a78]"
                              >
                                {showResetPassword ? "Hide" : "Show"}
                              </button>
                            </div>
                          </label>
                          <button
                            type="button"
                            onClick={() => {
                              setResetPasswordDraft(generateStrongPassword());
                              setShowResetPassword(true);
                            }}
                            className="tap min-h-11 rounded-xl border border-[#dcd9d0] bg-white px-3 text-xs font-bold text-[#425466]"
                          >
                            Generate
                          </button>
                          <button
                            type="button"
                            disabled={!resetValid || isBusy}
                            onClick={() => void handleResetPassword(user.email)}
                            className="tap min-h-11 rounded-xl bg-[#0f3b6e] px-4 text-xs font-bold text-white hover:bg-[#0c2f59] disabled:bg-[#b5bec7]"
                          >
                            {isBusy ? "Saving…" : "Save password"}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
              {users.length === 0 && (
                <p className="py-6 text-center text-sm text-[#7b8894]">No approved accounts found.</p>
              )}
            </div>
          )}
        </div>
      </BorderBeam>
    </section>
  );
}
