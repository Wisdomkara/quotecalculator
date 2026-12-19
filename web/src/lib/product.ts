export type Product = {
  id: string;
  category: string;
  section?: string;
  name: string;
  type: string;
  company: string;
  size: string;
  priceKobo: number;
  status?: string;
  note?: string;
};

export const groups = ["PPR", "PVC", "General"] as const;
export const DEFAULT_CATEGORIES = ["Pipes", "Fittings", "General"] as const;

export function productGroup(product: Pick<Product, "category" | "section" | "type" | "name" | "note">) {
  if (product.category !== "General") return product.section || product.category;
  const cleanType = product.type.trim();
  if (
    cleanType &&
    (cleanType.toLowerCase() !== product.name.trim().toLowerCase() || product.note === "Custom category")
  ) {
    return cleanType;
  }
  return "General";
}

export function allCategories(catalog: Product[]) {
  const defaults: string[] = [...DEFAULT_CATEGORIES];
  const seen = new Set(defaults.map((value) => value.toLowerCase()));
  const custom: string[] = [];
  for (const product of catalog) {
    const group = productGroup(product);
    const key = group.toLowerCase();
    if (group && !seen.has(key)) {
      seen.add(key);
      custom.push(group);
    }
  }
  return [...defaults, ...custom.sort((a, b) => a.localeCompare(b))];
}
export const priceVariants = (group: string) =>
  group === "PPR" ? ["Sanica", "Formul", "China"]
    : group === "PVC" ? ["Top Choice Nigeria Long", "Top Choice Nigeria Short", "Nigeria", "Foreign"]
      : ["Standard"];

export const formatCompany = (company: string) =>
  company === "Top Choice Nigeria Long" ? "Top-Choice (Long)"
    : company === "Top Choice Nigeria Short" ? "Top-Choice (Short)"
      : company === "Top Choice" ? "Top-Choice"
        : company;

export function normalizeCompanyName(raw: string) {
  const clean = raw.trim();
  const lower = clean.toLowerCase();
  if (
    lower === "top-choice (long)" ||
    lower === "top-choice long" ||
    lower === "top choice long" ||
    lower === "top-choice nigeria long" ||
    lower === "top choice nigeria long"
  ) {
    return "Top Choice Nigeria Long";
  }
  if (
    lower === "top-choice (short)" ||
    lower === "top-choice short" ||
    lower === "top choice short" ||
    lower === "top-choice nigeria short" ||
    lower === "top choice nigeria short"
  ) {
    return "Top Choice Nigeria Short";
  }
  if (lower === "top-choice" || lower === "top choice") return "Top Choice";
  if (lower === "sanica") return "Sanica";
  if (lower === "formul") return "Formul";
  if (lower === "china") return "China";
  if (lower === "nigeria") return "Nigeria";
  if (lower === "foreign") return "Foreign";
  if (lower === "standard") return "Standard";
  return clean;
}

function normalizeFractionChars(raw: string) {
  return raw
    .replaceAll("½", "1/2")
    .replaceAll("¼", "1/4")
    .replaceAll("¾", "3/4")
    .replaceAll("⅓", "1/3")
    .replaceAll("⅔", "2/3")
    .replaceAll("⅛", "1/8")
    .replaceAll("⅜", "3/8")
    .replaceAll("⅝", "5/8")
    .replaceAll("⅞", "7/8");
}

function parseSingleInchToken(raw: string): { value: number; numericText: string } | null {
  const cleaned = normalizeFractionChars(raw)
    .trim()
    .replace(/\s*(?:inches|inch|in\.?|''|")$/i, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned) return null;

  // Mixed fraction, e.g. "1 1/4" or "1-1/2"
  const mixed = cleaned.match(/^(\d+)[\s-]+(\d+)\s*\/\s*(\d+)$/);
  if (mixed) {
    const whole = Number(mixed[1]);
    const num = Number(mixed[2]);
    const den = Number(mixed[3]);
    if (den > 0) {
      return { value: whole + num / den, numericText: `${whole} ${num}/${den}` };
    }
    return null;
  }

  // Simple fraction, e.g. "1/2", "3/4"
  const frac = cleaned.match(/^(\d+)\s*\/\s*(\d+)$/);
  if (frac) {
    const num = Number(frac[1]);
    const den = Number(frac[2]);
    if (den > 0) {
      return { value: num / den, numericText: `${num}/${den}` };
    }
    return null;
  }

  // Whole or decimal number, e.g. "1", "2", "1.5"
  const num = cleaned.match(/^(\d+(?:\.\d+)?)$/);
  if (num) {
    const value = Number(num[1]);
    if (Number.isFinite(value) && value > 0) {
      return { value, numericText: num[1] };
    }
  }

  return null;
}

function parseInchParts(raw: string): Array<{ value: number; numericText: string }> | null {
  const clean = normalizeFractionChars(raw).trim();
  if (!clean) return null;
  const segments = clean.split(/\s*[x×]\s*/i);
  if (segments.length === 0) return null;
  const parsed: Array<{ value: number; numericText: string }> = [];
  for (const segment of segments) {
    const token = parseSingleInchToken(segment);
    if (!token) return null;
    parsed.push(token);
  }
  return parsed;
}

export function formatSize(raw: string): string {
  const clean = raw.trim();
  if (!clean) return "";
  const parts = parseInchParts(clean);
  if (!parts) return clean;
  return parts
    .map(({ value, numericText }) => `${numericText} ${value <= 1 ? "inch" : "inches"}`)
    .join(" x ");
}

export function canonicalSizeKey(raw: string): string {
  const clean = raw.trim();
  if (!clean) return "";
  const parts = parseInchParts(clean);
  if (!parts) return clean.toLocaleLowerCase();
  return parts.map((p) => p.numericText).join(" x ").toLocaleLowerCase();
}

export function compareSizes(a: string, b: string): number {
  const pa = parseInchParts(a);
  const pb = parseInchParts(b);

  if (pa && pb) {
    // Place single sizes (1/2 inch .. 8 inches) before compound/reducing sizes (1/2 inch x 3/4 inch ..)
    if (pa.length !== pb.length) return pa.length - pb.length;
    for (let i = 0; i < pa.length; i++) {
      if (pa[i].value !== pb[i].value) return pa[i].value - pb[i].value;
    }
    return a.localeCompare(b, undefined, { numeric: true });
  }
  if (pa) return -1;
  if (pb) return 1;
  return a.localeCompare(b, undefined, { numeric: true });
}

export const identity = (product: Pick<Product, "category" | "section" | "type" | "size" | "name">) =>
  [product.category, product.section || "", product.type, canonicalSizeKey(product.size), product.name]
    .map((value) => value.trim().toLocaleLowerCase()).join("|");

export const productId = () => crypto.randomUUID();
