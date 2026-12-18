import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const products = JSON.parse(readFileSync(resolve(root, "web/src/data/price-list.json"), "utf8"));
const general = JSON.parse(readFileSync(resolve(root, "web/src/data/general-products.json"), "utf8"));
const generalPrices = JSON.parse(readFileSync(resolve(root, "web/src/data/general-prices.json"), "utf8"));
for (const name of general) {
  const price = generalPrices[name];
  if (!Number.isSafeInteger(price) || price <= 0) throw new Error(`Missing provisional price for ${name}`);
  products.push({
    id: `general-${name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
    category: "General", section: "", type: name, size: "Standard", name,
    company: "Standard", priceKobo: price * 100, status: "Provisional", note: "Estimated starting price; replace with a confirmed amount",
  });
}
const quote = (value) => `'${String(value).replaceAll("'", "''")}'`;
const rows = products.map((p) => `  (${[p.id, p.category, p.section, p.type, p.size, p.name, p.company].map(quote).join(", ")}, ${p.priceKobo}, ${quote(p.status || "")}, ${quote(p.note || "")})`);
const batches = [];
for (let i = 0; i < rows.length; i += 100) {
  batches.push(`insert into public.products (id, category, section, type, size, name, company, price_kobo, status, note) values\n${rows.slice(i, i + 100).join(",\n")}\non conflict (id) do nothing;`);
}
writeFileSync(resolve(root, "supabase/seed.sql"), `-- Initial catalogue from the supplied workbook and General product list.\n-- Run after 01_core.sql. Do not rerun to overwrite owner changes.\n\n${batches.join("\n\n")}\n`, "utf8");
console.log(`Wrote ${products.length} initial catalogue variants`);
