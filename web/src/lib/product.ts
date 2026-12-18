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

export const identity = (product: Pick<Product, "category" | "section" | "type" | "size" | "name">) =>
  [product.category, product.section || "", product.type, product.size, product.name]
    .map((value) => value.trim().toLocaleLowerCase()).join("|");

export const productId = () => crypto.randomUUID();
