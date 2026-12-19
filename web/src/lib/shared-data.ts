import { identity, Product } from "@/lib/product";
import { ImportedProduct, variantIdentity } from "@/lib/excel-import";
import { getStoredApprovedEmail, getSupabaseClient } from "@/lib/supabase";
import workbookProducts from "@/data/price-list.json";
import generalPrices from "@/data/general-prices.json";

export type ApprovedRole = "owner" | "staff" | "software-developer";
export type AuthSession = { token: string; email: string; role: ApprovedRole };
export type EmailCheckResult = { approved: boolean; hasPassword: boolean; role: ApprovedRole | null };
export type ApprovedUserRecord = {
  email: string;
  role: ApprovedRole;
  active: boolean;
  hasPassword: boolean;
  createdAt: string;
};
export type Item = { id: string; product: Product; quantity: number };
export type Charge = { id: string; label: string; amountKobo: number };
export type SavedQuote = {
  id: string;
  referenceNumber: string;
  customer: string;
  contact: string;
  projectTitle: string;
  address: string;
  quoteDate: string;
  preparedBy: string;
  vatKobo: number;
  items: Item[];
  charges: Charge[];
  savedAt: string;
};

type ProductRow = {
  id: string; category: string; section: string; type: string; size: string; name: string;
  company: string; price_kobo: number; status: string; note: string;
};
type QuoteRow = {
  id: string;
  reference_number?: string | null;
  customer: string;
  contact: string;
  project_title?: string | null;
  address?: string | null;
  quote_date?: string | null;
  prepared_by?: string | null;
  vat_kobo?: number | null;
  items: Item[];
  charges: Charge[];
  saved_at: string;
};

const client = (tokenOverride?: string) => {
  const instance = getSupabaseClient(tokenOverride);
  if (!instance) throw new Error("Supabase is not configured for this deployment.");
  return instance;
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

export async function checkApprovedEmail(email: string): Promise<EmailCheckResult> {
  const clean = email.trim().toLowerCase();
  const { data, error } = await client("").rpc("check_approved_email", { p_email: clean });
  errorMessage(error);
  const result = data as { approved?: boolean; has_password?: boolean; role?: ApprovedRole | null } | null;
  return {
    approved: Boolean(result?.approved),
    hasPassword: Boolean(result?.has_password),
    role: result?.role ?? null,
  };
}

export async function setInitialPassword(email: string, password: string): Promise<AuthSession> {
  const clean = email.trim().toLowerCase();
  const { data, error } = await client("").rpc("set_initial_password", {
    p_email: clean,
    p_password: password,
  });
  errorMessage(error);
  const result = data as { token: string; email: string; role: ApprovedRole } | null;
  if (!result?.token || !result.email || !result.role) {
    throw new Error("Could not create your session.");
  }
  return result;
}

export async function signInWithPassword(email: string, password: string): Promise<AuthSession> {
  const clean = email.trim().toLowerCase();
  const { data, error } = await client("").rpc("sign_in_with_password", {
    p_email: clean,
    p_password: password,
  });
  errorMessage(error);
  const result = data as { token: string; email: string; role: ApprovedRole } | null;
  if (!result?.token || !result.email || !result.role) {
    throw new Error("Invalid email or password.");
  }
  return result;
}

export async function getCurrentSession(): Promise<{ email: string; role: ApprovedRole } | null> {
  const { data, error } = await client().rpc("get_current_session");
  errorMessage(error);
  const result = data as { email?: string; role?: ApprovedRole } | null;
  return result?.email && result.role ? { email: result.email, role: result.role } : null;
}

export async function signOutSession() {
  const { error } = await client().rpc("sign_out_session");
  if (error) {
    /* Ignore sign-out RPC errors if token already expired */
  }
}

export function formatFallbackReference(existingQuotes: SavedQuote[], year = new Date().getFullYear()): string {
  const prefix = `CW/${year}/`;
  let maxSeq = 0;
  for (const quote of existingQuotes) {
    if (quote.referenceNumber && quote.referenceNumber.startsWith(prefix)) {
      const seq = Number.parseInt(quote.referenceNumber.slice(prefix.length), 10);
      if (Number.isFinite(seq) && seq > maxSeq) maxSeq = seq;
    }
  }
  const next = maxSeq + 1;
  return `${prefix}${String(next).padStart(3, "0")}`;
}

export async function generateQuoteReference(existingQuotes: SavedQuote[], quoteDate?: string): Promise<string> {
  const parsedYear = quoteDate ? Number.parseInt(quoteDate.slice(0, 4), 10) : NaN;
  const year = Number.isFinite(parsedYear) && parsedYear >= 2000 && parsedYear <= 2100
    ? parsedYear
    : new Date().getFullYear();
  try {
    const { data, error } = await client().rpc("next_quote_reference", { p_year: year });
    if (!error && typeof data === "string" && data.trim()) {
      return data.trim();
    }
  } catch {
    // Fall back to deterministic sequence if the new SQL migration hasn't been applied yet.
  }
  return formatFallbackReference(existingQuotes, year);
}

export async function listApprovedUsers(): Promise<ApprovedUserRecord[]> {
  const { data, error } = await client().rpc("list_approved_users");
  errorMessage(error);
  const rows = Array.isArray(data) ? data : [];
  return rows.map((row: { email: string; role: ApprovedRole; active: boolean; has_password: boolean; created_at: string }) => ({
    email: row.email,
    role: row.role,
    active: Boolean(row.active),
    hasPassword: Boolean(row.has_password),
    createdAt: row.created_at,
  }));
}

export async function createStaffUser(email: string, password: string): Promise<ApprovedUserRecord> {
  const clean = email.trim().toLowerCase();
  const { data, error } = await client().rpc("create_staff_user", {
    p_email: clean,
    p_password: password,
  });
  errorMessage(error);
  const row = data as { email: string; role: ApprovedRole; active: boolean; has_password: boolean } | null;
  if (!row?.email) throw new Error("Could not create staff account.");
  return {
    email: row.email,
    role: row.role,
    active: Boolean(row.active),
    hasPassword: Boolean(row.has_password),
    createdAt: new Date().toISOString(),
  };
}

export async function resetStaffPassword(email: string, password: string): Promise<void> {
  const clean = email.trim().toLowerCase();
  const { error } = await client().rpc("reset_staff_password", {
    p_email: clean,
    p_password: password,
  });
  errorMessage(error);
}

export async function setStaffActive(email: string, active: boolean): Promise<void> {
  const clean = email.trim().toLowerCase();
  const { error } = await client().rpc("set_staff_active", {
    p_email: clean,
    p_active: active,
  });
  errorMessage(error);
}

const mapQuoteRow = (row: QuoteRow): SavedQuote => ({
  id: row.id,
  referenceNumber: row.reference_number || "",
  customer: row.customer,
  contact: row.contact || "",
  projectTitle: row.project_title || "",
  address: row.address || "",
  quoteDate: row.quote_date || row.saved_at.slice(0, 10),
  preparedBy: row.prepared_by || "",
  vatKobo: Number(row.vat_kobo || 0),
  items: row.items,
  charges: row.charges,
  savedAt: row.saved_at,
});

export async function loadSharedData() {
  const [productResult, fullQuoteResult] = await Promise.all([
    client().from("products").select("id,category,section,type,size,name,company,price_kobo,status,note").is("removed_at", null).order("name").limit(5000),
    client().from("quotes").select("id,reference_number,customer,contact,project_title,address,quote_date,prepared_by,vat_kobo,items,charges,saved_at").order("saved_at", { ascending: false }).limit(1000),
  ]);
  errorMessage(productResult.error);

  let quoteRows: QuoteRow[] = [];
  if (fullQuoteResult.error && /column|schema cache/i.test(fullQuoteResult.error.message)) {
    const legacyQuoteResult = await client()
      .from("quotes")
      .select("id,customer,contact,items,charges,saved_at")
      .order("saved_at", { ascending: false })
      .limit(1000);
    errorMessage(legacyQuoteResult.error);
    quoteRows = (legacyQuoteResult.data as QuoteRow[]) || [];
  } else {
    errorMessage(fullQuoteResult.error);
    quoteRows = (fullQuoteResult.data as QuoteRow[]) || [];
  }

  let products = (productResult.data as ProductRow[]).map(fromProductRow);
  if (await applyStartingPrices(products)) {
    const refreshed = await client().from("products")
      .select("id,category,section,type,size,name,company,price_kobo,status,note")
      .is("removed_at", null).order("name").limit(5000);
    errorMessage(refreshed.error);
    products = (refreshed.data as ProductRow[]).map(fromProductRow);
  }
  return {
    products,
    quotes: quoteRows.map(mapQuoteRow),
  };
}

// One-time backfill of prices for the catalogue that was seeded before the
// provisional workbook prices were approved. Only zero-price active products
// are changed, so prices edited by staff are preserved.
async function applyStartingPrices(catalog: Product[]) {
  const unpriced = catalog.filter((product) =>
    product.priceKobo === 0 && product.company === "Unpriced" &&
    (product.status === "Placeholder" || product.status === "Missing"),
  );
  const pricedGroups = new Set(catalog.filter((product) => product.priceKobo > 0).map(identity));
  const unpricedGroups = new Set(unpriced.map(identity));
  const existingGroups = new Set(catalog.map(identity));
  const existingVariants = new Set(catalog.map(variantIdentity));
  const legacyVariants = (workbookProducts as Product[]).filter((product) =>
    product.status === "Provisional" && unpricedGroups.has(identity(product)) &&
    !pricedGroups.has(identity(product)) && !existingVariants.has(variantIdentity(product)),
  );
  const obsoleteProvisional = catalog.filter((product) =>
    product.status === "Provisional" && (
      (product.category === "PVC" && product.section === "Fittings" && product.company === "Top Choice") ||
      (product.category === "PPR" && product.company === "Unspecified")
    ),
  );
  const obsoleteGroups = new Set(obsoleteProvisional.map(identity));
  const additionalEstimates = (workbookProducts as Product[]).filter((product) =>
    product.status === "Provisional" &&
    (product.category === "PVC" || obsoleteGroups.has(identity(product))) &&
    existingGroups.has(identity(product)) &&
    !existingVariants.has(variantIdentity(product)),
  );
  let newEstimates = additionalEstimates;
  if (additionalEstimates.length) {
    const knownIds = new Set<string>();
    for (let i = 0; i < additionalEstimates.length; i += 100) {
      const { data, error } = await client().from("products").select("id").in("id", additionalEstimates.slice(i, i + 100).map((product) => product.id));
      errorMessage(error);
      for (const row of data as Array<{ id: string }>) knownIds.add(row.id);
    }
    newEstimates = additionalEstimates.filter((product) => !knownIds.has(product.id));
  }
  const newVariants = [...legacyVariants, ...newEstimates];
  const generalUpdates = catalog.filter((product) =>
    product.category === "General" && product.priceKobo === 0 && product.company === "Standard" && !product.status &&
    Object.prototype.hasOwnProperty.call(generalPrices, product.name),
  ).map((product) => ({
    ...product,
    priceKobo: generalPrices[product.name as keyof typeof generalPrices] * 100,
    status: "Provisional",
    note: "Estimated starting price; replace with a confirmed amount",
  }));
  const retiredProvisionalIds = obsoleteProvisional
    .filter((product) => {
      const group = identity(product);
      return newVariants.some((entry) => identity(entry) === group && entry.company !== product.company) ||
        catalog.some((entry) =>
          identity(entry) === group &&
          entry.company !== product.company &&
          (product.category === "PVC" ? entry.company.startsWith("Top Choice Nigeria ") : ["Sanica", "Formul", "China"].includes(entry.company)),
        );
    })
    .map((product) => product.id);
  if (!newVariants.length && !generalUpdates.length && !retiredProvisionalIds.length) return false;

  for (let i = 0; i < newVariants.length; i += 100) {
    const { error } = await client().from("products")
      .upsert(newVariants.slice(i, i + 100).map(toProductRow), { onConflict: "id", ignoreDuplicates: true });
    errorMessage(error);
  }
  for (let i = 0; i < generalUpdates.length; i += 100) {
    const { error } = await client().from("products")
      .upsert(generalUpdates.slice(i, i + 100).map(toProductRow), { onConflict: "id" });
    errorMessage(error);
  }
  const replacedGroups = new Set(newVariants.map(identity));
  const oldIds = unpriced.filter((product) => replacedGroups.has(identity(product))).map((product) => product.id);
  for (let i = 0; i < oldIds.length; i += 100) {
    const { error } = await client().from("products")
      .update({ removed_at: new Date().toISOString() }).in("id", oldIds.slice(i, i + 100)).eq("price_kobo", 0);
    errorMessage(error);
  }
  for (let i = 0; i < retiredProvisionalIds.length; i += 100) {
    const { error } = await client().from("products")
      .update({ removed_at: new Date().toISOString() }).in("id", retiredProvisionalIds.slice(i, i + 100)).eq("status", "Provisional");
    errorMessage(error);
  }
  return true;
}

export async function saveProductVariants(catalog: Product[], base: Omit<Product, "id" | "company" | "priceKobo">, prices: Record<string, number>) {
  const prior = catalog.filter((product) => identity(product) === identity(base));
  const next = Object.entries(prices).map(([company, priceKobo]) => ({
    ...base, id: prior.find((product) => product.company.trim().toLowerCase() === company.trim().toLowerCase())?.id || crypto.randomUUID(),
    company, priceKobo, status: "Owner entered", note: base.note || "",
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
    id: quote.id,
    reference_number: quote.referenceNumber,
    customer: quote.customer,
    contact: quote.contact,
    project_title: quote.projectTitle,
    address: quote.address,
    quote_date: quote.quoteDate,
    prepared_by: quote.preparedBy,
    vat_kobo: quote.vatKobo,
    items: quote.items,
    charges: quote.charges,
    saved_at: quote.savedAt,
    created_by_email: getStoredApprovedEmail(),
  });
  if (error && /column|schema cache/i.test(error.message)) {
    const fallback = await client().from("quotes").insert({
      id: quote.id,
      customer: quote.customer,
      contact: quote.contact,
      items: quote.items,
      charges: quote.charges,
      saved_at: quote.savedAt,
      created_by_email: getStoredApprovedEmail(),
    });
    errorMessage(fallback.error);
    return;
  }
  errorMessage(error);
}

export async function removeQuotes(ids: string[]) {
  if (!ids.length) return;
  const { error } = await client().from("quotes").delete().in("id", ids);
  errorMessage(error);
}
