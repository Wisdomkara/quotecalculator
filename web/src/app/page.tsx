"use client";

import { useEffect, useState } from "react";
import { makeQuotePdf } from "@/lib/quote-pdf";
import ProductWizard, { WizardAnswers } from "./product-wizard";
import { groups, identity, Product } from "@/lib/product";
import { ApprovedRole, changeProductPrice, Charge, importProducts, Item, loadApproval, loadSharedData, removeProductVariants, removeQuotes, saveProductVariants, saveQuote, SavedQuote } from "@/lib/shared-data";
import { downloadExcelTemplate, EXCEL_TEMPLATE_HEADERS, parseExcelProducts } from "@/lib/excel-import";
import { supabase } from "@/lib/supabase";
import SignIn from "./sign-in";

const categories = [...groups];
const money = (kobo: number) => new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN" }).format(kobo / 100);
const unique = (values: string[]) => [...new Set(values)];
function parseNaira(value: string) {
  if (!/^\d+(?:\.\d{1,2})?$/.test(value)) return null;
  const [naira, kobo = ""] = value.split(".");
  const amount = Number(naira) * 100 + Number(kobo.padEnd(2, "0"));
  return Number.isSafeInteger(amount) ? amount : null;
}
const field = "mt-2 h-13 w-full rounded-xl border border-[#dbe4ea] bg-white px-4 text-base text-[#193347] outline-none focus:border-[#2378a2] focus:ring-3 focus:ring-[#d8ebf4] disabled:bg-[#f2f5f7] disabled:text-[#9aabb7]";
const label = "block text-sm font-semibold text-[#385266]";
const card = "glass-panel rounded-2xl p-5 sm:p-6";

export default function Home() {
  const [tab, setTab] = useState<"home" | "quote" | "history" | "products">("home");
  const [productMode, setProductMode] = useState<"category" | "choose" | "wizard" | "upload">("category");
  const [productCategory, setProductCategory] = useState("PPR");
  const [productSearch, setProductSearch] = useState("");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [catalog, setCatalog] = useState<Product[]>([]);
  const [recentIds, setRecentIds] = useState<string[]>([]);
  const [history, setHistory] = useState<SavedQuote[]>([]);
  const [historySearch, setHistorySearch] = useState("");
  const [editingId, setEditingId] = useState("");
  const [priceDraft, setPriceDraft] = useState("");
  const [uploadFileName, setUploadFileName] = useState("");
  const [uploadStatus, setUploadStatus] = useState<{ kind: "idle" | "working" | "done" | "error"; message: string }>({ kind: "idle", message: "" });
  const [ready, setReady] = useState(false);
  const [authStatus, setAuthStatus] = useState<"loading" | "signed-out" | "denied" | "ready" | "error">(supabase ? "loading" : "error");
  const [authEmail, setAuthEmail] = useState("");
  const [authRole, setAuthRole] = useState<ApprovedRole | null>(null);
  const [authUserId, setAuthUserId] = useState("");
  const [authError, setAuthError] = useState(supabase ? "" : "Supabase settings are missing for this deployment.");
  const [saving, setSaving] = useState(false);
  const [category, setCategory] = useState("PPR");
  const [section, setSection] = useState("");
  const [type, setType] = useState("");
  const [company, setCompany] = useState("");
  const [size, setSize] = useState("");
  const [productName, setProductName] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [items, setItems] = useState<Item[]>([]);
  const [charges, setCharges] = useState<Charge[]>([]);
  const [chargeLabel, setChargeLabel] = useState("Labour");
  const [chargeAmount, setChargeAmount] = useState("");
  const [customer, setCustomer] = useState("");
  const [contact, setContact] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    const client = supabase;
    if (!client) return;
    let active = true;
    let request = 0;
    const refresh = async () => {
      const current = ++request;
      try {
        const { data: sessionData, error: sessionError } = await client.auth.getSession();
        if (sessionError) throw sessionError;
        const { data, error } = sessionData.session ? await client.auth.getUser() : { data: { user: null }, error: null };
        if (error) throw error;
        if (!active || current !== request) return;
        if (!data.user?.email) {
          setAuthStatus("signed-out"); setAuthEmail(""); setAuthRole(null); setAuthUserId(""); setReady(false);
          setCatalog([]); setHistory([]); return;
        }
        const email = data.user.email.toLowerCase();
        setAuthEmail(email);
        const role = await loadApproval(email);
        if (!active || current !== request) return;
        if (!role) {
          setAuthStatus("denied"); setAuthRole(null); setAuthUserId(""); setReady(false);
          setCatalog([]); setHistory([]); return;
        }
        const shared = await loadSharedData();
        if (!active || current !== request) return;
        setCatalog(shared.products); setHistory(shared.quotes);
        setAuthRole(role); setReady(false); setAuthUserId(data.user.id); setAuthStatus("ready");
      } catch (error) {
        if (!active || current !== request) return;
        setAuthError(error instanceof Error ? error.message : "Could not connect to Supabase.");
        setAuthStatus("error");
      }
    };
    void refresh();
    const { data: listener } = client.auth.onAuthStateChange(() => { window.setTimeout(() => void refresh(), 0); });
    return () => { active = false; listener.subscription.unsubscribe(); };
  }, []);
  useEffect(() => {
    if (!authUserId) return;
    const timer = window.setTimeout(() => {
      try {
        const stored = localStorage.getItem(`quotation-maker-draft-${authUserId}`);
        if (stored) {
          const data = JSON.parse(stored);
          setCustomer(data.customer || ""); setContact(data.contact || "");
          setItems(Array.isArray(data.items) ? data.items : []);
          setCharges(Array.isArray(data.charges) ? data.charges : []);
          setRecentIds(Array.isArray(data.recentIds) ? data.recentIds : []);
        } else {
          setCustomer(""); setContact(""); setItems([]); setCharges([]); setRecentIds([]);
        }
      } catch { /* A damaged local draft is ignored. */ }
      setReady(true);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [authUserId]);
  useEffect(() => {
    if (!ready || !authUserId) return;
    try {
      localStorage.setItem(`quotation-maker-draft-${authUserId}`, JSON.stringify({ customer, contact, items, charges, recentIds }));
    } catch { window.setTimeout(() => setNotice("Device storage is full; this draft was not saved."), 0); }
  }, [ready, authUserId, recentIds, customer, contact, items, charges]);
  useEffect(() => {
    if (authStatus !== "ready") return;
    const refresh = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const shared = await loadSharedData();
        setCatalog(shared.products); setHistory(shared.quotes);
      } catch { /* Keep the last loaded data until a manual retry. */ }
    };
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => { window.removeEventListener("focus", refresh); document.removeEventListener("visibilitychange", refresh); };
  }, [authStatus]);
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(""), 3000);
    return () => window.clearTimeout(timer);
  }, [notice]);
  useEffect(() => {
    if (!sidebarOpen) return;
    const close = (event: KeyboardEvent) => { if (event.key === "Escape") setSidebarOpen(false); };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [sidebarOpen]);

  const categoryProducts = catalog.filter((p) => p.category === category);
  const sectionProducts = categoryProducts.filter((p) => !section || p.section === section);
  const typeProducts = sectionProducts.filter((p) => !type || p.type === type);
  const sizeProducts = typeProducts.filter((p) => !size || p.size === size);
  const nameProducts = sizeProducts.filter((p) => !productName || p.name === productName);
  const selected = productName && size ? nameProducts.find((p) => p.company === company) : undefined;
  const materialsTotal = items.reduce((sum, item) => sum + item.product.priceKobo * item.quantity, 0);
  const total = materialsTotal + charges.reduce((sum, charge) => sum + charge.amountKobo, 0);
  function changeCategory(next: string) {
    setCategory(next); setSection(""); setType(""); setCompany(""); setSize(""); setProductName("");
  }
  function addItem() {
    if (!selected || selected.priceKobo <= 0 || !Number.isSafeInteger(quantity) || quantity < 1) return;
    setItems((current) => [...current, { id: crypto.randomUUID(), product: selected, quantity }]);
    setRecentIds((current) => [selected.id, ...current.filter((id) => id !== selected.id)].slice(0, 5));
    setNotice(`${selected.name} added`);
    setSection(""); setType(""); setCompany(""); setSize(""); setProductName(""); setQuantity(1);
  }
  function updateQuantity(id: string, next: number) {
    if (!Number.isSafeInteger(next) || next < 1) return;
    setItems((current) => current.map((item) => item.id === id ? { ...item, quantity: next } : item));
  }
  function addCharge() {
    const amountKobo = parseNaira(chargeAmount);
    if (!chargeLabel.trim() || amountKobo === null || amountKobo <= 0) return;
    setCharges((current) => [...current, { id: crypto.randomUUID(), label: chargeLabel.trim(), amountKobo }]);
    setChargeAmount(""); setNotice("Charge added");
  }
  function clearQuote() {
    setCustomer(""); setContact(""); setItems([]); setCharges([]);
    setCategory("PPR"); setSection(""); setType(""); setCompany(""); setSize(""); setProductName(""); setQuantity(1);
    setChargeLabel("Labour"); setChargeAmount("");
  }
  function downloadPdf(bytes: Uint8Array, name: string) {
    const blob = new Blob([new Uint8Array(bytes)], { type: "application/pdf" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url; link.download = name; document.body.appendChild(link); link.click(); link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 60000);
  }
  async function generatePdf() {
    if (!customer.trim() || items.length === 0 || saving) return;
    const saved: SavedQuote = { id: crypto.randomUUID(), customer: customer.trim(), contact, items, charges, savedAt: new Date().toISOString() };
    setSaving(true);
    try {
      const bytes = await makeQuotePdf(saved);
      await saveQuote(saved);
      setHistory((current) => [saved, ...current]);
      downloadPdf(bytes, `quotation-${saved.id.slice(0, 8)}.pdf`);
      clearQuote();
      setTab("history");
      window.scrollTo({ top: 0, behavior: "smooth" });
      setNotice("PDF downloaded and quotation saved to History");
    } catch (error) { setNotice(`Could not save this quotation: ${error instanceof Error ? error.message : "Please try again."}`); }
    finally { setSaving(false); }
  }
  async function downloadSavedPdf(saved: SavedQuote) {
    try { downloadPdf(await makeQuotePdf(saved), `quotation-${saved.id.slice(0, 8)}.pdf`); }
    catch { setNotice("Could not download this PDF."); }
  }
  function copyQuote(saved: SavedQuote) {
    setCustomer(saved.customer); setContact(saved.contact);
    setItems(saved.items.map((item) => ({ ...item, id: crypto.randomUUID() })));
    setCharges(saved.charges.map((charge) => ({ ...charge, id: crypto.randomUUID() })));
    setTab("quote"); window.scrollTo({ top: 0, behavior: "smooth" });
    setNotice("Copied into a new quotation");
  }
  async function updatePrice(id: string) {
    const priceKobo = parseNaira(priceDraft);
    if (priceKobo === null || priceKobo <= 0 || saving) return;
    setSaving(true);
    try {
      await changeProductPrice(id, priceKobo);
      setCatalog((current) => current.map((product) => product.id === id ? { ...product, priceKobo, status: "Owner entered" } : product));
      setEditingId(""); setNotice("Price updated for everyone");
    } catch (error) { setNotice(error instanceof Error ? error.message : "Could not update price."); }
    finally { setSaving(false); }
  }
  async function saveWizard(answers: WizardAnswers, prices: Record<string, number>) {
    if (saving) return;
    const base = {
      category: answers.group,
      section: answers.group === "General" ? "" : answers.section,
      type: answers.group === "General" ? answers.name : answers.group === "PVC" ? "PVC" : answers.type,
      size: answers.size,
      name: answers.group === "General" ? answers.name : answers.section === "Pipes" ? (answers.group === "PVC" ? "PVC Pipe" : "Pipe") : answers.name,
    };
    setSaving(true);
    try {
      const next = await saveProductVariants(catalog, base, prices);
      setCatalog(next);
      setProductCategory(answers.group);
      setProductMode("choose");
      setNotice("Product saved for everyone");
    } catch (error) { setNotice(error instanceof Error ? error.message : "Could not save product."); }
    finally { setSaving(false); }
  }
  async function removeProduct(key: string, variants: Product[]) {
    if (saving || !window.confirm(`Remove ${variants[0].name} (${variants[0].size})?`)) return;
    setSaving(true);
    try {
      await removeProductVariants(variants.map((product) => product.id));
      setCatalog((current) => current.filter((product) => identity(product) !== key));
      setNotice("Product removed for everyone");
    } catch (error) { setNotice(error instanceof Error ? error.message : "Could not remove product."); }
    finally { setSaving(false); }
  }
  async function handleExcelUpload(file: File | undefined) {
    if (!file || saving) return;
    setUploadFileName(file.name);
    setUploadStatus({ kind: "working", message: "Reading workbook and saving to Supabase…" });
    setSaving(true);
    try {
      const parsed = await parseExcelProducts(file);
      if (parsed.products.length === 0) {
        setUploadStatus({ kind: "error", message: "No product rows were found. Make sure the sheet has a Name (or Pipe) column and at least one row." });
        return;
      }
      const result = await importProducts(catalog, parsed.products);
      setCatalog(result.products);
      const parts = [`Saved ${result.total} variants (${result.added} new, ${result.updated} updated) to Supabase.`];
      if (parsed.missingHeadings.length) {
        parts.push(`Missing headings: ${parsed.missingHeadings.join(", ")} — you can fill those in manually in Products.`);
      }
      if (parsed.skippedRows > 0) {
        parts.push(`${parsed.skippedRows} empty/unnamed ${parsed.skippedRows === 1 ? "row was" : "rows were"} skipped.`);
      }
      const message = parts.join(" ");
      setUploadStatus({ kind: "done", message });
      setNotice(`Imported ${result.total} product variants`);
    } catch (error) {
      setUploadStatus({ kind: "error", message: error instanceof Error ? error.message : "Could not import this Excel file." });
    } finally {
      setSaving(false);
    }
  }
  async function clearSavedQuotes(ids: string[]) {
    if (saving || !ids.length) return;
    setSaving(true);
    try {
      await removeQuotes(ids);
      setHistory((current) => current.filter((quote) => !ids.includes(quote.id)));
      setNotice("Quotation history updated for everyone");
    } catch (error) { setNotice(error instanceof Error ? error.message : "Could not remove quotation."); }
    finally { setSaving(false); }
  }
  const recent = recentIds.map((id) => catalog.find((p) => p.id === id)).filter((p): p is Product => Boolean(p));
  const productsInGroup = catalog.filter((product) => product.category === productCategory);
  const productRows = [...productsInGroup.reduce((map, product) => {
    const key = identity(product);
    map.set(key, [...(map.get(key) || []), product]);
    return map;
  }, new Map<string, Product[]>()).entries()]
    .filter(([, variants]) => [variants[0].name, variants[0].size, variants[0].type].some((value) => value.toLowerCase().includes(productSearch.toLowerCase())))
    .sort((a, b) => a[1][0].name.localeCompare(b[1][0].name, undefined, { numeric: true }));
  function sidebarContent(close: () => void) {
    return <>
      <nav className="grid gap-2" aria-label="Sidebar navigation">
        <button type="button" onClick={() => { setTab("home"); close(); }} className="min-h-12 rounded-xl px-4 text-left text-sm font-bold hover:bg-white/70">New quote</button>
        <button type="button" onClick={() => { setTab("history"); close(); }} className="min-h-12 rounded-xl px-4 text-left text-sm font-bold hover:bg-white/70">History</button>
        <button type="button" onClick={() => { setTab("products"); setProductMode("category"); close(); }} className="min-h-12 rounded-xl px-4 text-left text-sm font-bold hover:bg-white/70">Products</button>
      </nav>
      <p className="mb-3 mt-8 px-4 text-[11px] font-bold uppercase tracking-[.16em] text-[#607f92]">Product categories</p>
      <div className="grid gap-2">{categories.map((value) => <button key={value} type="button" onClick={() => { setProductCategory(value); setTab("products"); setProductMode("choose"); close(); }} className="min-h-12 rounded-xl border border-white/70 bg-white/45 px-4 text-left text-sm font-semibold hover:bg-white/80">{value}</button>)}</div>
      <p className="mb-3 mt-8 px-4 text-[11px] font-bold uppercase tracking-[.16em] text-[#607f92]">Add products</p>
      <div className="grid gap-2"><button type="button" onClick={() => { setTab("products"); setProductMode("wizard"); close(); }} className="min-h-12 rounded-xl px-4 text-left text-sm font-semibold hover:bg-white/70">Add New Product</button><button type="button" onClick={() => { setTab("products"); setProductMode("upload"); close(); }} className="min-h-12 rounded-xl px-4 text-left text-sm font-semibold hover:bg-white/70">Upload price list</button></div>
    </>;
  }

  if (authStatus === "loading") return <main className="grid min-h-screen place-items-center text-sm font-semibold text-[#607d8e]">Connecting to your workspace…</main>;
  if (authStatus === "ready" && !ready) return <main className="grid min-h-screen place-items-center text-sm font-semibold text-[#607d8e]">Loading your draft…</main>;
  if (authStatus === "signed-out") return <SignIn />;
  if (authStatus === "denied") return <main className="grid min-h-screen place-items-center px-4 text-[#193347]"><div className={`${card} max-w-md text-center`}><h1 className="text-xl font-bold">Access not approved</h1><p className="mt-3 text-sm text-[#607d8e]">{authEmail} is not on the approved owner or staff list. Ask the owner to add this email in Supabase.</p><button type="button" onClick={() => void supabase?.auth.signOut()} className="mt-6 min-h-12 rounded-xl bg-[#176b97] px-6 text-sm font-bold text-white">Use another email</button></div></main>;
  if (authStatus === "error") return <main className="grid min-h-screen place-items-center px-4 text-[#193347]"><div className={`${card} max-w-md text-center`}><h1 className="text-xl font-bold">Could not open the workspace</h1><p className="mt-3 break-words text-sm text-[#607d8e]">{authError}</p><button type="button" onClick={() => window.location.reload()} className="mt-6 min-h-12 rounded-xl bg-[#176b97] px-6 text-sm font-bold text-white">Try again</button></div></main>;

  return <div className="min-h-screen text-[#193347]">
    {sidebarOpen && <div className="lg:hidden"><button type="button" aria-label="Close menu" onClick={() => setSidebarOpen(false)} className="fixed inset-0 z-40 bg-[#102b3c]/35" /><aside role="dialog" aria-modal="true" aria-label="Product and quote menu" className="glass-panel fixed inset-y-0 left-0 z-50 w-[min(84vw,320px)] overflow-y-auto p-5"><div className="mb-7 flex items-center justify-between"><strong className="text-lg">Menu</strong><button type="button" aria-label="Close menu" onClick={() => setSidebarOpen(false)} className="grid size-11 place-items-center rounded-xl border border-[#c8dbe5] text-xl">×</button></div>{sidebarContent(() => setSidebarOpen(false))}</aside></div>}
    <aside aria-label="Desktop sidebar" className="glass-panel fixed inset-y-0 left-0 hidden w-64 overflow-y-auto p-5 lg:block"><h2 className="mb-8 px-4 text-base font-bold">Workspace</h2>{sidebarContent(() => {})}</aside>
    <div className="lg:pl-64">
    <header className="sticky top-0 z-30 border-b border-[#e2e9ee] bg-white/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        <div className="flex items-center gap-3"><button type="button" aria-label="Open menu" aria-expanded={sidebarOpen} onClick={() => setSidebarOpen(true)} className="grid size-11 place-items-center rounded-xl border border-[#d4e2e9] text-xl hover:bg-[#eaf3f7] lg:hidden">☰</button><span className="grid size-9 place-items-center rounded-xl bg-[#143e57] text-lg font-bold text-white">Q</span><strong className="text-sm tracking-tight sm:text-base">Quotation Maker</strong></div>
        <div className="flex items-center gap-3"><span className="hidden max-w-40 truncate text-xs text-[#607d8e] sm:block">{authRole} · {authEmail}</span><button type="button" onClick={() => void supabase?.auth.signOut()} className="min-h-10 rounded-xl border border-[#d4e2e9] px-3 text-xs font-bold text-[#47677a]">Sign out</button></div>
      </div>
    </header>
    <main className="mx-auto max-w-6xl px-4 pb-36 pt-7 sm:px-6 lg:pb-14 lg:pt-10">
      <div className="mb-7 lg:mb-9">{tab !== "home" && <p className="mb-2 text-[11px] font-bold uppercase tracking-[.18em] text-[#27759a]">{tab === "quote" ? "New quotation" : tab}</p>}<h1 className="text-[29px] font-bold leading-[1.13] tracking-tight sm:text-4xl">{tab === "home" ? "What would you like to do?" : tab === "quote" ? "Make a quote" : tab === "history" ? "Quotation history" : "Product catalogue"}</h1>{tab !== "home" && <p className="mt-3 max-w-lg text-sm leading-relaxed text-[#677d8c]">{tab === "quote" ? "Choose each product in order. The total updates as you add items." : tab === "history" ? "Find a saved quote or copy it to make a new one." : "Update the products and prices used in quotes."}</p>}</div>
      {tab === "home" && <div className="grid gap-4 sm:grid-cols-2">
        <button type="button" onClick={() => { setTab("quote"); window.scrollTo(0, 0); }} className="flex min-h-44 flex-col justify-between rounded-2xl bg-[#145b7d] p-6 text-left text-white shadow-[0_12px_28px_rgba(20,91,125,.17)]"><span className="text-xs font-bold uppercase tracking-[.15em] text-[#c6e3ef]">Customer quotation</span><span><strong className="block text-2xl">Make a quote</strong><small className="mt-2 block text-sm text-[#d8ebf3]">Choose products and calculate a price</small></span><span className="self-end text-2xl">→</span></button>
        <button type="button" onClick={() => { setTab("products"); setProductMode("wizard"); window.scrollTo(0, 0); }} className="flex min-h-44 flex-col justify-between rounded-2xl border-2 border-[#a9cadb] bg-white p-6 text-left text-[#174d6a] shadow-[0_6px_24px_rgba(29,57,76,.05)]"><span className="text-xs font-bold uppercase tracking-[.15em] text-[#688fa3]">Price list</span><span><strong className="block text-2xl">Add New Product</strong><small className="mt-2 block text-sm text-[#6e8592]">Answer one question at a time</small></span><span className="self-end text-2xl">→</span></button>
      </div>}
      <div className={`${tab === "quote" ? "grid" : "hidden"} gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(340px,.82fr)] lg:items-start`}>
        <div className="space-y-6">
          <section aria-labelledby="items-heading">
            <div className="mb-4 flex items-end justify-between"><div><p className="mb-1 text-[11px] font-bold uppercase tracking-[.15em] text-[#27759a]">Choose products</p><h2 id="items-heading" className="text-xl font-bold">Select a product</h2></div><span className="text-xs text-[#7a8e9b]">{items.length} {items.length === 1 ? "item" : "items"}</span></div>
            <div className={card}>
              {recent.length > 0 && <div className="mb-6"><p className={label}>Recently used</p><div className="mt-3 flex gap-2 overflow-x-auto pb-1">{recent.map((p) => <button key={p.id} type="button" onClick={() => { setCategory(p.category); setSection(p.section || ""); setType(p.type); setSize(p.size); setProductName(p.name); setCompany(p.company); }} className="min-h-11 shrink-0 rounded-full border border-[#b9d4e3] bg-[#f0f8fb] px-4 text-xs font-semibold text-[#205e7d]">{p.name} · {p.size}</button>)}</div></div>}
              <p className={label}>Choose a category</p>
              <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4" role="group" aria-label="Product category">{categories.map((value) => <button key={value} type="button" aria-pressed={category === value} onClick={() => changeCategory(value)} className={`min-h-14 rounded-xl border px-3 text-left text-sm font-semibold ${category === value ? "border-[#1c6e99] bg-[#eaf5fa] text-[#175a7e]" : "border-[#e1e8ed] text-[#617787]"}`}>{value}</button>)}</div>
              <div className="mt-6 grid gap-5 sm:grid-cols-2">
                {category !== "General" && <label className={label}>Pipes or fittings<select className={field} value={section} onChange={(e) => { setSection(e.target.value); setType(""); setSize(""); setProductName(""); setCompany(""); }}><option value="">Select one</option>{unique(categoryProducts.map((p) => p.section || "")).filter(Boolean).map((value) => <option key={value}>{value}</option>)}</select></label>}
                {category === "PPR" && <label className={label}>Type<select className={field} value={type} disabled={!section} onChange={(e) => { setType(e.target.value); setSize(""); setProductName(""); setCompany(""); }}><option value="">Select a type</option>{unique(sectionProducts.map((p) => p.type)).map((value) => <option key={value}>{value}</option>)}</select></label>}
                {category === "General" && <label className={label}>Product name<select className={field} value={productName} onChange={(e) => { setProductName(e.target.value); setType(""); setSize(""); setCompany(""); }}><option value="">Select a product</option>{unique(categoryProducts.map((p) => p.name)).sort().map((value) => <option key={value}>{value}</option>)}</select></label>}
                <label className={label}>Size<select className={field} value={size} disabled={category === "General" ? !productName : !section || (category === "PPR" && !type)} onChange={(e) => { const next = e.target.value; setSize(next); setProductName(section === "Pipes" ? (category === "PVC" ? "PVC Pipe" : "Pipe") : category === "General" ? productName : ""); setCompany(""); }}><option value="">Select a size</option>{unique(typeProducts.filter((p) => category !== "General" || p.name === productName).map((p) => p.size)).sort((a, b) => a.localeCompare(b, undefined, { numeric: true })).map((value) => <option key={value}>{value}</option>)}</select></label>
                {category !== "General" && section === "Fittings" && <label className={label}>Product name<select className={field} value={productName} disabled={!size} onChange={(e) => { setProductName(e.target.value); setCompany(""); }}><option value="">Select a product</option>{unique(sizeProducts.map((p) => p.name)).sort().map((value) => <option key={value}>{value}</option>)}</select></label>}
                <label className={label}>Price option<select className={field} value={company} disabled={!productName || !size} onChange={(e) => setCompany(e.target.value)}><option value="">Select a price</option>{unique(nameProducts.map((p) => p.company)).filter((value) => value !== "Unpriced").map((value) => <option key={value}>{value}</option>)}</select></label>
                <div><p className={label}>Quantity</p><div className="mt-2 flex h-13 items-center justify-between rounded-xl border border-[#dbe4ea] px-2"><button type="button" aria-label="Decrease quantity" disabled={quantity <= 1} onClick={() => setQuantity((n) => Math.max(1, n - 1))} className="grid size-10 place-items-center text-xl text-[#325b75] disabled:text-[#bcc8d0]">−</button><span className="font-bold tabular-nums">{quantity}</span><button type="button" aria-label="Increase quantity" onClick={() => setQuantity((n) => n + 1)} className="grid size-10 place-items-center text-xl text-[#325b75]">+</button></div></div>
              </div>
              <div className="mt-6 flex min-h-16 items-center justify-between gap-3 rounded-xl bg-[#f1f6f8] px-4 py-3"><div><p className="text-xs text-[#6c8290]">Selected price</p><strong className="mt-1 block text-lg tabular-nums">{selected ? selected.priceKobo > 0 ? money(selected.priceKobo * quantity) : "Price needed" : "—"}</strong></div><span className="text-right text-xs text-[#778b98]">{selected ? selected.priceKobo > 0 ? `${money(selected.priceKobo)} each` : "Set a price in Products" : "Choose type, company and size"}</span></div>
              <button type="button" onClick={addItem} disabled={!selected || selected.priceKobo <= 0 || !Number.isSafeInteger(quantity) || quantity < 1} className="mt-4 min-h-13 w-full rounded-xl bg-[#176b97] px-4 text-sm font-bold text-white disabled:bg-[#a9bdc9]">Add item to quote&nbsp; +</button>
            </div>
            <div className={`${card} mt-5`}><div className="flex justify-between gap-3"><h3 className="font-bold">Items in this quote</h3><strong className="text-sm tabular-nums text-[#176b97]">{money(materialsTotal)}</strong></div>{items.length ? <div className="mt-2">{items.map((item) => <div key={item.id} className="border-b border-[#edf1f4] py-4 last:border-0"><div className="flex justify-between gap-3"><div className="min-w-0"><strong className="block text-sm">{item.product.name}</strong><p className="mt-1 text-xs text-[#718594]">{item.product.type} · {item.product.size} · {item.product.company}</p></div><strong className="shrink-0 text-sm tabular-nums">{money(item.product.priceKobo * item.quantity)}</strong></div><div className="mt-3 flex items-center justify-between"><div className="flex h-10 items-center rounded-lg border border-[#dbe4ea]"><button type="button" aria-label={`Decrease ${item.product.name} quantity`} disabled={item.quantity <= 1} onClick={() => updateQuantity(item.id, item.quantity - 1)} className="w-10 text-lg disabled:text-[#b7c5cf]">−</button><span className="min-w-8 text-center text-sm font-semibold">{item.quantity}</span><button type="button" aria-label={`Increase ${item.product.name} quantity`} onClick={() => updateQuantity(item.id, item.quantity + 1)} className="w-10 text-lg">+</button></div><button type="button" onClick={() => setItems((current) => current.filter((entry) => entry.id !== item.id))} className="min-h-10 px-2 text-xs font-semibold text-[#a04444]">Remove</button></div></div>)}</div> : <p className="mt-5 rounded-xl bg-[#f7f9fa] px-4 py-6 text-center text-sm text-[#8395a0]">Your selected materials will appear here.</p>}<div className="mt-4 border-t border-[#e5edf1] pt-4">{categories.filter((value) => items.some((item) => item.product.category === value)).map((value) => <div key={value} className="flex justify-between py-1 text-sm text-[#526d7d]"><span>{value}</span><strong className="tabular-nums">{money(items.filter((item) => item.product.category === value).reduce((sum, item) => sum + item.product.priceKobo * item.quantity, 0))}</strong></div>)}<div className="mt-2 flex justify-between border-t border-[#e5edf1] pt-3 text-sm font-bold"><span>Grand total</span><span className="tabular-nums text-[#176b97]">{money(total)}</span></div></div></div>
          </section>
          <section aria-labelledby="customer-heading">
            <div className="mb-4"><p className="mb-1 text-[11px] font-bold uppercase tracking-[.15em] text-[#27759a]">Quote details</p><h2 id="customer-heading" className="text-xl font-bold">Customer & charges</h2></div>
            <div className={card}><h3 className="font-bold">Customer details</h3><p className="mt-1 text-xs text-[#788d9b]">Add the name that should appear on the quote.</p><div className="mt-5 grid gap-5 sm:grid-cols-2"><label className={label}>Customer name<input className={field} value={customer} onChange={(e) => setCustomer(e.target.value)} placeholder="Name or business" /></label><label className={label}>Phone or email <span className="font-normal text-[#90a0aa]">(optional)</span><input className={field} value={contact} onChange={(e) => setContact(e.target.value)} placeholder="Contact detail" /></label></div></div>
            <div className={`${card} mt-5`}><h3 className="font-bold">Additional charges</h3><p className="mt-1 text-xs leading-relaxed text-[#788d9b]">Labour, service, carriage, or another charge. Leave empty when none applies.</p><div className="mt-5 grid gap-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end"><label className={label}>Charge name<input className={field} list="charge-options" value={chargeLabel} onChange={(e) => setChargeLabel(e.target.value)} placeholder="e.g. Labour" /><datalist id="charge-options"><option value="Labour" /><option value="Service charge" /><option value="Carriage" /></datalist></label><label className={label}>Amount (₦)<input className={field} inputMode="decimal" value={chargeAmount} onChange={(e) => setChargeAmount(e.target.value)} placeholder="0.00" /></label><button type="button" onClick={addCharge} disabled={!chargeLabel.trim() || !parseNaira(chargeAmount)} className="min-h-13 rounded-xl border border-[#176b97] px-5 text-sm font-bold text-[#176b97] disabled:border-[#dbe4ea] disabled:text-[#a0b0bc]">Add charge</button></div>{charges.length > 0 && <div className="mt-5 border-t border-[#edf1f4] pt-2">{charges.map((charge) => <div key={charge.id} className="flex min-h-12 items-center justify-between gap-3 text-sm"><span>{charge.label}</span><span className="flex items-center gap-3"><strong className="tabular-nums">{money(charge.amountKobo)}</strong><button type="button" aria-label={`Remove ${charge.label}`} onClick={() => setCharges((current) => current.filter((entry) => entry.id !== charge.id))} className="min-h-10 px-2 text-xs font-semibold text-[#a04444]">Remove</button></span></div>)}</div>}</div>
          </section>
        </div>
        <section aria-labelledby="review-heading" className="lg:sticky lg:top-24">
          <div className="mb-4"><p className="mb-1 text-[11px] font-bold uppercase tracking-[.15em] text-[#27759a]">Live calculation</p><h2 id="review-heading" className="text-xl font-bold">Your quote</h2></div>
          <div className="overflow-hidden rounded-2xl border border-[#e2e9ee] bg-white shadow-[0_6px_24px_rgba(29,57,76,0.04)]">
            <div className="border-b border-[#edf1f4] bg-[#f9fbfc] px-5 py-5 sm:px-6"><p className="text-[11px] font-bold uppercase tracking-[.12em] text-[#8294a0]">Prepared for</p><p className="mt-2 font-bold">{customer.trim() || "Customer name not added"}</p>{contact.trim() && <p className="mt-1 text-xs text-[#708593]">{contact}</p>}</div>
            <div className="px-5 py-5 sm:px-6"><div className="flex justify-between"><h3 className="font-bold">Materials</h3><span className="text-xs text-[#8194a0]">{items.length} {items.length === 1 ? "item" : "items"}</span></div>{items.length ? <div className="mt-1">{items.map((item) => <div key={item.id} className="flex justify-between gap-3 border-b border-[#edf1f4] py-3 text-sm last:border-0"><span className="min-w-0"><strong className="block">{item.product.name}</strong><small className="mt-1 block text-[#8294a0]">{item.product.size} · {item.quantity} × {money(item.product.priceKobo)}</small></span><strong className="shrink-0 tabular-nums">{money(item.product.priceKobo * item.quantity)}</strong></div>)}</div> : <p className="mt-5 rounded-xl bg-[#f7f9fa] px-4 py-6 text-center text-sm text-[#8395a0]">Add a material to start your quote.</p>}</div>
            <div className="border-t border-[#edf1f4] px-5 py-5 sm:px-6"><div className="flex justify-between gap-3 text-sm text-[#596f7d]"><span>Materials subtotal</span><span className="tabular-nums">{money(materialsTotal)}</span></div>{charges.map((charge) => <div key={charge.id} className="mt-3 flex justify-between gap-3 text-sm text-[#596f7d]"><span>{charge.label}</span><span className="tabular-nums">{money(charge.amountKobo)}</span></div>)}<div className="mt-5 flex items-baseline justify-between gap-3 border-t border-[#dce5eb] pt-5"><strong>Grand total</strong><strong className="text-2xl tabular-nums tracking-tight text-[#176b97]">{money(total)}</strong></div><p className="mt-2 text-xs text-[#8294a0]">No discount or VAT applied.</p></div>
            <div className="border-t border-[#edf1f4] bg-[#f9fbfc] px-5 py-5 sm:px-6"><button type="button" onClick={generatePdf} disabled={!customer.trim() || items.length === 0 || saving} className="min-h-13 w-full rounded-xl bg-[#176b97] text-sm font-bold text-white disabled:bg-[#a9bdc9]">Generate PDF</button><button type="button" onClick={() => { if (window.confirm("Clear every field in this draft?")) clearQuote(); }} className="mt-2 min-h-11 w-full text-sm font-semibold text-[#a04444]">Clear this quote</button><p className="mt-2 text-center text-xs text-[#8294a0]">The PDF uses the Crystal Water letterhead. Generation saves to History and starts a blank quote.</p></div>
          </div><p className="mt-4 text-center text-xs text-[#8a9ba5]">Draft saves on this device. Products and history sync when connected.</p>
        </section>
      </div>
      {tab === "history" && <section className="mx-auto max-w-3xl">
        <label className={label}>Find a quotation<input className={field} value={historySearch} onChange={(e) => setHistorySearch(e.target.value)} placeholder="Search by customer name" /></label>
        {history.length > 0 && <button type="button" onClick={() => { if (window.confirm("Clear all shared quotations?")) void clearSavedQuotes(history.map((quote) => quote.id)); }} className="mt-4 min-h-11 text-sm font-semibold text-[#a04444]">Clear all history</button>}
        <div className="mt-5 space-y-3">{history.filter((quote) => quote.customer.toLowerCase().includes(historySearch.toLowerCase())).map((quote) => <article key={quote.id} className={card}><div className="flex items-start justify-between gap-3"><div><h2 className="font-bold">{quote.customer}</h2><p className="mt-1 text-xs text-[#8294a0]">{new Date(quote.savedAt).toLocaleDateString("en-NG")} · {quote.items.length} items</p></div><strong className="text-sm tabular-nums text-[#176b97]">{money(quote.items.reduce((sum, item) => sum + item.product.priceKobo * item.quantity, 0) + quote.charges.reduce((sum, charge) => sum + charge.amountKobo, 0))}</strong></div><div className="mt-4 flex flex-wrap gap-2"><button type="button" onClick={() => downloadSavedPdf(quote)} className="min-h-11 rounded-xl bg-[#176b97] px-4 text-sm font-bold text-white">Download PDF</button><button type="button" onClick={() => copyQuote(quote)} className="min-h-11 rounded-xl border border-[#b9d4e3] px-4 text-sm font-bold text-[#176b97]">Copy to new quote</button><button type="button" onClick={() => { if (window.confirm(`Clear the saved quote for ${quote.customer}?`)) void clearSavedQuotes([quote.id]); }} className="min-h-11 px-3 text-sm font-semibold text-[#a04444]">Clear</button></div></article>)}{history.length === 0 && <p className={`${card} text-center text-sm text-[#8294a0]`}>Saved quotations will appear here.</p>}</div>
      </section>}
      {tab === "products" && <section className="mx-auto max-w-4xl">
        {productMode === "wizard" && <ProductWizard catalog={catalog} onSave={saveWizard} onCancel={() => setProductMode("category")} />}
        {productMode === "category" && <>
          <button type="button" onClick={() => setProductMode("wizard")} className="mb-6 min-h-13 rounded-xl bg-[#176b97] px-6 text-sm font-bold text-white">+ Add New Product</button>
          <h2 className="mb-4 text-lg font-bold">Browse the price list</h2>
          <div className="grid gap-3 sm:grid-cols-3">{categories.map((value) => <button key={value} type="button" onClick={() => { setProductCategory(value); setProductSearch(""); setProductMode("choose"); }} className="glass-panel flex min-h-32 flex-col justify-between rounded-2xl p-5 text-left transition hover:-translate-y-0.5 hover:bg-white/90 active:scale-[.98] motion-reduce:transform-none"><strong className="text-xl">{value}</strong><span className="flex items-center justify-between text-sm text-[#607d8e]">{new Set(catalog.filter((product) => product.category === value).map(identity)).size} products <span aria-hidden="true">→</span></span></button>)}</div>
        </>}
        {productMode === "upload" && <div className={card}>
          <button type="button" onClick={() => setProductMode("category")} className="mb-4 min-h-10 text-sm font-semibold text-[#176b97]">← Back to products</button>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-xl font-bold">Upload a price list</h2>
              <p className="mt-2 text-sm text-[#607d8e]">Upload an Excel file (.xlsx, .xls, or .csv) to add or update products directly in Supabase. Any missing headings will be left blank or unpriced so you can add them manually later.</p>
            </div>
            <button type="button" onClick={downloadExcelTemplate} className="min-h-11 rounded-xl border border-[#176b97] px-4 text-xs font-bold text-[#176b97] hover:bg-[#eaf5fa]">Download Excel template</button>
          </div>
          <div className="mt-4 rounded-xl bg-[#f1f6f8] px-4 py-3 text-xs text-[#47677a]">
            <p className="font-bold text-[#193347]">Expected headings</p>
            <p className="mt-1 leading-relaxed">{EXCEL_TEMPLATE_HEADERS.join(" · ")}</p>
            <p className="mt-1 text-[#607d8e]">Multi-brand price columns (Formul, Sanica, China, Top Choice Nigeria Long, Top Choice Nigeria Short, Nigeria, Foreign) are also supported automatically.</p>
          </div>
          <label className="mt-5 block cursor-pointer rounded-xl border-2 border-dashed border-[#b8d3e0] bg-white/55 p-5 text-sm font-semibold text-[#176b97]">
            {uploadStatus.kind === "working" ? "Uploading to Supabase…" : "Select Excel file to import"}
            <input type="file" accept=".xlsx,.xls,.csv" disabled={saving} onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ""; void handleExcelUpload(file); }} className="mt-3 block w-full text-xs" />
          </label>
          {uploadFileName && <p className="mt-3 text-xs text-[#607d8e]">File: {uploadFileName}</p>}
          {uploadStatus.kind === "working" && <p role="status" className="mt-3 rounded-xl bg-[#eaf5fa] px-4 py-3 text-sm text-[#175a7e]">{uploadStatus.message}</p>}
          {uploadStatus.kind === "done" && <p role="status" className="mt-3 rounded-xl bg-[#e9f5ed] px-4 py-3 text-sm text-[#286143]">{uploadStatus.message}</p>}
          {uploadStatus.kind === "error" && <p role="alert" className="mt-3 rounded-xl bg-[#fdf0ee] px-4 py-3 text-sm text-[#a04444]">{uploadStatus.message}</p>}
        </div>}
        {productMode === "choose" && <>
          <button type="button" onClick={() => setProductMode("category")} className="mb-4 min-h-11 rounded-xl px-2 text-sm font-semibold text-[#176b97] hover:bg-white/70">← All groups</button>
          <div className="mb-5 flex items-center justify-between gap-3"><h2 className="text-xl font-bold">{productCategory} products</h2><button type="button" onClick={() => setProductMode("wizard")} className="min-h-11 rounded-xl bg-[#176b97] px-4 text-sm font-bold text-white">+ Add New Product</button></div>
          <label className={label}>Find a product<input className={field} value={productSearch} onChange={(e) => setProductSearch(e.target.value)} placeholder="Search name, type or size" /></label>
          <div className="mt-5 grid gap-3">{productRows.map(([key, variants]) => { const first = variants[0]; return <article key={key} className={card}><div className="flex items-start justify-between gap-3"><div className="min-w-0"><strong className="block text-sm">{first.name}</strong><p className="mt-1 text-xs text-[#708796]">{first.section ? `${first.section} · ` : ""}{first.type} · {first.size}</p>{first.status === "Placeholder" && <p className="mt-2 text-xs font-semibold text-[#a05e26]">Workbook placeholder prices need updating</p>}</div><button type="button" onClick={() => void removeProduct(key, variants)} className="min-h-11 shrink-0 px-2 text-xs font-bold text-[#a04444]">Remove</button></div><div className="mt-3 grid gap-2">{variants.filter((product) => product.priceKobo > 0).map((product) => <div key={product.id} className="flex items-center justify-between gap-3 border-t border-[#dbe7ed] pt-2 text-sm"><span>{product.company}</span><span className="flex items-center gap-2"><strong className="tabular-nums">{money(product.priceKobo)}</strong><button type="button" onClick={() => { setEditingId(product.id); setPriceDraft(String(product.priceKobo / 100)); }} className="min-h-10 px-2 text-xs font-bold text-[#176b97]">Edit</button></span></div>)}{variants.every((product) => product.priceKobo === 0) && <span className="text-sm text-[#a05e26]">Price needed</span>}</div>{variants.some((product) => product.id === editingId) && <div className="mt-4 flex gap-2"><label className="sr-only" htmlFor="price-edit">New price</label><input id="price-edit" className={`${field} mt-0`} inputMode="decimal" value={priceDraft} onChange={(e) => setPriceDraft(e.target.value)} /><button type="button" onClick={() => updatePrice(editingId)} className="rounded-xl bg-[#176b97] px-4 text-sm font-bold text-white">Save</button></div>}</article>; })}{productRows.length === 0 && <p className={`${card} text-center text-sm text-[#708796]`}>No products found in this group.</p>}</div>
        </>}
      </section>}
      {notice && <div role="status" className="fixed bottom-24 left-1/2 z-40 w-max max-w-[calc(100%-2rem)] -translate-x-1/2 rounded-full bg-[#143e57] px-5 py-3 text-xs font-semibold text-white shadow-lg lg:bottom-6">{notice}</div>}
    </main>
    <div className="fixed inset-x-0 bottom-0 z-30 border-t border-[#dce5eb] bg-white shadow-[0_-8px_28px_rgba(20,52,72,.1)] lg:hidden">{tab === "quote" && <div className="flex items-center justify-between border-b border-[#e8eef2] px-4 py-2"><span className="text-xs text-[#8294a0]">Grand total <strong className="ml-2 text-base tabular-nums text-[#174d6a]">{money(total)}</strong></span><a href="#review-heading" className="rounded-lg bg-[#e8f2f7] px-3 py-2 text-xs font-bold text-[#176b97]">View quote</a></div>}<nav aria-label="Main navigation" className="grid grid-cols-3 px-2 pb-[env(safe-area-inset-bottom)]">{[["home", "New quote"], ["history", "History"], ["products", "Products"]].map(([value, name]) => <button key={value} type="button" onClick={() => { setTab(value as "home" | "history" | "products"); window.scrollTo(0, 0); }} aria-current={(value === "home" ? tab === "home" || tab === "quote" : tab === value) ? "page" : undefined} className={`min-h-16 border-t-2 text-xs font-bold ${(value === "home" ? tab === "home" || tab === "quote" : tab === value) ? "border-[#176b97] text-[#176b97]" : "border-transparent text-[#8294a0]"}`}>{name}</button>)}</nav></div>
    </div>
  </div>;
}
