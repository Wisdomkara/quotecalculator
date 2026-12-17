"use client";

import { useEffect, useState } from "react";
import { makeQuotePdf } from "@/lib/quote-pdf";

type Product = { id: string; category: string; name: string; type: string; company: string; size: string; priceKobo: number };
type Item = { id: string; product: Product; quantity: number };
type Charge = { id: string; label: string; amountKobo: number };
type SavedQuote = { id: string; customer: string; contact: string; items: Item[]; charges: Charge[]; savedAt: string };

const demoProducts: Product[] = [
  { id: "1", category: "Pipes", name: "PVC pipe", type: "PVC", company: "Unspecified", size: "4 in", priceKobo: 800000 },
  { id: "2", category: "Pipes", name: "PVC pipe", type: "PVC", company: "Unspecified", size: "2 in", priceKobo: 400000 },
  { id: "3", category: "Pipes", name: "Pressure pipe", type: "Pressure", company: "Unspecified", size: "½ in", priceKobo: 400000 },
  { id: "4", category: "Pipes", name: "PPR pipe", type: "PPR", company: "Unspecified", size: "1¼ in", priceKobo: 1500000 },
  { id: "5", category: "Pipes", name: "UPVC pipe over length", type: "UPVC", company: "Topchoice Niger", size: "4 in", priceKobo: 2400000 },
  { id: "6", category: "Fittings", name: "PVC bend", type: "PVC bend", company: "Unspecified", size: "4 in", priceKobo: 120000 },
  { id: "7", category: "Fittings", name: "PVC bend", type: "PVC bend", company: "Unspecified", size: "2 in", priceKobo: 70000 },
  { id: "8", category: "Fittings", name: "PPR elbow", type: "PPR elbow", company: "Unspecified", size: "1¼ in", priceKobo: 160000 },
  { id: "9", category: "Fittings", name: "Pressure elbow", type: "Pressure elbow", company: "Unspecified", size: "½ in", priceKobo: 10000 },
  { id: "10", category: "General", name: "Thread tape", type: "Thread tape", company: "Unspecified", size: "Standard", priceKobo: 60000 },
  { id: "11", category: "General", name: "Water closet", type: "Water closet", company: "Unspecified", size: "Standard", priceKobo: 7000000 },
  { id: "12", category: "General", name: "Pan connector", type: "Pan connector", company: "Unspecified", size: "Standard", priceKobo: 500000 },
];
const categories = ["Pipes", "Fittings", "General"];
const generalNames = [
  "Cement glue", "Nails", "Water closet", "Wood", "PVC board", "Electrical pipes",
  "Electrical wire", "Water treatment plant", "Water filters", "Filtration module",
  "Submersible water pump", "Surface pump", "Sewage pump", "Silicon", "Taps",
  "Shower mixers", "Standing shower", "Bath tubs", "Cabinet basin", "Conduit shower",
  "Conceal water closet", "Conceal basin tap", "Shower rose", "Shower pole",
  "Angle valve", "Pan connector", "Flexible connector", "Thread tape",
];
function completeCatalog(source: Product[]): Product[] {
  const migrated = source.map((product) => product.category === "Supplies" || product.category === "Installation"
    ? { ...product, category: "General", type: product.name }
    : product);
  const existing = new Set(migrated.filter((product) => product.category === "General").map((product) => product.name.toLowerCase()));
  return [...migrated, ...generalNames.filter((name) => !existing.has(name.toLowerCase())).map((name) => ({
    id: `general-${name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
    category: "General", name, type: name, company: "Unspecified", size: "Standard", priceKobo: 0,
  }))];
}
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
  const [productMode, setProductMode] = useState<"category" | "choose" | "manual" | "upload">("category");
  const [afterCategory, setAfterCategory] = useState<"choose" | "manual" | "upload">("choose");
  const [productCategory, setProductCategory] = useState("Pipes");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [catalog, setCatalog] = useState<Product[]>(() => completeCatalog(demoProducts));
  const [recentIds, setRecentIds] = useState<string[]>([]);
  const [history, setHistory] = useState<SavedQuote[]>([]);
  const [historySearch, setHistorySearch] = useState("");
  const [editingId, setEditingId] = useState("");
  const [priceDraft, setPriceDraft] = useState("");
  const [uploadFileName, setUploadFileName] = useState("");
  const [newProduct, setNewProduct] = useState({ category: "Pipes", name: "", type: "", company: "Unspecified", size: "", price: "" });
  const [ready, setReady] = useState(false);
  const [category, setCategory] = useState("Pipes");
  const [type, setType] = useState("");
  const [company, setCompany] = useState("");
  const [size, setSize] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [items, setItems] = useState<Item[]>([]);
  const [charges, setCharges] = useState<Charge[]>([]);
  const [chargeLabel, setChargeLabel] = useState("Labour");
  const [chargeAmount, setChargeAmount] = useState("");
  const [customer, setCustomer] = useState("");
  const [contact, setContact] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const stored = localStorage.getItem("quotation-maker-preview-v1");
        if (stored) {
          const data = JSON.parse(stored);
          if (Array.isArray(data.catalog)) setCatalog(data.catalogVersion === 2 ? data.catalog : completeCatalog(data.catalog));
          if (Array.isArray(data.recentIds)) setRecentIds(data.recentIds);
          if (Array.isArray(data.history)) setHistory(data.history);
          if (data.draft) {
            setCustomer(data.draft.customer || "");
            setContact(data.draft.contact || "");
            setItems(Array.isArray(data.draft.items) ? data.draft.items : []);
            setCharges(Array.isArray(data.draft.charges) ? data.draft.charges : []);
          }
        }
      } catch { /* A damaged local preview starts with demo data. */ }
      setReady(true);
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);
  useEffect(() => {
    if (!ready) return;
    try {
      localStorage.setItem("quotation-maker-preview-v1", JSON.stringify({
        catalogVersion: 2, catalog, recentIds, history, draft: { customer, contact, items, charges },
      }));
    } catch { window.setTimeout(() => setNotice("Device storage is full; this draft was not saved."), 0); }
  }, [ready, catalog, recentIds, history, customer, contact, items, charges]);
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
  const typeProducts = categoryProducts.filter((p) => !type || p.type === type);
  const companyProducts = typeProducts.filter((p) => !company || p.company === company);
  const selected = type && company && size ? companyProducts.find((p) => p.size === size) : undefined;
  const materialsTotal = items.reduce((sum, item) => sum + item.product.priceKobo * item.quantity, 0);
  const total = materialsTotal + charges.reduce((sum, charge) => sum + charge.amountKobo, 0);
  function changeCategory(next: string) {
    setCategory(next); setType(""); setCompany(""); setSize("");
  }
  function addItem() {
    if (!selected || selected.priceKobo <= 0 || !Number.isSafeInteger(quantity) || quantity < 1) return;
    setItems((current) => [...current, { id: crypto.randomUUID(), product: selected, quantity }]);
    setRecentIds((current) => [selected.id, ...current.filter((id) => id !== selected.id)].slice(0, 5));
    setNotice(`${selected.name} added`);
    setType(""); setCompany(""); setSize(""); setQuantity(1);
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
    setCategory("Pipes"); setType(""); setCompany(""); setSize(""); setQuantity(1);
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
    if (!customer.trim() || items.length === 0) return;
    const saved: SavedQuote = { id: crypto.randomUUID(), customer: customer.trim(), contact, items, charges, savedAt: new Date().toISOString() };
    try {
      downloadPdf(await makeQuotePdf(saved), `quotation-${saved.id.slice(0, 8)}.pdf`);
      setHistory((current) => [saved, ...current]);
      clearQuote();
      setTab("history");
      window.scrollTo({ top: 0, behavior: "smooth" });
      setNotice("PDF downloaded and quotation saved to History");
    } catch { setNotice("Could not generate PDF. Your draft is still here."); }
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
  function updatePrice(id: string) {
    const priceKobo = parseNaira(priceDraft);
    if (priceKobo === null || priceKobo <= 0) return;
    setCatalog((current) => current.map((product) => product.id === id ? { ...product, priceKobo } : product));
    setEditingId(""); setNotice("Price updated");
  }
  function addProduct() {
    const priceKobo = parseNaira(newProduct.price);
    if (!newProduct.name.trim() || !newProduct.type.trim() || !newProduct.company.trim() || !newProduct.size.trim() || priceKobo === null || priceKobo <= 0) return;
    setCatalog((current) => [...current, { id: crypto.randomUUID(), category: productCategory, name: newProduct.name.trim(), type: newProduct.type.trim(), company: newProduct.company.trim(), size: newProduct.size.trim(), priceKobo }]);
    setNewProduct({ category: productCategory, name: "", type: "", company: "Unspecified", size: "", price: "" });
    setNotice("Product added");
  }
  const recent = recentIds.map((id) => catalog.find((p) => p.id === id)).filter((p): p is Product => Boolean(p));
  function sidebarContent(close: () => void) {
    return <>
      <nav className="grid gap-2" aria-label="Sidebar navigation">
        <button type="button" onClick={() => { setTab("home"); close(); }} className="min-h-12 rounded-xl px-4 text-left text-sm font-bold hover:bg-white/70">New quote</button>
        <button type="button" onClick={() => { setTab("history"); close(); }} className="min-h-12 rounded-xl px-4 text-left text-sm font-bold hover:bg-white/70">History</button>
        <button type="button" onClick={() => { setTab("products"); setAfterCategory("choose"); setProductMode("category"); close(); }} className="min-h-12 rounded-xl px-4 text-left text-sm font-bold hover:bg-white/70">Products</button>
      </nav>
      <p className="mb-3 mt-8 px-4 text-[11px] font-bold uppercase tracking-[.16em] text-[#607f92]">Product categories</p>
      <div className="grid gap-2">{categories.map((value) => <button key={value} type="button" onClick={() => { setProductCategory(value); setTab("products"); setProductMode("choose"); close(); }} className="min-h-12 rounded-xl border border-white/70 bg-white/45 px-4 text-left text-sm font-semibold hover:bg-white/80">{value}</button>)}</div>
      <p className="mb-3 mt-8 px-4 text-[11px] font-bold uppercase tracking-[.16em] text-[#607f92]">Add products</p>
      <div className="grid gap-2"><button type="button" onClick={() => { setTab("products"); setAfterCategory("manual"); setProductMode("category"); close(); }} className="min-h-12 rounded-xl px-4 text-left text-sm font-semibold hover:bg-white/70">Add manually</button><button type="button" onClick={() => { setTab("products"); setAfterCategory("upload"); setProductMode("category"); close(); }} className="min-h-12 rounded-xl px-4 text-left text-sm font-semibold hover:bg-white/70">Upload price list</button></div>
    </>;
  }

  return <div className="min-h-screen text-[#193347]">
    {sidebarOpen && <div className="lg:hidden"><button type="button" aria-label="Close menu" onClick={() => setSidebarOpen(false)} className="fixed inset-0 z-40 bg-[#102b3c]/35" /><aside role="dialog" aria-modal="true" aria-label="Product and quote menu" className="glass-panel fixed inset-y-0 left-0 z-50 w-[min(84vw,320px)] overflow-y-auto p-5"><div className="mb-7 flex items-center justify-between"><strong className="text-lg">Menu</strong><button type="button" aria-label="Close menu" onClick={() => setSidebarOpen(false)} className="grid size-11 place-items-center rounded-xl border border-[#c8dbe5] text-xl">×</button></div>{sidebarContent(() => setSidebarOpen(false))}</aside></div>}
    <aside aria-label="Desktop sidebar" className="glass-panel fixed inset-y-0 left-0 hidden w-64 overflow-y-auto p-5 lg:block"><h2 className="mb-8 px-4 text-base font-bold">Workspace</h2>{sidebarContent(() => {})}</aside>
    <div className="lg:pl-64">
    <header className="sticky top-0 z-30 border-b border-[#e2e9ee] bg-white/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        <div className="flex items-center gap-3"><button type="button" aria-label="Open menu" aria-expanded={sidebarOpen} onClick={() => setSidebarOpen(true)} className="grid size-11 place-items-center rounded-xl border border-[#d4e2e9] text-xl hover:bg-[#eaf3f7] lg:hidden">☰</button><span className="grid size-9 place-items-center rounded-xl bg-[#143e57] text-lg font-bold text-white">Q</span><strong className="text-sm tracking-tight sm:text-base">Quotation Maker</strong></div>
      </div>
    </header>
    <main className="mx-auto max-w-6xl px-4 pb-36 pt-7 sm:px-6 lg:pb-14 lg:pt-10">
      <div className="mb-7 lg:mb-9">{tab !== "home" && <p className="mb-2 text-[11px] font-bold uppercase tracking-[.18em] text-[#27759a]">{tab === "quote" ? "New quotation" : tab}</p>}<h1 className="text-[29px] font-bold leading-[1.13] tracking-tight sm:text-4xl">{tab === "home" ? "What would you like to do?" : tab === "quote" ? "Make a quote" : tab === "history" ? "Quotation history" : "Product catalogue"}</h1>{tab !== "home" && <p className="mt-3 max-w-lg text-sm leading-relaxed text-[#677d8c]">{tab === "quote" ? "Choose each product in order. The total updates as you add items." : tab === "history" ? "Find a saved quote or copy it to make a new one." : "Update the products and prices used in quotes."}</p>}</div>
      {tab === "home" && <div className="grid gap-4 sm:grid-cols-2">
        <button type="button" onClick={() => { setTab("quote"); window.scrollTo(0, 0); }} className="flex min-h-44 flex-col justify-between rounded-2xl bg-[#145b7d] p-6 text-left text-white shadow-[0_12px_28px_rgba(20,91,125,.17)]"><span className="text-xs font-bold uppercase tracking-[.15em] text-[#c6e3ef]">Customer quotation</span><span><strong className="block text-2xl">Make a quote</strong><small className="mt-2 block text-sm text-[#d8ebf3]">Choose products and calculate a price</small></span><span className="self-end text-2xl">→</span></button>
        <button type="button" onClick={() => { setTab("products"); setAfterCategory("choose"); setProductMode("category"); window.scrollTo(0, 0); }} className="flex min-h-44 flex-col justify-between rounded-2xl border-2 border-[#a9cadb] bg-white p-6 text-left text-[#174d6a] shadow-[0_6px_24px_rgba(29,57,76,.05)]"><span className="text-xs font-bold uppercase tracking-[.15em] text-[#688fa3]">Price list</span><span><strong className="block text-2xl">Add a product</strong><small className="mt-2 block text-sm text-[#6e8592]">Choose a category, then add products</small></span><span className="self-end text-2xl">→</span></button>
      </div>}
      <div className={`${tab === "quote" ? "grid" : "hidden"} gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(340px,.82fr)] lg:items-start`}>
        <div className="space-y-6">
          <section aria-labelledby="items-heading">
            <div className="mb-4 flex items-end justify-between"><div><p className="mb-1 text-[11px] font-bold uppercase tracking-[.15em] text-[#27759a]">Choose products</p><h2 id="items-heading" className="text-xl font-bold">Select a product</h2></div><span className="text-xs text-[#7a8e9b]">{items.length} {items.length === 1 ? "item" : "items"}</span></div>
            <div className={card}>
              {recent.length > 0 && <div className="mb-6"><p className={label}>Recently used</p><div className="mt-3 flex gap-2 overflow-x-auto pb-1">{recent.map((p) => <button key={p.id} type="button" onClick={() => { setCategory(p.category); setType(p.type); setCompany(p.company); setSize(p.size); }} className="min-h-11 shrink-0 rounded-full border border-[#b9d4e3] bg-[#f0f8fb] px-4 text-xs font-semibold text-[#205e7d]">{p.name} · {p.size}</button>)}</div></div>}
              <p className={label}>Choose a category</p>
              <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4" role="group" aria-label="Product category">{categories.map((value) => <button key={value} type="button" aria-pressed={category === value} onClick={() => changeCategory(value)} className={`min-h-14 rounded-xl border px-3 text-left text-sm font-semibold ${category === value ? "border-[#1c6e99] bg-[#eaf5fa] text-[#175a7e]" : "border-[#e1e8ed] text-[#617787]"}`}>{value}</button>)}</div>
              <div className="mt-6 grid gap-5 sm:grid-cols-2">
                <label className={label}>Product type<select className={field} value={type} onChange={(e) => { setType(e.target.value); setCompany(""); setSize(""); }}><option value="">Select a type</option>{unique(categoryProducts.map((p) => p.type)).map((value) => <option key={value}>{value}</option>)}</select></label>
                <label className={label}>Company<select className={field} value={company} disabled={!type} onChange={(e) => { setCompany(e.target.value); setSize(""); }}><option value="">Select a company</option>{unique(typeProducts.map((p) => p.company)).map((value) => <option key={value}>{value}</option>)}</select></label>
                <label className={label}>Size<select className={field} value={size} disabled={!company} onChange={(e) => setSize(e.target.value)}><option value="">Select a size</option>{unique(companyProducts.map((p) => p.size)).map((value) => <option key={value}>{value}</option>)}</select></label>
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
            <div className="border-t border-[#edf1f4] bg-[#f9fbfc] px-5 py-5 sm:px-6"><button type="button" onClick={generatePdf} disabled={!customer.trim() || items.length === 0} className="min-h-13 w-full rounded-xl bg-[#176b97] text-sm font-bold text-white disabled:bg-[#a9bdc9]">Generate PDF</button><button type="button" onClick={() => { if (window.confirm("Clear every field in this draft?")) clearQuote(); }} className="mt-2 min-h-11 w-full text-sm font-semibold text-[#a04444]">Clear this quote</button><p className="mt-2 text-center text-xs text-[#8294a0]">The PDF uses the sample letterhead. Generation saves to History and starts a blank quote.</p></div>
          </div><p className="mt-4 text-center text-xs text-[#8a9ba5]">Draft saves on this device. Product prices are examples.</p>
        </section>
      </div>
      {tab === "history" && <section className="mx-auto max-w-3xl">
        <label className={label}>Find a quotation<input className={field} value={historySearch} onChange={(e) => setHistorySearch(e.target.value)} placeholder="Search by customer name" /></label>
        {history.length > 0 && <button type="button" onClick={() => { if (window.confirm("Clear all saved quotations from this device?")) setHistory([]); }} className="mt-4 min-h-11 text-sm font-semibold text-[#a04444]">Clear all history</button>}
        <div className="mt-5 space-y-3">{history.filter((quote) => quote.customer.toLowerCase().includes(historySearch.toLowerCase())).map((quote) => <article key={quote.id} className={card}><div className="flex items-start justify-between gap-3"><div><h2 className="font-bold">{quote.customer}</h2><p className="mt-1 text-xs text-[#8294a0]">{new Date(quote.savedAt).toLocaleDateString("en-NG")} · {quote.items.length} items</p></div><strong className="text-sm tabular-nums text-[#176b97]">{money(quote.items.reduce((sum, item) => sum + item.product.priceKobo * item.quantity, 0) + quote.charges.reduce((sum, charge) => sum + charge.amountKobo, 0))}</strong></div><div className="mt-4 flex flex-wrap gap-2"><button type="button" onClick={() => downloadSavedPdf(quote)} className="min-h-11 rounded-xl bg-[#176b97] px-4 text-sm font-bold text-white">Download PDF</button><button type="button" onClick={() => copyQuote(quote)} className="min-h-11 rounded-xl border border-[#b9d4e3] px-4 text-sm font-bold text-[#176b97]">Copy to new quote</button><button type="button" onClick={() => { if (window.confirm(`Clear the saved quote for ${quote.customer}?`)) setHistory((current) => current.filter((entry) => entry.id !== quote.id)); }} className="min-h-11 px-3 text-sm font-semibold text-[#a04444]">Clear</button></div></article>)}{history.length === 0 && <p className={`${card} text-center text-sm text-[#8294a0]`}>Saved quotations will appear here.</p>}</div>
      </section>}
      {tab === "products" && <section className="mx-auto max-w-4xl">
        {productMode === "category" && <>
          <h2 className="mb-4 text-lg font-bold">{afterCategory === "manual" ? "Choose a category to add to" : afterCategory === "upload" ? "Choose a category to upload to" : "Choose a category"}</h2>
          <div className="grid gap-3 sm:grid-cols-3">{categories.map((value) => <button key={value} type="button" onClick={() => { setProductCategory(value); setNewProduct((current) => ({ ...current, category: value })); setProductMode(afterCategory); }} className="glass-panel flex min-h-32 flex-col justify-between rounded-2xl p-5 text-left transition hover:-translate-y-0.5 hover:bg-white/90 active:scale-[.98] motion-reduce:transform-none"><strong className="text-xl">{value}</strong><span className="flex items-center justify-between text-sm text-[#607d8e]">{catalog.filter((product) => product.category === value).length} products <span aria-hidden="true">→</span></span></button>)}</div>
        </>}
        {productMode !== "category" && <>
          <button type="button" onClick={() => setProductMode("category")} className="mb-4 min-h-11 rounded-xl px-2 text-sm font-semibold text-[#176b97] hover:bg-white/70">← All categories</button>
          <div className="mb-5 flex items-center justify-between"><div><p className="text-[11px] font-bold uppercase tracking-[.16em] text-[#668ca0]">Selected category</p><h2 className="mt-1 text-xl font-bold">{productCategory}</h2></div><span className="rounded-full bg-white/70 px-3 py-1 text-xs font-semibold text-[#59788a]">{catalog.filter((product) => product.category === productCategory).length} products</span></div>
          {productMode === "choose" && <div className="grid gap-3 sm:grid-cols-2"><button type="button" onClick={() => setProductMode("manual")} className="min-h-28 rounded-2xl bg-[#145b7d] p-5 text-left text-white transition hover:bg-[#0f4d6b] active:scale-[.98]"><strong className="block text-lg">Add manually</strong><span className="mt-2 block text-sm text-[#d8ebf3]">Create a product in {productCategory}</span></button><button type="button" onClick={() => setProductMode("upload")} className="glass-panel min-h-28 rounded-2xl p-5 text-left transition hover:bg-white/90 active:scale-[.98]"><strong className="block text-lg">Upload price list</strong><span className="mt-2 block text-sm text-[#607d8e]">Choose an Excel file for {productCategory}</span></button></div>}
          {productMode === "upload" && <div className={card}><button type="button" onClick={() => setProductMode("choose")} className="mb-4 min-h-10 text-sm font-semibold text-[#176b97]">← Back to options</button><h3 className="text-lg font-bold">Upload to {productCategory}</h3><p className="mt-2 text-sm text-[#607d8e]">Select an Excel file. The import preview will be connected when you provide the sample sheet.</p><label className="mt-5 block rounded-xl border-2 border-dashed border-[#b8d3e0] bg-white/55 p-5 text-sm font-semibold text-[#176b97]">Select Excel file<input type="file" accept=".xlsx,.xls" onChange={(e) => setUploadFileName(e.target.files?.[0]?.name || "")} className="mt-3 block w-full text-xs" /></label>{uploadFileName && <p className="mt-3 text-sm text-[#526d7d]">Selected: {uploadFileName}</p>}</div>}
          {productMode === "manual" && <div className={card}><button type="button" onClick={() => setProductMode("choose")} className="mb-4 min-h-10 text-sm font-semibold text-[#176b97]">← Back to options</button><h3 className="text-lg font-bold">Add to {productCategory}</h3><div className="mt-5 grid gap-4 sm:grid-cols-2"><label className={label}>Product name<input className={field} value={newProduct.name} onChange={(e) => setNewProduct({ ...newProduct, name: e.target.value, type: productCategory === "General" ? e.target.value : newProduct.type })} placeholder="e.g. PVC pipe" /></label><label className={label}>Type<input className={field} value={newProduct.type} onChange={(e) => setNewProduct({ ...newProduct, type: e.target.value })} placeholder="e.g. PVC" /></label><label className={label}>Company<input className={field} value={newProduct.company} onChange={(e) => setNewProduct({ ...newProduct, company: e.target.value })} /></label><label className={label}>Size<input className={field} value={newProduct.size} onChange={(e) => setNewProduct({ ...newProduct, size: e.target.value })} placeholder="e.g. 4 in" /></label><label className={label}>Price (₦)<input className={field} inputMode="decimal" value={newProduct.price} onChange={(e) => setNewProduct({ ...newProduct, price: e.target.value })} placeholder="0.00" /></label></div><button type="button" onClick={addProduct} disabled={!newProduct.name.trim() || !newProduct.type.trim() || !newProduct.company.trim() || !newProduct.size.trim() || !parseNaira(newProduct.price)} className="mt-6 min-h-13 w-full rounded-xl bg-[#176b97] text-sm font-bold text-white disabled:bg-[#a9bdc9]">Save to {productCategory}</button></div>}
          <div className="mt-8"><h3 className="mb-4 text-lg font-bold">{productCategory} products</h3><div className="grid gap-3">{catalog.filter((product) => product.category === productCategory).map((product) => <article key={product.id} className={card}><div className="flex items-start justify-between gap-3"><div className="min-w-0"><strong className="block text-sm">{product.name}</strong><p className="mt-1 text-xs text-[#708796]">{product.type} · {product.company} · {product.size}</p></div><strong className="shrink-0 text-sm tabular-nums">{product.priceKobo > 0 ? money(product.priceKobo) : "Price needed"}</strong></div>{editingId === product.id ? <div className="mt-4 flex gap-2"><label className="sr-only" htmlFor="price-edit">New price</label><input id="price-edit" className={`${field} mt-0`} inputMode="decimal" value={priceDraft} onChange={(e) => setPriceDraft(e.target.value)} /><button type="button" onClick={() => updatePrice(product.id)} className="rounded-xl bg-[#176b97] px-4 text-sm font-bold text-white">Save</button></div> : <div className="mt-3 flex gap-3"><button type="button" onClick={() => { setEditingId(product.id); setPriceDraft(product.priceKobo ? String(product.priceKobo / 100) : ""); }} className="min-h-11 text-xs font-bold text-[#176b97]">{product.priceKobo ? "Change price" : "Set price"}</button><button type="button" onClick={() => { if (window.confirm(`Remove ${product.name} from ${productCategory}?`)) setCatalog((current) => current.filter((entry) => entry.id !== product.id)); }} className="min-h-11 text-xs font-bold text-[#a04444]">Remove</button></div>}</article>)}{catalog.every((product) => product.category !== productCategory) && <p className={`${card} text-center text-sm text-[#708796]`}>This category is empty. Add its first product above.</p>}</div></div>
        </>}
      </section>}
      {notice && <div role="status" className="fixed bottom-24 left-1/2 z-40 w-max max-w-[calc(100%-2rem)] -translate-x-1/2 rounded-full bg-[#143e57] px-5 py-3 text-xs font-semibold text-white shadow-lg lg:bottom-6">{notice}</div>}
    </main>
    <div className="fixed inset-x-0 bottom-0 z-30 border-t border-[#dce5eb] bg-white shadow-[0_-8px_28px_rgba(20,52,72,.1)] lg:hidden">{tab === "quote" && <div className="flex items-center justify-between border-b border-[#e8eef2] px-4 py-2"><span className="text-xs text-[#8294a0]">Grand total <strong className="ml-2 text-base tabular-nums text-[#174d6a]">{money(total)}</strong></span><a href="#review-heading" className="rounded-lg bg-[#e8f2f7] px-3 py-2 text-xs font-bold text-[#176b97]">View quote</a></div>}<nav aria-label="Main navigation" className="grid grid-cols-3 px-2 pb-[env(safe-area-inset-bottom)]">{[["home", "New quote"], ["history", "History"], ["products", "Products"]].map(([value, name]) => <button key={value} type="button" onClick={() => { setTab(value as "home" | "history" | "products"); window.scrollTo(0, 0); }} aria-current={(value === "home" ? tab === "home" || tab === "quote" : tab === value) ? "page" : undefined} className={`min-h-16 border-t-2 text-xs font-bold ${(value === "home" ? tab === "home" || tab === "quote" : tab === value) ? "border-[#176b97] text-[#176b97]" : "border-transparent text-[#8294a0]"}`}>{name}</button>)}</nav></div>
    </div>
  </div>;
}
