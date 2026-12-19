import * as XLSX from "xlsx";
import { canonicalSizeKey, Product } from "@/lib/product";

export const EXCEL_TEMPLATE_HEADERS = [
  "Category",
  "Section",
  "Type",
  "Size",
  "Name",
  "Company",
  "Price",
  "Status",
  "Note",
] as const;

export type ImportedProduct = Omit<Product, "id">;

export type ExcelParseResult = {
  products: ImportedProduct[];
  missingHeadings: string[];
  skippedRows: number;
};

const BRAND_PRICE_COLUMNS: Record<string, string> = {
  sanica: "Sanica",
  formul: "Formul",
  china: "China",
  "top choice nigeria long": "Top Choice Nigeria Long",
  "top choice nigeria short": "Top Choice Nigeria Short",
  "top-choice nigeria long": "Top Choice Nigeria Long",
  "top-choice nigeria short": "Top Choice Nigeria Short",
  "top choice long": "Top Choice Nigeria Long",
  "top choice short": "Top Choice Nigeria Short",
  "top-choice long": "Top Choice Nigeria Long",
  "top-choice short": "Top Choice Nigeria Short",
  "top-choice (long)": "Top Choice Nigeria Long",
  "top-choice (short)": "Top Choice Nigeria Short",
  "top choice": "Top Choice",
  "top-choice": "Top Choice",
  nigeria: "Nigeria",
  foreign: "Foreign",
  standard: "Standard",
};

const HEADER_ALIASES: Record<string, string> = {
  category: "category",
  group: "category",
  section: "section",
  "pipes or fittings": "section",
  "pipe or fitting": "section",
  kind: "section",
  type: "type",
  "ppr type": "type",
  material: "type",
  subtype: "type",
  size: "size",
  "size (inches)": "size",
  dimension: "size",
  dimensions: "size",
  name: "name",
  product: "name",
  "product name": "name",
  item: "name",
  "item name": "name",
  description: "name",
  company: "company",
  brand: "company",
  manufacturer: "company",
  "price option": "company",
  option: "company",
  supplier: "company",
  price: "price",
  "price (ngn)": "price",
  "price (₦)": "price",
  "unit price": "price",
  amount: "price",
  cost: "price",
  status: "status",
  "price status": "status",
  note: "note",
  notes: "note",
  remark: "note",
  remarks: "note",
};

const cleanCell = (value: unknown) => String(value ?? "").trim();

function parsePriceKobo(value: unknown): number {
  if (typeof value === "number") {
    return Number.isFinite(value) && value > 0 ? Math.round(value * 100) : 0;
  }
  const text = cleanCell(value).replace(/[₦,\s]/g, "");
  if (!text) return 0;
  const parsed = Number(text);
  return Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed * 100) : 0;
}

function normalizeCategory(raw: string, sheetName: string): "PPR" | "PVC" | "General" {
  const lower = raw.toLowerCase();
  if (lower === "ppr") return "PPR";
  if (lower === "pvc") return "PVC";
  if (lower === "general") return "General";
  const sheetLower = sheetName.toLowerCase();
  if (sheetLower.includes("pvc")) return "PVC";
  if (sheetLower.includes("pipes & fittings") || sheetLower.includes("ppr")) return "PPR";
  return "General";
}

function normalizeSection(raw: string, category: "PPR" | "PVC" | "General", name: string, sheetName: string): "" | "Pipes" | "Fittings" {
  if (category === "General") return "";
  const lower = raw.toLowerCase();
  if (lower === "pipes" || lower === "pipe") return "Pipes";
  if (lower === "fittings" || lower === "fitting") return "Fittings";
  const sheetLower = sheetName.toLowerCase();
  if (sheetLower.includes("pvc pipes")) return "Pipes";
  if (sheetLower.includes("pvc fittings")) return "Fittings";
  return name.toLowerCase().includes("pipe") ? "Pipes" : "Fittings";
}

export const variantIdentity = (p: Pick<Product, "category" | "section" | "type" | "size" | "name" | "company">) =>
  [p.category, p.section || "", p.type, canonicalSizeKey(p.size), p.name, p.company]
    .map((value) => value.trim().toLocaleLowerCase())
    .join("|");

export async function parseExcelProducts(file: File): Promise<ExcelParseResult> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: "array" });

  const deduped = new Map<string, ImportedProduct>();
  const seenFields = new Set<string>();
  let hasMultiBrandPrices = false;
  let skippedRows = 0;

  for (const sheetName of workbook.SheetNames) {
    const sheet = workbook.Sheets[sheetName];
    if (!sheet) continue;
    const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: "" });
    if (rows.length < 2) continue;

    // Locate the header row (first non-empty row within the top 5 rows).
    let headerRowIndex = 0;
    for (let i = 0; i < Math.min(rows.length, 5); i++) {
      const cells = rows[i].map((cell) => cleanCell(cell).toLowerCase());
      if (cells.some((c) => HEADER_ALIASES[c] || BRAND_PRICE_COLUMNS[c])) {
        headerRowIndex = i;
        break;
      }
    }

    const headerCells = rows[headerRowIndex].map((cell) => cleanCell(cell).toLowerCase());
    const colIndex: Record<string, number> = {};
    const brandCols: Array<{ company: string; index: number }> = [];

    headerCells.forEach((header, idx) => {
      if (!header) return;
      const mapped = HEADER_ALIASES[header];
      if (mapped && colIndex[mapped] === undefined) {
        colIndex[mapped] = idx;
        seenFields.add(mapped);
      }
      const brand = BRAND_PRICE_COLUMNS[header.replace(/(?: price)?\s*\(₦\)$/, "").replace(/ price$/, "")];
      if (brand) {
        brandCols.push({ company: brand, index: idx });
        hasMultiBrandPrices = true;
      }
    });

    if (Object.keys(colIndex).length === 0 && brandCols.length === 0) continue;

    for (let r = headerRowIndex + 1; r < rows.length; r++) {
      const row = rows[r];
      if (!row || row.every((cell) => cleanCell(cell) === "")) continue;

      const get = (field: string) => (colIndex[field] !== undefined ? cleanCell(row[colIndex[field]]) : "");
      const rawCategory = get("category");
      const rawSection = get("section");
      const rawType = get("type");
      const rawSize = get("size");
      const rawName = get("name");
      const rawCompany = get("company");
      const rawStatus = get("status");
      const rawNote = get("note");

      const category = normalizeCategory(rawCategory, sheetName);
      const section = normalizeSection(rawSection || rawCategory, category, rawName, sheetName);
      const name = rawName || (section === "Pipes" ? (category === "PVC" ? "PVC Pipe" : "Pipe") : "");

      if (!name) {
        skippedRows++;
        continue;
      }

      const type = rawType || (category === "PVC" ? "PVC" : category === "General" ? name : "PPR");
      const size = rawSize || "Standard";
      const status = rawStatus.toLowerCase() === "placeholder" ? "Provisional" : rawStatus;
      const note = rawStatus.toLowerCase() === "placeholder"
        ? "Workbook placeholder price; replace with a confirmed amount"
        : rawNote;

      const variants: Array<{ company: string; priceKobo: number }> = [];

      if (brandCols.length > 0 && colIndex.price === undefined) {
        for (const { company, index } of brandCols) {
          const priceKobo = parsePriceKobo(row[index]);
          if (priceKobo > 0) variants.push({ company, priceKobo });
        }
        if (variants.length === 0) {
          variants.push({ company: category === "General" ? "Standard" : "Unpriced", priceKobo: 0 });
        }
      } else {
        const priceKobo = colIndex.price !== undefined ? parsePriceKobo(row[colIndex.price]) : 0;
        const normalizedCompany = BRAND_PRICE_COLUMNS[rawCompany.toLowerCase()] || rawCompany;
        const company = normalizedCompany || (priceKobo > 0 ? (category === "General" ? "Standard" : "Unspecified") : (category === "General" ? "Standard" : "Unpriced"));
        variants.push({ company, priceKobo });
      }

      for (const variant of variants) {
        const product: ImportedProduct = {
          category,
          section,
          type,
          size,
          name,
          company: variant.company,
          priceKobo: variant.priceKobo,
          status: variant.priceKobo > 0 ? (status || "Imported") : (status || "Price needed"),
          note,
        };
        deduped.set(variantIdentity(product), product);
      }
    }
  }

  const missingHeadings: string[] = [];
  for (const [field, label] of [
    ["category", "Category"],
    ["section", "Section"],
    ["type", "Type"],
    ["size", "Size"],
    ["name", "Name"],
    ["company", "Company"],
    ["price", "Price"],
  ] as const) {
    if ((field === "company" || field === "price") && hasMultiBrandPrices) continue;
    if (!seenFields.has(field)) missingHeadings.push(label);
  }

  return {
    products: [...deduped.values()],
    missingHeadings,
    skippedRows,
  };
}

export function downloadExcelTemplate() {
  const sampleRows = [
    [...EXCEL_TEMPLATE_HEADERS],
    ["PPR", "Fittings", "PPR", "1/2", "Elbow", "Formul", 200, "Owner entered", ""],
    ["PVC", "Pipes", "PVC", "4", "PVC Pipe", "Foreign", 35000, "Owner entered", ""],
    ["General", "", "Cement glue", "Standard", "Cement glue", "Standard", 4500, "Owner entered", ""],
  ];
  const sheet = XLSX.utils.aoa_to_sheet(sampleRows);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, sheet, "Products");
  XLSX.writeFile(workbook, "quotation-products-template.xlsx");
}
