import { identity, Product } from "@/lib/product";
import { ImportedProduct, variantIdentity } from "@/lib/excel-import";
import { supabase } from "@/lib/supabase";

export type ApprovedRole = "owner" | "staff" | "software-developer";
export type Item = { id: string; product: Product; quantity: number };
export type Charge = { id: string; label: string; amountKobo: number };
export type SavedQuote = { id: string; customer: string; contact: string; items: Item[]; charges: Charge[]; savedAt: string };

type ProductRow = {
  id: string; category: string; section: string; type: string; size: string; name: string;
  company: string; price_kobo: number; status: string; note: string;
};
type QuoteRow = { id: string; customer: string; contact: string; items: Item[]; charges: Charge[]; saved_at: string };

const client = () => {
  if (!supabase) throw new Error("Supabase is not configured for this deployment.");
  return supabase;
};
const errorMessage = (error: { message: string } | null) => {
  if (error) throw new Error(error.message);
};
const fromProductRow = (row: ProductRow): Product => ({
  id: row.id, category: row.category, section: row.section, type: row.type, size: row.size,
  name: row.name, company: row.company, priceKobo: row.price_kobo,
  status: row.status, note: row.note,
});
const toProductRow = (product: Product) => ({
  id: product.id, category: product.category, section: product.section || "", type: product.type,
  size: product.size, name: product.name, company: product.company,
  price_kobo: product.priceKobo, status: product.status || "", note: product.note || "",
  removed_at: null, updated_at: new Date().toISOString(),
});

export async function loadApproval(email: string) {
  const { data, error } = await client().from("approved_emails")
    .select("role, active").eq("email", email.trim().toLowerCase()).maybeSingle();
  errorMessage(error);
  return data?.active ? data.role as ApprovedRole : null;
}

export async function loadSharedData() {
  const [productResult, quoteResult] = await Promise.all([
    client().from("products").select("id,category,section,type,size,name,company,price_kobo,status,note").is("removed_at", null).order("name").limit(5000),
    client().from("quotes").select("id,customer,contact,items,charges,saved_at").order("saved_at", { ascending: false }).limit(1000),
  ]);
  errorMessage(productResult.error);
  errorMessage(quoteResult.error);
  return {
    products: (productResult.data as ProductRow[]).map(fromProductRow),
    quotes: (quoteResult.data as QuoteRow[]).map((row) => ({
      id: row.id, customer: row.customer, contact: row.contact, items: row.items,
      charges: row.charges, savedAt: row.saved_at,
    })),
  };
}

export async function saveProductVariants(catalog: Product[], base: Omit<Product, "id" | "company" | "priceKobo">, prices: Record<string, number>) {
  const prior = catalog.filter((product) => identity(product) === identity(base));
  const next = Object.entries(prices).map(([company, priceKobo]) => ({
    ...base, id: prior.find((product) => product.company === company)?.id || crypto.randomUUID(),
    company, priceKobo, status: "Owner entered", note: "",
  }));
  const { error } = await client().from("products").upsert(next.map(toProductRow), { onConflict: "id" });
  errorMessage(error);
  const removed = prior.filter((product) => !next.some((variant) => variant.id === product.id));
  if (removed.length) {
    const { error: removeError } = await client().from("products")
      .update({ removed_at: new Date().toISOString() }).in("id", removed.map((product) => product.id));
    errorMessage(removeError);
  }
  return [...catalog.filter((product) => identity(product) !== identity(base)), ...next];
}

export async function changeProductPrice(id: string, priceKobo: number) {
  const { data, error } = await client().from("products").update({ price_kobo: priceKobo, status: "Owner entered" })
    .eq("id", id).is("removed_at", null).select("id").single();
  errorMessage(error);
  if (!data) throw new Error("The product was not found.");
}

export async function removeProductVariants(ids: string[]) {
  const { error } = await client().from("products")
    .update({ removed_at: new Date().toISOString() }).in("id", ids);
  errorMessage(error);
}

export async function importProducts(catalog: Product[], imported: ImportedProduct[]) {
  const existingByVariant = new Map(catalog.map((product) => [variantIdentity(product), product]));
  const pricedGroups = new Set(
    imported.filter((item) => item.priceKobo > 0).map((item) => identity(item)),
  );

  let added = 0;
  let updated = 0;
  let preserved = 0;
  const rows: Product[] = imported.flatMap((item) => {
    const existing = existingByVariant.get(variantIdentity(item));
    if (existing && existing.priceKobo > 0 && item.priceKobo === 0) {
      preserved++;
      return [];
    }
    if (existing) {
      updated++;
      return [{ ...item, id: existing.id }];
    }
    added++;
    return [{ ...item, id: crypto.randomUUID() }];
  });

  // Upsert in batches of 100 to stay well within request size limits.
  for (let i = 0; i < rows.length; i += 100) {
    const batch = rows.slice(i, i + 100).map(toProductRow);
    const { error } = await client().from("products").upsert(batch, { onConflict: "id" });
    errorMessage(error);
  }

  // If a previously unpriced placeholder product now has real prices, soft-remove the old Unpriced row.
  const obsoleteUnpricedIds = catalog
    .filter((product) => product.company === "Unpriced" && product.priceKobo === 0 && pricedGroups.has(identity(product)))
    .map((product) => product.id);
  if (obsoleteUnpricedIds.length) {
    const { error } = await client().from("products")
      .update({ removed_at: new Date().toISOString() })
      .in("id", obsoleteUnpricedIds);
    errorMessage(error);
  }

  const shared = await loadSharedData();
  return { added, updated, preserved, total: rows.length, products: shared.products };
}

export async function saveQuote(quote: SavedQuote) {
  const { error } = await client().from("quotes").insert({
    id: quote.id, customer: quote.customer, contact: quote.contact,
    items: quote.items, charges: quote.charges, saved_at: quote.savedAt,
  });
  errorMessage(error);
}

export async function removeQuotes(ids: string[]) {
  if (!ids.length) return;
  const { error } = await client().from("quotes").delete().in("id", ids);
  errorMessage(error);
}
