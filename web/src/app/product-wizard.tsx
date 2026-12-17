"use client";

import { useState } from "react";
import { identity, priceVariants, Product } from "@/lib/product";

type Key = "group" | "section" | "type" | "size" | "name" | "existing" | "summary" | `price:${string}`;
export type WizardAnswers = { group: string; section: string; type: string; size: string; name: string; prices: Record<string, string> };
type Answers = WizardAnswers;
const empty: Answers = { group: "", section: "", type: "", size: "", name: "", prices: {} };
const unique = (values: string[]) => [...new Set(values.filter(Boolean))].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
const toKobo = (value: string) => {
  if (!value.trim()) return null;
  if (!/^\d+(?:\.\d{1,2})?$/.test(value.trim())) return null;
  const amount = Math.round(Number(value) * 100);
  return Number.isSafeInteger(amount) ? amount : null;
};
const money = (kobo: number) => new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN" }).format(kobo / 100);

export default function ProductWizard({ catalog, onSave, onCancel }: {
  catalog: Product[];
  onSave: (answers: Answers, prices: Record<string, number>) => void;
  onCancel: () => void;
}) {
  const [answers, setAnswers] = useState<Answers>(empty);
  const [index, setIndex] = useState(0);
  const [custom, setCustom] = useState("");
  const [error, setError] = useState("");
  const keys: Key[] = ["section"];
  if (answers.section === "General") keys.push("name", "size");
  else if (answers.section) {
    keys.push("group");
    if (answers.group) {
      if (answers.group === "PPR") keys.push("type");
      if (answers.group === "PVC" || answers.type) {
        keys.push("size");
        if (answers.section === "Fittings") keys.push("name");
      }
    }
  }
  const identityComplete = answers.group === "General" ? Boolean(answers.name && answers.size)
    : Boolean(answers.section && answers.size && (answers.group === "PVC" || answers.type) && (answers.section === "Pipes" || answers.name));
  const normalized = {
    category: answers.group, section: answers.group === "General" ? "" : answers.section,
    type: answers.group === "General" ? answers.name : answers.group === "PVC" ? "PVC" : answers.type,
    size: answers.size,
    name: answers.group === "General" ? answers.name : answers.section === "Pipes" ? (answers.group === "PVC" ? "PVC Pipe" : "Pipe") : answers.name,
  };
  const existing = identityComplete ? catalog.filter((product) => identity(product) === identity(normalized)) : [];
  const variants = identityComplete ? priceVariants(answers.group, answers.section) : [];
  if (identityComplete) {
    if (existing.length) keys.push("existing");
    keys.push(...variants.map((variant): Key => `price:${variant}`), "summary");
  }
  const stepIndex = Math.min(index, keys.length - 1);
  const current = keys[stepIndex];
  const progress = Math.round(((stepIndex + 1) / Math.max(keys.length, 1)) * 100);
  const options = current === "type" ? unique(["PPR", "Threaded", "Gumming", "Clipping", ...catalog.filter((p) => p.category === answers.group && p.section === answers.section).map((p) => p.type)])
    : current === "size" ? unique(catalog.filter((p) => p.category === answers.group && (answers.group === "General" || p.section === answers.section) && (answers.group !== "General" || p.name === answers.name)).map((p) => p.size))
      : current === "name" ? unique(catalog.filter((p) => p.category === answers.group && (answers.group === "General" || p.section === answers.section) && (answers.group === "General" || !answers.size || p.size === answers.size) && (!answers.type || answers.group !== "PPR" || p.type === answers.type)).map((p) => p.name))
        : [];
  const parsedPrices = Object.fromEntries(variants.map((variant) => [variant, toKobo(answers.prices[variant] || "")]));
  const hasPrice = Object.values(parsedPrices).some((value) => value !== null && value > 0);
  const invalidPrice = Object.values(parsedPrices).some((value) => value === 0);

  function choose(key: "group" | "section" | "type" | "size" | "name", value: string) {
    const clean = value.trim();
    if (!clean) return;
    const next: Answers = { ...answers, prices: {} };
    if (key === "group") Object.assign(next, { group: clean, type: "", size: "", name: "" });
    if (key === "section") Object.assign(next, { section: clean, group: clean === "General" ? "General" : "", type: "", size: "", name: "" });
    if (key === "type") Object.assign(next, { type: clean, size: "", name: "" });
    if (key === "size") Object.assign(next, { size: clean, name: next.group === "General" ? next.name : "" });
    if (key === "name") {
      next.name = clean;
      if (next.group === "General") next.size = "";
    }
    const complete = next.group === "General" ? Boolean(next.name && next.size)
      : Boolean(next.section && next.size && (next.group === "PVC" || next.type) && (next.section === "Pipes" || next.name));
    if (complete) {
      const normalizedNext = {
        category: next.group, section: next.group === "General" ? "" : next.section,
        type: next.group === "General" ? next.name : next.group === "PVC" ? "PVC" : next.type,
        size: next.size,
        name: next.group === "General" ? next.name : next.section === "Pipes" ? (next.group === "PVC" ? "PVC Pipe" : "Pipe") : next.name,
      };
      for (const product of catalog.filter((entry) => identity(entry) === identity(normalizedNext))) {
        if (product.priceKobo > 0) next.prices[product.company] = String(product.priceKobo / 100);
      }
    }
    setAnswers(next); setCustom(""); setError(""); setIndex(index + 1);
  }
  function back() { setIndex(Math.max(0, index - 1)); setError(""); setCustom(""); }
  function nextPrice(variant: string) {
    const raw = answers.prices[variant] || "";
    if (raw && (toKobo(raw) === null || toKobo(raw) === 0)) { setError("Enter a positive amount or leave this price blank."); return; }
    setError(""); setIndex(index + 1);
  }
  function changePrice(variant: string, value: string) {
    const position = variants.indexOf(variant);
    setAnswers((previous) => ({
      ...previous,
      prices: {
        ...Object.fromEntries(variants.slice(0, position).map((name) => [name, previous.prices[name] || ""])),
        [variant]: value,
      },
    }));
    setError("");
  }
  const question = current === "group" ? "PPR or PVC?"
    : current === "section" ? "Which category?"
      : current === "type" ? "Which PPR type?"
        : current === "size" ? "What size?"
          : current === "name" ? "What product name?"
            : current.startsWith("price:") ? `Price for ${current.slice(6)}?`
              : current === "existing" ? "This product already exists" : "Review new product";

  return (
    <div className="arch-card panel-enter overflow-hidden rounded-2xl">
      <div className="h-1.5 w-full bg-[#eeece6]">
        <div className="h-full bg-[#e04826] transition-all duration-300 ease-out" style={{ width: `${progress}%` }} />
      </div>
      <div className="p-5 sm:p-7">
        <div className="mb-6 flex items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[.16em] text-[#e04826]">
              Add New Product · Step {stepIndex + 1} of {keys.length}
            </p>
            <h3 className="mt-1.5 text-xl font-bold text-[#0f3b6e]">{question}</h3>
          </div>
          <button type="button" onClick={onCancel} className="tap min-h-10 rounded-xl border border-[#e3e1da] px-3 text-xs font-semibold text-[#5c6a78] hover:bg-[#f4f2ec]">
            Close
          </button>
        </div>

        <div key={current} className="panel-enter">
          {current === "group" && (
            <div className="grid gap-3 sm:grid-cols-3">
              {["PPR", "PVC"].map((group) => (
                <button key={group} type="button" onClick={() => choose("group", group)} className="tap min-h-16 rounded-xl border border-[#dcd9d0] bg-[#fcfbf9] px-5 text-left font-bold text-[#0f3b6e] hover:border-[#0f3b6e] hover:bg-[#f1f5fa]">
                  {group}
                </button>
              ))}
            </div>
          )}

          {current === "section" && (
            <div className="grid gap-3 sm:grid-cols-2">
              {["Pipes", "Fittings", "General"].map((section) => (
                <button key={section} type="button" onClick={() => choose("section", section)} className="tap min-h-16 rounded-xl border border-[#dcd9d0] bg-[#fcfbf9] px-5 text-left font-bold text-[#0f3b6e] hover:border-[#0f3b6e] hover:bg-[#f1f5fa]">
                  {section}
                </button>
              ))}
            </div>
          )}

          {(current === "type" || current === "size" || current === "name") && (
            <div>
              <div className="mb-4 flex max-h-52 flex-wrap gap-2 overflow-y-auto">
                {options.map((option) => (
                  <button key={option} type="button" onClick={() => choose(current, option)} className="tap min-h-11 rounded-full border border-[#dcd9d0] bg-[#fcfbf9] px-4 text-sm font-semibold text-[#16263a] hover:border-[#0f3b6e] hover:bg-[#0f3b6e] hover:text-white">
                    {option}
                  </button>
                ))}
              </div>
              <label className="block text-sm font-semibold text-[#2d3e50]">
                Or type a new {current}
                <input
                  autoFocus
                  value={custom}
                  onChange={(event) => setCustom(event.target.value)}
                  onKeyDown={(event) => { if (event.key === "Enter") choose(current, custom); }}
                  className="mt-2 h-13 w-full rounded-xl border border-[#dcd9d0] bg-[#fcfbf9] px-4 text-base outline-none transition focus:border-[#0f3b6e] focus:bg-white focus:ring-3 focus:ring-[#0f3b6e]/12"
                />
              </label>
              <button type="button" disabled={!custom.trim()} onClick={() => choose(current, custom)} className="tap mt-3 min-h-12 rounded-xl bg-[#0f3b6e] px-5 text-sm font-bold text-white hover:bg-[#0c2f59] disabled:bg-[#b5bec7]">
                Use this {current}
              </button>
            </div>
          )}

          {current === "existing" && (
            <div>
              <p className="text-sm text-[#5c6a78]">Choose Update to change its prices. The existing product will be replaced, not duplicated.</p>
              <div className="mt-4 grid gap-2">
                {variants.map((variant) => (
                  <div key={variant} className="flex justify-between rounded-xl border border-[#eae8e1] bg-[#faf9f6] px-4 py-3 text-sm">
                    <span>{variant}</span>
                    <strong className="tabular-nums text-[#0f3b6e]">
                      {existing.find((p) => p.company === variant && p.priceKobo > 0) ? money(existing.find((p) => p.company === variant)!.priceKobo) : "Not sold"}
                    </strong>
                  </div>
                ))}
              </div>
              <div className="mt-5 flex gap-3">
                <button type="button" onClick={() => setIndex(index + 1)} className="tap min-h-12 rounded-xl bg-[#0f3b6e] px-5 text-sm font-bold text-white hover:bg-[#0c2f59]">Update prices</button>
                <button type="button" onClick={onCancel} className="tap min-h-12 rounded-xl border border-[#dcd9d0] px-4 text-sm font-semibold text-[#5c6a78] hover:bg-[#f4f2ec]">Cancel</button>
              </div>
            </div>
          )}

          {current.startsWith("price:") && (
            <div>
              <p className="mb-4 text-sm text-[#5c6a78]">Leave blank if you do not sell this variant.</p>
              <label className="block text-sm font-semibold text-[#2d3e50]">
                Amount (₦)
                <input
                  autoFocus
                  inputMode="decimal"
                  value={answers.prices[current.slice(6)] || ""}
                  onChange={(event) => changePrice(current.slice(6), event.target.value)}
                  className="mt-2 h-13 w-full rounded-xl border border-[#dcd9d0] bg-[#fcfbf9] px-4 text-base outline-none transition focus:border-[#0f3b6e] focus:bg-white focus:ring-3 focus:ring-[#0f3b6e]/12"
                  placeholder="Leave blank if not sold"
                />
              </label>
              <button type="button" onClick={() => nextPrice(current.slice(6))} className="tap mt-4 min-h-12 rounded-xl bg-[#0f3b6e] px-5 text-sm font-bold text-white hover:bg-[#0c2f59]">
                Next
              </button>
            </div>
          )}

          {current === "summary" && (
            <div>
              <dl className="grid gap-2 text-sm">
                {[["Group", answers.group], ...(answers.group === "General" ? [] : [["Section", answers.section]]), ...(answers.group === "PPR" ? [["Type", answers.type]] : []), ["Size", answers.size], ["Product", normalized.name]].map(([term, value]) => (
                  <div key={term} className="flex justify-between gap-4 border-b border-[#eceae4] py-2">
                    <dt className="text-[#5c6a78]">{term}</dt>
                    <dd className="text-right font-semibold text-[#16263a]">{value}</dd>
                  </div>
                ))}
                {variants.map((variant) => (
                  <div key={variant} className="flex justify-between gap-4 border-b border-[#eceae4] py-2">
                    <dt className="text-[#5c6a78]">{variant}</dt>
                    <dd className="font-semibold tabular-nums text-[#0f3b6e]">{parsedPrices[variant] ? money(parsedPrices[variant]!) : "Not sold"}</dd>
                  </div>
                ))}
              </dl>
              {!hasPrice && <p className="mt-4 text-sm font-semibold text-[#b93218]">Enter at least one price before saving.</p>}
              {invalidPrice && <p className="mt-2 text-sm font-semibold text-[#b93218]">Prices must be greater than zero.</p>}
              <div className="mt-5 flex gap-3">
                <button type="button" disabled={!hasPrice || invalidPrice} onClick={() => onSave(answers, Object.fromEntries(Object.entries(parsedPrices).filter(([, value]) => value !== null && value > 0)) as Record<string, number>)} className="tap min-h-12 rounded-xl bg-[#0f3b6e] px-6 text-sm font-bold text-white hover:bg-[#0c2f59] disabled:bg-[#b5bec7]">Save</button>
                <button type="button" onClick={() => setIndex(0)} className="tap min-h-12 rounded-xl border border-[#0f3b6e] px-5 text-sm font-bold text-[#0f3b6e] hover:bg-[#f1f5fa]">Edit</button>
              </div>
            </div>
          )}
        </div>

        {index > 0 && <button type="button" onClick={back} className="tap mt-6 min-h-11 rounded-lg px-2 text-sm font-semibold text-[#0f3b6e] hover:bg-[#f1f5fa]">← Back</button>}
        {error && <p role="alert" className="panel-enter mt-3 text-sm font-semibold text-[#b93218]">{error}</p>}
      </div>
    </div>
  );
}
