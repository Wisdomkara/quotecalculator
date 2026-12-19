"use client";

import { useState } from "react";
import { allCategories, canonicalSizeKey, compareSizes, formatCompany, formatSize, identity, normalizeCompanyName, priceVariants, productGroup, Product } from "@/lib/product";
import { BorderBeam } from "@/components/ui/border-beam";

type StepKey = "section" | "type" | "name" | "sizes" | "companies" | "summary";

type CompanyPriceRow = {
  id: string;
  company: string;
  price: string;
};

type SizeEntry = {
  id: string;
  size: string;
  companies: CompanyPriceRow[];
};

export type WizardSavePayload = {
  group: string;
  section: string;
  type: string;
  name: string;
  note?: string;
  entries: Array<{ size: string; prices: Record<string, number> }>;
};

type Answers = {
  group: string;
  section: string;
  type: string;
  name: string;
  sizes: SizeEntry[];
};

const makeRow = (company = "", price = ""): CompanyPriceRow => ({
  id: crypto.randomUUID(),
  company,
  price,
});

const makeSizeEntry = (size = "", companies?: CompanyPriceRow[]): SizeEntry => ({
  id: crypto.randomUUID(),
  size,
  companies: companies && companies.length > 0 ? companies : [makeRow()],
});

const createEmptyAnswers = (): Answers => ({
  group: "",
  section: "",
  type: "",
  name: "",
  sizes: [makeSizeEntry()],
});

const unique = (values: string[]) =>
  [...new Set(values.filter(Boolean))].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

const toKobo = (value: string) => {
  const clean = value.trim().replace(/[₦,\s]/g, "");
  if (!clean) return null;
  if (!/^\d+(?:\.\d{1,2})?$/.test(clean)) return null;
  const amount = Math.round(Number(clean) * 100);
  return Number.isSafeInteger(amount) ? amount : null;
};

const money = (kobo: number) =>
  new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN" }).format(kobo / 100);

const inputClass =
  "mt-1.5 h-12 w-full rounded-xl border border-[#dcd9d0] bg-[#fcfbf9] px-3.5 text-base text-[#16263a] outline-none transition focus:border-[#0f3b6e] focus:bg-white focus:ring-3 focus:ring-[#0f3b6e]/12";

export default function ProductWizard({
  catalog,
  onSave,
  onCancel,
}: {
  catalog: Product[];
  onSave: (payload: WizardSavePayload) => void;
  onCancel: () => void;
}) {
  const [answers, setAnswers] = useState<Answers>(createEmptyAnswers);
  const [index, setIndex] = useState(0);
  const [custom, setCustom] = useState("");
  const [addingCategory, setAddingCategory] = useState(false);
  const [newCategory, setNewCategory] = useState("");
  const [error, setError] = useState("");

  const isPipeOrFitting = answers.section === "Pipes" || answers.section === "Fittings";
  const isCustomCategory = Boolean(answers.section) && !isPipeOrFitting && answers.section !== "General";
  const categoryOptions = allCategories(catalog);

  const keys: StepKey[] = ["section"];
  if (answers.section === "Pipes") {
    keys.push("type", "sizes", "companies", "summary");
  } else if (answers.section === "Fittings") {
    keys.push("type", "name", "sizes", "companies", "summary");
  } else if (answers.section) {
    keys.push("name", "sizes", "companies", "summary");
  }

  const stepIndex = Math.min(index, keys.length - 1);
  const current = keys[stepIndex];

  const resolvedName =
    answers.group === "General"
      ? answers.name
      : answers.section === "Pipes"
        ? answers.group === "PVC"
          ? "PVC Pipe"
          : "Pipe"
        : answers.name;

  const resolvedType =
    isCustomCategory
      ? answers.section
      : answers.group === "General"
        ? answers.name
        : answers.group === "PVC"
          ? "PVC"
          : answers.type;

  const typeOptions = [
    ...new Set([
      "PPR",
      "PVC",
      "Threaded",
      "Gumming",
      "Clipping",
      ...catalog
        .filter((p) => p.section === answers.section)
        .map((p) => (p.category === "PVC" ? "PVC" : p.type)),
    ]),
  ];

  const nameOptions = unique(
    catalog
      .filter((p) =>
        isPipeOrFitting
          ? p.category === answers.group &&
            p.section === answers.section &&
            (!answers.type || answers.group !== "PPR" || p.type === answers.type)
          : productGroup(p).toLowerCase() === answers.section.toLowerCase(),
      )
      .map((p) => p.name),
  );

  const sizeOptions = (() => {
    const rawSizes = catalog
      .filter((p) =>
        isPipeOrFitting
          ? p.category === answers.group && p.section === answers.section && p.type === answers.type
          : productGroup(p).toLowerCase() === answers.section.toLowerCase() &&
            (!answers.name || p.name === answers.name),
      )
      .map((p) => formatSize(p.size))
      .filter(Boolean);
    const seen = new Set<string>();
    const deduped: string[] = [];
    for (const s of rawSizes) {
      const key = canonicalSizeKey(s);
      if (!seen.has(key)) {
        seen.add(key);
        deduped.push(s);
      }
    }
    return deduped.sort(compareSizes);
  })();

  const suggestedCompanies = unique([
    ...(isCustomCategory ? ["Standard"] : priceVariants(answers.group).map(formatCompany)),
    ...catalog
      .filter((p) =>
        isPipeOrFitting
          ? p.category === answers.group && p.priceKobo > 0
          : productGroup(p).toLowerCase() === answers.section.toLowerCase() && p.priceKobo > 0,
      )
      .map((p) => formatCompany(p.company)),
  ]);

  function findExistingForSize(draft: Answers, sizeValue: string) {
    const cleanSize = sizeValue.trim();
    if (!cleanSize) return [];
    const customCat = Boolean(draft.section) && draft.section !== "Pipes" && draft.section !== "Fittings" && draft.section !== "General";
    const name =
      draft.group === "General"
        ? draft.name
        : draft.section === "Pipes"
          ? draft.group === "PVC"
            ? "PVC Pipe"
            : "Pipe"
          : draft.name;
    const type =
      customCat
        ? draft.section
        : draft.group === "General"
          ? draft.name
          : draft.group === "PVC"
            ? "PVC"
            : draft.type;
    const target = {
      category: draft.group,
      section: draft.group === "General" ? "" : draft.section,
      type,
      size: cleanSize,
      name,
    };
    return catalog.filter((entry) => identity(entry) === identity(target) && entry.priceKobo > 0);
  }

  function chooseSimple(key: "section" | "type" | "name", value: string) {
    const clean = value.trim();
    if (!clean) return;
    const next: Answers = { ...answers };
    if (key === "section") {
      const matched = categoryOptions.find((option) => option.toLowerCase() === clean.toLowerCase()) || clean;
      const isBuiltInPipeOrFitting = matched === "Pipes" || matched === "Fittings";
      Object.assign(next, {
        section: matched,
        group: isBuiltInPipeOrFitting ? "" : "General",
        type: "",
        name: "",
        sizes: [makeSizeEntry()],
      });
      setAddingCategory(false);
      setNewCategory("");
    } else if (key === "type") {
      Object.assign(next, {
        group: clean === "PVC" ? "PVC" : "PPR",
        type: clean,
        name: "",
        sizes: [makeSizeEntry()],
      });
    } else if (key === "name") {
      Object.assign(next, {
        name: clean,
        sizes: [makeSizeEntry()],
      });
    }
    setAnswers(next);
    setCustom("");
    setError("");
    setIndex(stepIndex + 1);
  }

  function updateSizeValue(sizeId: string, value: string) {
    setAnswers((prev) => ({
      ...prev,
      sizes: prev.sizes.map((entry) => (entry.id === sizeId ? { ...entry, size: value } : entry)),
    }));
    setError("");
  }

  function addSizeRow() {
    setAnswers((prev) => ({
      ...prev,
      sizes: [...prev.sizes, makeSizeEntry()],
    }));
    setError("");
  }

  function removeSizeRow(sizeId: string) {
    setAnswers((prev) => {
      if (prev.sizes.length <= 1) return prev;
      return { ...prev, sizes: prev.sizes.filter((entry) => entry.id !== sizeId) };
    });
    setError("");
  }

  function toggleSuggestedSize(option: string) {
    setAnswers((prev) => {
      const optionKey = canonicalSizeKey(option);
      const existingIndex = prev.sizes.findIndex(
        (entry) => canonicalSizeKey(entry.size) === optionKey,
      );
      if (existingIndex !== -1) {
        if (prev.sizes.length === 1) {
          return { ...prev, sizes: [makeSizeEntry("")] };
        }
        return { ...prev, sizes: prev.sizes.filter((_, idx) => idx !== existingIndex) };
      }
      const emptyIndex = prev.sizes.findIndex((entry) => !entry.size.trim());
      if (emptyIndex !== -1) {
        return {
          ...prev,
          sizes: prev.sizes.map((entry, idx) => (idx === emptyIndex ? { ...entry, size: option } : entry)),
        };
      }
      return { ...prev, sizes: [...prev.sizes, makeSizeEntry(option)] };
    });
    setError("");
  }

  function proceedFromSizes() {
    const cleaned: SizeEntry[] = [];
    const seen = new Set<string>();
    for (const entry of answers.sizes) {
      const cleanSize = formatSize(entry.size);
      if (!cleanSize) continue;
      const key = canonicalSizeKey(cleanSize);
      if (seen.has(key)) {
        setError(`Size "${cleanSize}" is listed more than once. Remove the duplicate size.`);
        return;
      }
      seen.add(key);

      const hasTypedCompanies = entry.companies.some((row) => row.company.trim() || row.price.trim());
      let companies = entry.companies;
      if (!hasTypedCompanies) {
        const existing = findExistingForSize(answers, cleanSize);
        if (existing.length > 0) {
          companies = existing.map((product) =>
            makeRow(formatCompany(product.company), String(product.priceKobo / 100)),
          );
        } else {
          companies = [makeRow()];
        }
      }
      cleaned.push({ ...entry, size: cleanSize, companies });
    }

    if (cleaned.length === 0) {
      setError("Enter or select at least one size.");
      return;
    }

    cleaned.sort((a, b) => compareSizes(a.size, b.size));

    setAnswers((prev) => ({ ...prev, sizes: cleaned }));
    setError("");
    setIndex(stepIndex + 1);
  }

  function updateCompanyRow(sizeId: string, rowId: string, field: "company" | "price", value: string) {
    setAnswers((prev) => ({
      ...prev,
      sizes: prev.sizes.map((entry) =>
        entry.id === sizeId
          ? {
              ...entry,
              companies: entry.companies.map((row) =>
                row.id === rowId ? { ...row, [field]: value } : row,
              ),
            }
          : entry,
      ),
    }));
    setError("");
  }

  function addCompanyRow(sizeId: string) {
    setAnswers((prev) => ({
      ...prev,
      sizes: prev.sizes.map((entry) =>
        entry.id === sizeId ? { ...entry, companies: [...entry.companies, makeRow()] } : entry,
      ),
    }));
    setError("");
  }

  function removeCompanyRow(sizeId: string, rowId: string) {
    setAnswers((prev) => ({
      ...prev,
      sizes: prev.sizes.map((entry) =>
        entry.id === sizeId && entry.companies.length > 1
          ? { ...entry, companies: entry.companies.filter((row) => row.id !== rowId) }
          : entry,
      ),
    }));
    setError("");
  }

  function parseCompanies(): { payload: WizardSavePayload | null; error: string } {
    const entries: Array<{ size: string; prices: Record<string, number> }> = [];
    for (const sizeEntry of answers.sizes) {
      const prices: Record<string, number> = {};
      const seenCompanies = new Set<string>();
      for (const row of sizeEntry.companies) {
        const rawCompany = row.company.trim();
        const rawPrice = row.price.trim();
        if (!rawCompany && !rawPrice) continue;
        if (!rawCompany) {
          return { payload: null, error: `Enter a company name for size "${sizeEntry.size}".` };
        }
        const kobo = toKobo(rawPrice);
        if (kobo === null || kobo <= 0) {
          return { payload: null, error: `Enter a valid positive price for ${rawCompany} (${sizeEntry.size}).` };
        }
        const canonical = normalizeCompanyName(rawCompany);
        const key = canonical.toLowerCase();
        if (seenCompanies.has(key)) {
          return { payload: null, error: `Company "${formatCompany(canonical)}" is listed more than once for size "${sizeEntry.size}".` };
        }
        seenCompanies.add(key);
        prices[canonical] = kobo;
      }
      if (Object.keys(prices).length === 0) {
        return { payload: null, error: `Add at least one company and price for size "${sizeEntry.size}".` };
      }
      entries.push({ size: sizeEntry.size, prices });
    }
    return {
      payload: {
        group: answers.group,
        section: answers.section,
        type: resolvedType,
        name: resolvedName,
        note: isCustomCategory ? "Custom category" : "",
        entries,
      },
      error: "",
    };
  }

  function proceedFromCompanies() {
    const result = parseCompanies();
    if (!result.payload) {
      setError(result.error);
      return;
    }
    setError("");
    setIndex(stepIndex + 1);
  }

  function back() {
    setIndex(Math.max(0, stepIndex - 1));
    setError("");
    setCustom("");
  }

  const question =
    current === "section"
      ? "Which category?"
      : current === "type"
        ? "Which product type?"
        : current === "name"
          ? "What product name?"
          : current === "sizes"
            ? "What size or sizes?"
            : current === "companies"
              ? "Company name & price"
              : "Review new product";

  const summaryPayload = current === "summary" ? parseCompanies().payload : null;

  return (
    <BorderBeam size="md" colorVariant="colorful" borderRadius={16} className="block w-full">
      <div className="arch-card panel-enter overflow-hidden rounded-2xl">
        <div className="h-1.5 w-full bg-[#e04826]" aria-hidden="true" />
        <div className="p-4 sm:p-7">
          <div className="mb-6 flex items-center justify-between gap-3">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[.16em] text-[#e04826]">
                Add New Product · Step {stepIndex + 1}
              </p>
              <h3 className="mt-1.5 text-xl font-bold text-[#0f3b6e]">{question}</h3>
            </div>
            <button
              type="button"
              onClick={onCancel}
              className="tap min-h-10 rounded-xl border border-[#e3e1da] px-3 text-xs font-semibold text-[#5c6a78] hover:bg-[#f4f2ec]"
            >
              Close
            </button>
          </div>

          <div key={current} className="panel-enter">
            {current === "section" && (
              <div>
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3 lg:grid-cols-4">
                  {categoryOptions.map((section) => (
                    <button
                      key={section}
                      type="button"
                      onClick={() => chooseSimple("section", section)}
                      className="tap min-h-15 rounded-xl border border-[#dcd9d0] bg-[#fcfbf9] px-4 text-left text-sm font-bold text-[#0f3b6e] hover:border-[#0f3b6e] hover:bg-[#f1f5fa] sm:min-h-16 sm:px-5 sm:text-base"
                    >
                      {section}
                    </button>
                  ))}
                  <button
                    type="button"
                    aria-expanded={addingCategory}
                    onClick={() => { setAddingCategory((open) => !open); setError(""); }}
                    className={`tap flex min-h-15 items-center justify-center gap-1.5 rounded-xl border-2 border-dashed px-3 text-center text-xs font-bold sm:min-h-16 sm:px-4 sm:text-sm ${
                      addingCategory
                        ? "border-[#e04826] bg-[#fff1ed] text-[#e04826]"
                        : "border-[#0f3b6e]/50 bg-[#f6f9fd] text-[#0f3b6e] hover:border-[#0f3b6e] hover:bg-[#edf4fb]"
                    }`}
                  >
                    <span>+ Add new category</span>
                  </button>
                </div>

                {addingCategory && (
                  <div className="panel-enter mt-4 rounded-xl border border-[#e3e1da] bg-[#faf9f6] p-4">
                    <label className="block text-sm font-semibold text-[#2d3e50]">
                      New category name
                      <input
                        autoFocus
                        value={newCategory}
                        onChange={(event) => setNewCategory(event.target.value)}
                        onKeyDown={(event) => {
                          if (event.key === "Enter" && newCategory.trim()) chooseSimple("section", newCategory);
                        }}
                        placeholder="e.g. Sanitary Wares, Pumps, Valves"
                        className="mt-2 h-12 w-full rounded-xl border border-[#dcd9d0] bg-white px-4 text-base outline-none transition focus:border-[#0f3b6e] focus:ring-3 focus:ring-[#0f3b6e]/12"
                      />
                    </label>
                    <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                      <button
                        type="button"
                        disabled={!newCategory.trim()}
                        onClick={() => chooseSimple("section", newCategory)}
                        className="tap min-h-12 w-full rounded-xl bg-[#0f3b6e] px-5 text-sm font-bold text-white hover:bg-[#0c2f59] disabled:bg-[#b5bec7] sm:min-h-11 sm:w-auto"
                      >
                        Use this category
                      </button>
                      <button
                        type="button"
                        onClick={() => { setAddingCategory(false); setNewCategory(""); }}
                        className="tap min-h-11 w-full rounded-xl border border-[#dcd9d0] px-4 text-sm font-semibold text-[#5c6a78] hover:bg-white sm:w-auto"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {(current === "type" || current === "name") && (
              <div>
                <div className="mb-4 flex max-h-52 flex-wrap gap-2 overflow-y-auto">
                  {(current === "type" ? typeOptions : nameOptions).map((option) => (
                    <button
                      key={option}
                      type="button"
                      onClick={() => chooseSimple(current, option)}
                      className="tap min-h-11 rounded-full border border-[#dcd9d0] bg-[#fcfbf9] px-4 text-sm font-semibold text-[#16263a] hover:border-[#0f3b6e] hover:bg-[#0f3b6e] hover:text-white"
                    >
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
                    onKeyDown={(event) => {
                      if (event.key === "Enter") chooseSimple(current, custom);
                    }}
                    className="mt-2 h-13 w-full rounded-xl border border-[#dcd9d0] bg-[#fcfbf9] px-4 text-base outline-none transition focus:border-[#0f3b6e] focus:bg-white focus:ring-3 focus:ring-[#0f3b6e]/12"
                  />
                </label>
                <button
                  type="button"
                  disabled={!custom.trim()}
                  onClick={() => chooseSimple(current, custom)}
                  className="tap mt-3 min-h-12 w-full rounded-xl bg-[#0f3b6e] px-5 text-sm font-bold text-white hover:bg-[#0c2f59] disabled:bg-[#b5bec7] sm:w-auto"
                >
                  Use this {current}
                </button>
              </div>
            )}

            {current === "sizes" && (
              <div>
                <p className="mb-3 text-sm text-[#5c6a78]">
                  Select existing sizes or type your own. Tap <strong>+ Add another size</strong> if this product comes in multiple sizes.
                </p>

                {sizeOptions.length > 0 && (
                  <div className="mb-4 flex max-h-40 flex-wrap gap-2 overflow-y-auto">
                    {sizeOptions.map((option) => {
                      const active = answers.sizes.some(
                        (entry) => canonicalSizeKey(entry.size) === canonicalSizeKey(option),
                      );
                      return (
                        <button
                          key={option}
                          type="button"
                          aria-pressed={active}
                          onClick={() => toggleSuggestedSize(option)}
                          className={`tap min-h-10 rounded-full border px-3.5 text-sm font-semibold ${
                            active
                              ? "border-[#0f3b6e] bg-[#0f3b6e] text-white"
                              : "border-[#dcd9d0] bg-[#fcfbf9] text-[#16263a] hover:border-[#0f3b6e]"
                          }`}
                        >
                          {option}
                        </button>
                      );
                    })}
                  </div>
                )}

                <div className="space-y-3">
                  {answers.sizes.map((entry, idx) => (
                    <div key={entry.id} className="flex items-end gap-2">
                      <label className="block flex-1 text-xs font-bold uppercase tracking-[.08em] text-[#5c6a78]">
                        Size {answers.sizes.length > 1 ? idx + 1 : ""}
                        <input
                          autoFocus={idx === answers.sizes.length - 1}
                          value={entry.size}
                          onChange={(event) => updateSizeValue(entry.id, event.target.value)}
                          onKeyDown={(event) => {
                            if (event.key === "Enter") proceedFromSizes();
                          }}
                          placeholder="e.g. 1/2 inch, 3/4 inch, 2 inches, Standard"
                          className={inputClass}
                        />
                      </label>
                      {answers.sizes.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeSizeRow(entry.id)}
                          className="tap h-12 shrink-0 rounded-xl px-3 text-xs font-bold text-[#c82829] hover:bg-[#fff1ed]"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  ))}
                </div>

                <div className="mt-4 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:gap-3">
                  <button
                    type="button"
                    onClick={addSizeRow}
                    className="tap min-h-12 w-full rounded-xl border border-[#0f3b6e] bg-white px-4 text-sm font-bold text-[#0f3b6e] hover:bg-[#f1f5fa] sm:min-h-11 sm:w-auto"
                  >
                    + Add another size
                  </button>
                  <button
                    type="button"
                    onClick={proceedFromSizes}
                    className="tap min-h-12 w-full rounded-xl bg-[#0f3b6e] px-6 text-sm font-bold text-white hover:bg-[#0c2f59] sm:w-auto"
                  >
                    Next: Companies &amp; Prices →
                  </button>
                </div>
              </div>
            )}

            {current === "companies" && (
              <div className="space-y-5">
                <p className="text-sm text-[#5c6a78]">
                  Enter each company name and its price underneath. Tap <strong>+ Add company &amp; price</strong> to add more companies.
                </p>

                <datalist id="wizard-company-options">
                  {suggestedCompanies.map((company) => (
                    <option key={company} value={company} />
                  ))}
                </datalist>

                {answers.sizes.map((sizeEntry) => {
                  const hasExisting = findExistingForSize(answers, sizeEntry.size).length > 0;
                  return (
                    <div
                      key={sizeEntry.id}
                      className="rounded-2xl border border-[#e3e1da] bg-[#faf9f6] p-4 sm:p-5"
                    >
                      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                        <strong className="text-sm font-bold text-[#0f3b6e]">
                          {resolvedName} · Size {sizeEntry.size}
                        </strong>
                        {hasExisting && (
                          <span className="rounded-full bg-[#fff5e6] px-2.5 py-0.5 text-[11px] font-bold text-[#a85e10]">
                            Existing product — saving updates prices
                          </span>
                        )}
                      </div>

                      <div className="space-y-3">
                        {sizeEntry.companies.map((row, rowIdx) => (
                          <div
                            key={row.id}
                            className="rounded-xl border border-[#e3e1da] bg-white p-3.5 sm:p-4"
                          >
                            <div className="mb-2 flex items-center justify-between gap-2">
                              <span className="text-[11px] font-bold uppercase tracking-[.12em] text-[#6d7b89]">
                                Company {rowIdx + 1}
                              </span>
                              {sizeEntry.companies.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => removeCompanyRow(sizeEntry.id, row.id)}
                                  className="tap rounded-lg px-2 py-1 text-xs font-bold text-[#c82829] hover:bg-[#fff1ed]"
                                >
                                  Remove
                                </button>
                              )}
                            </div>

                            <label className="block text-xs font-bold uppercase tracking-[.08em] text-[#5c6a78]">
                              Company name
                              <input
                                autoFocus={rowIdx === sizeEntry.companies.length - 1}
                                list="wizard-company-options"
                                value={row.company}
                                onChange={(event) =>
                                  updateCompanyRow(sizeEntry.id, row.id, "company", event.target.value)
                                }
                                placeholder={
                                  answers.group === "PVC"
                                    ? "e.g. Top-Choice (Long), Nigeria, Foreign"
                                    : answers.group === "General"
                                      ? "e.g. Standard or brand name"
                                      : "e.g. Sanica, Formul, China"
                                }
                                className={inputClass}
                              />
                            </label>

                            {suggestedCompanies.length > 0 && (
                              <div className="mt-2 flex flex-wrap gap-1.5">
                                {suggestedCompanies.slice(0, 6).map((companyOption) => (
                                  <button
                                    key={companyOption}
                                    type="button"
                                    onClick={() =>
                                      updateCompanyRow(sizeEntry.id, row.id, "company", companyOption)
                                    }
                                    className={`tap rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
                                      row.company.trim().toLowerCase() === companyOption.toLowerCase()
                                        ? "border-[#e04826] bg-[#fff1ed] text-[#e04826]"
                                        : "border-[#dcd9d0] bg-[#faf9f6] text-[#5c6a78] hover:border-[#0f3b6e]"
                                    }`}
                                  >
                                    {companyOption}
                                  </button>
                                ))}
                              </div>
                            )}

                            <label className="mt-3 block text-xs font-bold uppercase tracking-[.08em] text-[#5c6a78]">
                              Price (₦)
                              <input
                                inputMode="decimal"
                                value={row.price}
                                onChange={(event) =>
                                  updateCompanyRow(sizeEntry.id, row.id, "price", event.target.value)
                                }
                                placeholder="e.g. 2500"
                                className={inputClass}
                              />
                            </label>
                          </div>
                        ))}
                      </div>

                      <button
                        type="button"
                        onClick={() => addCompanyRow(sizeEntry.id)}
                        className="tap mt-3 min-h-11 w-full rounded-xl border border-dashed border-[#0f3b6e] bg-white px-4 text-sm font-bold text-[#0f3b6e] hover:bg-[#f1f5fa]"
                      >
                        + Add company &amp; price
                      </button>
                    </div>
                  );
                })}

                <button
                  type="button"
                  onClick={proceedFromCompanies}
                  className="tap min-h-12 w-full rounded-xl bg-[#0f3b6e] px-6 text-sm font-bold text-white hover:bg-[#0c2f59] sm:w-auto"
                >
                  Review &amp; Save →
                </button>
              </div>
            )}

            {current === "summary" && summaryPayload && (
              <div>
                <dl className="grid gap-2 text-sm">
                  {[
                    ["Category", answers.section],
                    ...(answers.group === "General" ? [] : [["Type", answers.type]]),
                    ["Product", resolvedName],
                  ].map(([term, value]) => (
                    <div key={term} className="flex justify-between gap-4 border-b border-[#eceae4] py-2">
                      <dt className="text-[#5c6a78]">{term}</dt>
                      <dd className="text-right font-semibold text-[#16263a]">{value}</dd>
                    </div>
                  ))}
                </dl>

                <div className="mt-4 space-y-3">
                  {summaryPayload.entries.map((entry) => (
                    <div
                      key={entry.size}
                      className="rounded-xl border border-[#eceae4] bg-[#faf9f6] p-3.5 text-sm"
                    >
                      <strong className="block text-[#0f3b6e]">Size: {entry.size}</strong>
                      <div className="mt-2 space-y-1.5">
                        {Object.entries(entry.prices).map(([company, kobo]) => (
                          <div key={company} className="flex justify-between gap-4 border-t border-[#eceae4] pt-1.5">
                            <span className="text-[#5c6a78]">{formatCompany(company)}</span>
                            <strong className="tabular-nums text-[#0f3b6e]">{money(kobo)}</strong>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="mt-5 flex flex-col gap-2.5 sm:flex-row sm:gap-3">
                  <button
                    type="button"
                    onClick={() => onSave(summaryPayload)}
                    className="tap min-h-12 w-full rounded-xl bg-[#0f3b6e] px-6 text-sm font-bold text-white hover:bg-[#0c2f59] sm:w-auto"
                  >
                    Save {summaryPayload.entries.length > 1 ? `all ${summaryPayload.entries.length} sizes` : "product"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setIndex(0)}
                    className="tap min-h-12 w-full rounded-xl border border-[#0f3b6e] px-5 text-sm font-bold text-[#0f3b6e] hover:bg-[#f1f5fa] sm:w-auto"
                  >
                    Edit
                  </button>
                </div>
              </div>
            )}
          </div>

          {stepIndex > 0 && (
            <button
              type="button"
              onClick={back}
              className="tap mt-6 min-h-11 rounded-lg px-2 text-sm font-semibold text-[#0f3b6e] hover:bg-[#f1f5fa]"
            >
              ← Back
            </button>
          )}
          {error && (
            <p role="alert" className="panel-enter mt-3 text-sm font-semibold text-[#b93218]">
              {error}
            </p>
          )}
        </div>
      </div>
    </BorderBeam>
  );
}
