"use client";

import { useEffect, useMemo, useState } from "react";
import { BorderBeam } from "@/components/ui/border-beam";
import { buildShareLinks, createQuotePdfFile, quoteTotals } from "@/lib/quote-share";
import type { SavedQuote } from "@/lib/shared-data";

const money = (kobo: number) =>
  new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN" }).format(kobo / 100);

type PdfReadyState =
  | { status: "loading" }
  | { status: "ready"; file: File; blob: Blob; filename: string }
  | { status: "error"; message: string };

export default function ShareQuoteModal({
  quote,
  isSaved,
  onSaveToHistory,
  onClose,
  onFeedback,
}: {
  quote: SavedQuote;
  isSaved: boolean;
  onSaveToHistory?: () => Promise<void>;
  onClose: () => void;
  onFeedback: (message: string) => void;
}) {
  const [pdfState, setPdfState] = useState<PdfReadyState>({ status: "loading" });
  const [copied, setCopied] = useState(false);
  const [savingCopy, setSavingCopy] = useState(false);
  const [savedNow, setSavedNow] = useState(isSaved);
  const [sharingNative, setSharingNative] = useState(false);

  const links = useMemo(() => buildShareLinks(quote), [quote]);
  const totals = useMemo(() => quoteTotals(quote), [quote]);

  const canNativeShare = typeof navigator !== "undefined" && typeof navigator.share === "function";
  const canSharePdfFile = useMemo(() => {
    if (!canNativeShare || pdfState.status !== "ready") return false;
    try {
      return typeof navigator.canShare === "function" && navigator.canShare({ files: [pdfState.file] });
    } catch {
      return false;
    }
  }, [canNativeShare, pdfState]);

  useEffect(() => {
    let active = true;
    createQuotePdfFile(quote)
      .then((result) => {
        if (active) setPdfState({ status: "ready", file: result.file, blob: result.blob, filename: result.filename });
      })
      .catch((error) => {
        if (active) setPdfState({ status: "error", message: error instanceof Error ? error.message : "Could not prepare PDF." });
      });
    return () => { active = false; };
  }, [quote]);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [onClose]);

  async function handleNativeShare() {
    if (!canNativeShare || sharingNative) return;
    setSharingNative(true);
    try {
      if (pdfState.status === "ready" && canSharePdfFile) {
        await navigator.share({
          title: links.subject,
          text: links.body,
          files: [pdfState.file],
        });
        onFeedback("Quotation PDF shared");
      } else {
        await navigator.share({
          title: links.subject,
          text: links.body,
        });
        onFeedback("Quotation summary shared");
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      onFeedback("Could not open device share menu. Try one of the options below.");
    } finally {
      setSharingNative(false);
    }
  }

  async function handleCopySummary() {
    try {
      await navigator.clipboard.writeText(links.body);
      setCopied(true);
      onFeedback("Quotation summary copied to clipboard");
      window.setTimeout(() => setCopied(false), 2400);
    } catch {
      onFeedback("Clipboard access was blocked. Use another share option.");
    }
  }

  function handleDownloadPdf() {
    if (pdfState.status !== "ready") return;
    const url = URL.createObjectURL(pdfState.blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = pdfState.filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 60000);
    onFeedback("PDF downloaded");
  }

  function handleOpenPrintPdf() {
    if (pdfState.status !== "ready") return;
    const url = URL.createObjectURL(pdfState.blob);
    window.open(url, "_blank", "noopener,noreferrer");
    window.setTimeout(() => URL.revokeObjectURL(url), 120000);
  }

  async function handleSaveCopy() {
    if (!onSaveToHistory || savedNow || savingCopy) return;
    setSavingCopy(true);
    try {
      await onSaveToHistory();
      setSavedNow(true);
    } finally {
      setSavingCopy(false);
    }
  }

  const tile =
    "tap flex min-h-14 items-center gap-3 rounded-xl border border-[#dcd9d0] bg-[#fcfbf9] px-3.5 py-2.5 text-left text-sm font-semibold text-[#16263a] hover:border-[#0f3b6e] hover:bg-[#f1f5fa]";

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#0f2238]/45 p-0 backdrop-blur-[4px] sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="share-quote-title"
        onClick={(event) => event.stopPropagation()}
        className="panel-enter w-full max-w-lg"
      >
        <BorderBeam size="md" colorVariant="colorful" borderRadius={20} className="block w-full">
          <div className="arch-card max-h-[88dvh] overflow-y-auto overscroll-contain rounded-t-3xl sm:rounded-2xl">
            <div className="brand-rule w-full" aria-hidden="true" />
            <div className="mx-auto mt-2.5 h-1.5 w-10 rounded-full bg-[#dcd9d0] sm:hidden" aria-hidden="true" />
            <div className="p-4 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:p-6">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[11px] font-bold uppercase tracking-[.16em] text-[#e04826]">
                    Share quotation{quote.referenceNumber ? ` · ${quote.referenceNumber}` : ""}
                  </p>
                  <h2 id="share-quote-title" className="mt-1 truncate text-xl font-bold text-[#0f3b6e]">
                    {quote.customer}
                  </h2>
                  <p className="mt-1 text-xs text-[#5c6a78]">
                    {quote.items.length} {quote.items.length === 1 ? "item" : "items"} ·{" "}
                    <strong className="tabular-nums text-[#0f3b6e]">{money(totals.grandTotal)}</strong>
                    {" · "}
                    {pdfState.status === "loading"
                      ? "Preparing PDF…"
                      : pdfState.status === "ready"
                        ? "PDF ready"
                        : "PDF unavailable"}
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Close share options"
                  onClick={onClose}
                  className="tap grid size-10 shrink-0 place-items-center rounded-xl border border-[#dcd9d0] bg-[#fcfbf9] text-lg text-[#425466] hover:bg-white"
                >
                  ×
                </button>
              </div>

              {canNativeShare && (
                <button
                  type="button"
                  disabled={pdfState.status === "loading" || sharingNative}
                  onClick={() => void handleNativeShare()}
                  className="tap mt-5 flex min-h-13 w-full items-center justify-between gap-3 rounded-xl bg-[#0f3b6e] px-4 text-left text-sm font-bold text-white shadow-sm hover:bg-[#0c2f59] disabled:bg-[#b5bec7]"
                >
                  <span className="flex items-center gap-3">
                    <svg viewBox="0 0 24 24" className="size-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="2">
                      <circle cx="18" cy="5" r="3" />
                      <circle cx="6" cy="12" r="3" />
                      <circle cx="18" cy="19" r="3" />
                      <line x1="8.59" y1="13.51" x2="15.42" y2="17.49" />
                      <line x1="15.41" y1="6.51" x2="8.59" y2="10.49" />
                    </svg>
                    <span>
                      <strong className="block text-sm">
                        {sharingNative ? "Opening share sheet…" : "Share via device apps"}
                      </strong>
                      <small className="block text-[11px] font-medium text-[#cfe0f3]">
                        {canSharePdfFile
                          ? "Attaches Crystal Water PDF directly (WhatsApp, Mail, AirDrop, etc.)"
                          : "Opens your phone, tablet, or system share menu"}
                      </small>
                    </span>
                  </span>
                  <span className="shrink-0 rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-bold">
                    {canSharePdfFile ? "PDF" : "Share"}
                  </span>
                </button>
              )}

              <p className="mb-2.5 mt-5 text-[11px] font-bold uppercase tracking-[.14em] text-[#6d7b89]">
                Direct share options (mobile, tablet &amp; desktop)
              </p>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <a
                  href={links.whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={tile}
                >
                  <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-[#25D366]/15 text-[#128C7E]">
                    <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" />
                    </svg>
                  </span>
                  <span className="min-w-0">
                    <strong className="block text-sm">WhatsApp</strong>
                    <small className="block truncate text-[11px] font-normal text-[#6d7b89]">
                      {links.phone ? `Send to ${links.phone}` : "Open chat with summary"}
                    </small>
                  </span>
                </a>

                <a href={links.mailtoUrl} className={tile}>
                  <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-[#0f3b6e]/12 text-[#0f3b6e]">
                    <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z" />
                      <polyline points="22,6 12,13 2,6" />
                    </svg>
                  </span>
                  <span className="min-w-0">
                    <strong className="block text-sm">Email app</strong>
                    <small className="block truncate text-[11px] font-normal text-[#6d7b89]">
                      {links.email || "Default mail client"}
                    </small>
                  </span>
                </a>

                <a
                  href={links.gmailUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={tile}
                >
                  <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-[#e04826]/12 text-[#e04826]">
                    <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2">
                      <rect x="2" y="4" width="20" height="16" rx="2" />
                      <path d="m22 7-10 6L2 7" />
                    </svg>
                  </span>
                  <span className="min-w-0">
                    <strong className="block text-sm">Gmail Web</strong>
                    <small className="block truncate text-[11px] font-normal text-[#6d7b89]">Compose in browser</small>
                  </span>
                </a>

                <a
                  href={links.telegramUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={tile}
                >
                  <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-[#0284c7]/14 text-[#0284c7]">
                    <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2">
                      <line x1="22" y1="2" x2="11" y2="13" />
                      <polygon points="22 2 15 22 11 13 2 9 22 2" />
                    </svg>
                  </span>
                  <span className="min-w-0">
                    <strong className="block text-sm">Telegram</strong>
                    <small className="block truncate text-[11px] font-normal text-[#6d7b89]">Share to chat or group</small>
                  </span>
                </a>

                <a href={links.smsUrl} className={tile}>
                  <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-[#10b981]/14 text-[#059669]">
                    <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
                    </svg>
                  </span>
                  <span className="min-w-0">
                    <strong className="block text-sm">SMS / Messages</strong>
                    <small className="block truncate text-[11px] font-normal text-[#6d7b89]">Text message</small>
                  </span>
                </a>

                <button type="button" onClick={() => void handleCopySummary()} className={tile}>
                  <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-[#64748b]/14 text-[#475569]">
                    <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2">
                      <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
                      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                    </svg>
                  </span>
                  <span className="min-w-0">
                    <strong className="block text-sm">{copied ? "Copied!" : "Copy summary"}</strong>
                    <small className="block truncate text-[11px] font-normal text-[#6d7b89]">Paste into any app</small>
                  </span>
                </button>
              </div>

              <div className="mt-4 grid grid-cols-1 gap-2.5 border-t border-[#eceae4] pt-4 sm:grid-cols-2">
                <button
                  type="button"
                  disabled={pdfState.status !== "ready"}
                  onClick={handleDownloadPdf}
                  className="tap flex min-h-11 items-center justify-center gap-2 rounded-xl border border-[#0f3b6e] bg-white px-4 text-xs font-bold text-[#0f3b6e] hover:bg-[#f1f5fa] disabled:border-[#dcd9d0] disabled:text-[#98a2ac]"
                >
                  <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                    <polyline points="7 10 12 15 17 10" />
                    <line x1="12" y1="15" x2="12" y2="3" />
                  </svg>
                  Download PDF file
                </button>
                <button
                  type="button"
                  disabled={pdfState.status !== "ready"}
                  onClick={handleOpenPrintPdf}
                  className="tap flex min-h-11 items-center justify-center gap-2 rounded-xl border border-[#dcd9d0] bg-[#fcfbf9] px-4 text-xs font-bold text-[#425466] hover:border-[#0f3b6e] hover:text-[#0f3b6e] disabled:text-[#98a2ac]"
                >
                  <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2">
                    <polyline points="6 9 6 2 18 2 18 9" />
                    <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
                    <rect x="6" y="14" width="12" height="8" />
                  </svg>
                  Open / Print PDF
                </button>
              </div>

              {onSaveToHistory && !savedNow && (
                <button
                  type="button"
                  disabled={savingCopy}
                  onClick={() => void handleSaveCopy()}
                  className="tap mt-3 min-h-10 w-full rounded-xl bg-[#edf4fb] px-4 text-xs font-bold text-[#0f3b6e] hover:bg-[#dfecf9] disabled:opacity-60"
                >
                  {savingCopy ? "Saving to History…" : "Also save a copy to History"}
                </button>
              )}

              {pdfState.status === "error" && (
                <p role="alert" className="mt-3 rounded-xl border border-[#f5ccc4] bg-[#fff2ef] px-3.5 py-2.5 text-xs font-semibold text-[#b93218]">
                  {pdfState.message} You can still share or copy the text summary above.
                </p>
              )}
            </div>
          </div>
        </BorderBeam>
      </div>
    </div>
  );
}
