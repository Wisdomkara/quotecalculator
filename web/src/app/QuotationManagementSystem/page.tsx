"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { makeQuotePdf } from "@/lib/quote-pdf";
import ProductWizard, { WizardSavePayload } from "../product-wizard";
import { allCategories, compareSizes, formatCompany, formatSize, identity, productGroup, Product } from "@/lib/product";
import { ApprovedRole, AuthSession, changeProductPrice, Charge, formatFallbackReference, generateQuoteReference, getCurrentSession, importProducts, Item, loadSharedData, removeProductVariants, removeQuotes, saveProductVariants, saveQuote, SavedQuote, signOutSession } from "@/lib/shared-data";
import { formatFullDate, quoteFileName, quoteTotals } from "@/lib/quote-share";
import { downloadExcelTemplate, EXCEL_TEMPLATE_HEADERS, ExcelParseResult, parseExcelProducts } from "@/lib/excel-import";
import { clearStoredSession, getStoredSessionToken, isSupabaseConfigured } from "@/lib/supabase";
import SignIn from "../sign-in";
import InstallAppButton from "../install-prompt";
import { ThemeToggle } from "../theme-provider";
import { AiLoader } from "@/components/ui/ai-loader";
import { BorderBeam } from "@/components/ui/border-beam";
import ShareQuoteModal from "@/components/share-quote-modal";
import StaffAccessPanel from "@/components/staff-access-panel";

function todayDateInput() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

const baseCompany = (company: string) =>
  company.startsWith("Top Choice Nigeria ") || company === "Top Choice" || company === "Top-Choice"
    ? "Top-Choice" : company;
const money = (kobo: number) => new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN" }).format(kobo / 100);
const unique = (values: string[]) => [...new Set(values)];
function parseNaira(value: string) {
  if (!/^\d+(?:\.\d{1,2})?$/.test(value)) return null;
  const [naira, kobo = ""] = value.split(".");
  const amount = Number(naira) * 100 + Number(kobo.padEnd(2, "0"));
  return Number.isSafeInteger(amount) ? amount : null;
}

const field = "mt-2 h-12 w-full rounded-xl border border-[#dcd9d0] bg-[#fcfbf9] px-3.5 text-base text-[#16263a] outline-none transition focus:border-[#0f3b6e] focus:bg-white focus:ring-3 focus:ring-[#0f3b6e]/12 disabled:bg-[#f2f1ec] disabled:text-[#98a2ac]";
const label = "block text-xs font-bold uppercase tracking-[.08em] text-[#5c6a78]";
const card = "arch-card rounded-2xl p-4 sm:p-6";

function NavIcon({ kind, className = "size-5" }: { kind: "quote" | "products" | "history" | "upload" | "add" | "staff"; className?: string }) {
  if (kind === "quote") return <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.9"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><polyline points="14 2 14 8 20 8" /><line x1="8" y1="13" x2="16" y2="13" /><line x1="8" y1="17" x2="13" y2="17" /></svg>;
  if (kind === "products") return <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.9"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" /><polyline points="3.27 6.96 12 12.01 20.73 6.96" /><line x1="12" y1="22.08" x2="12" y2="12" /></svg>;
  if (kind === "history") return <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.9"><circle cx="12" cy="12" r="9" /><polyline points="12 7 12 12 15 15" /></svg>;
  if (kind === "upload") return <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.9"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><polyline points="17 8 12 3 7 8" /><line x1="12" y1="3" x2="12" y2="15" /></svg>;
  if (kind === "staff") return <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.9"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M23 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" /></svg>;
  return <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2"><line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" /></svg>;
}

export default function Home() {
  const [tab, setTab] = useState<"home" | "quote" | "history" | "products" | "staff">("home");
  const [productMode, setProductMode] = useState<"category" | "choose" | "wizard" | "upload">("category");
  const [productCategory, setProductCategory] = useState("Pipes");
  const [productSearch, setProductSearch] = useState("");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [catalog, setCatalog] = useState<Product[]>([]);
  const [recentIds, setRecentIds] = useState<string[]>([]);
  const [history, setHistory] = useState<SavedQuote[]>([]);
  const [historySearch, setHistorySearch] = useState("");
  const [editingId, setEditingId] = useState("");
  const [priceDraft, setPriceDraft] = useState("");
  const [uploadFileName, setUploadFileName] = useState("");
  const [uploadPreview, setUploadPreview] = useState<ExcelParseResult | null>(null);
  const [uploadStatus, setUploadStatus] = useState<{ kind: "idle" | "working" | "done" | "error"; message: string }>({ kind: "idle", message: "" });
  const [ready, setReady] = useState(false);
  const [authStatus, setAuthStatus] = useState<"loading" | "signed-out" | "denied" | "ready" | "error">(isSupabaseConfigured ? "loading" : "error");
  const [authEmail, setAuthEmail] = useState("");
  const [authRole, setAuthRole] = useState<ApprovedRole | null>(null);
  const [authUserId, setAuthUserId] = useState("");
  const [authError, setAuthError] = useState(isSupabaseConfigured ? "" : "Supabase settings are missing for this deployment.");
  const [saving, setSaving] = useState(false);
  const [quoteGroup, setQuoteGroup] = useState("");
  const [category, setCategory] = useState("");
  const [section, setSection] = useState("");
  const [type, setType] = useState("");
  const [company, setCompany] = useState("");
  const [length, setLength] = useState("");
  const [size, setSize] = useState("");
  const [productName, setProductName] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [items, setItems] = useState<Item[]>([]);
  const [charges, setCharges] = useState<Charge[]>([]);
  const [chargeLabel, setChargeLabel] = useState("Labour");
  const [chargeAmount, setChargeAmount] = useState("");
  const [vatAmount, setVatAmount] = useState("");
  const [projectTitle, setProjectTitle] = useState("");
  const [customer, setCustomer] = useState("");
  const [address, setAddress] = useState("");
  const [quoteDate, setQuoteDate] = useState("");
  const [preparedBy, setPreparedBy] = useState("");
  const [contact, setContact] = useState("");
  const [draftRefNumber, setDraftRefNumber] = useState("");
  const [notice, setNotice] = useState("");
  const [shareTarget, setShareTarget] = useState<{ quote: SavedQuote; isSaved: boolean } | null>(null);

  useEffect(() => {
    if (!isSupabaseConfigured) return;
    let active = true;
    const bootstrap = async () => {
      const token = getStoredSessionToken();
      if (!token) {
        setAuthStatus("signed-out");
        setAuthEmail("");
        setAuthRole(null);
        setAuthUserId("");
        setReady(false);
        setCatalog([]);
        setHistory([]);
        return;
      }
      try {
        const session = await getCurrentSession();
        if (!active) return;
        if (!session) {
          clearStoredSession();
          setAuthStatus("signed-out");
          setAuthEmail("");
          setAuthRole(null);
          setAuthUserId("");
          setReady(false);
          setCatalog([]);
          setHistory([]);
          return;
        }
        setAuthEmail(session.email);
        const shared = await loadSharedData();
        if (!active) return;
        setCatalog(shared.products);
        setHistory(shared.quotes);
        setAuthRole(session.role);
        setAuthUserId(session.email);
        setAuthStatus("ready");
      } catch (error) {
        if (!active) return;
        clearStoredSession();
        setAuthError(error instanceof Error ? error.message : "Could not connect to Supabase.");
        setAuthStatus("error");
      }
    };
    void bootstrap();
    return () => { active = false; };
  }, []);

  async function handleSignedIn(session: AuthSession) {
    setAuthStatus("loading");
    setAuthEmail(session.email);
    setAuthError("");
    try {
      const shared = await loadSharedData();
      setCatalog(shared.products);
      setHistory(shared.quotes);
      setAuthRole(session.role);
      setAuthUserId(session.email);
      setAuthStatus("ready");
    } catch (error) {
      clearStoredSession();
      setAuthError(error instanceof Error ? error.message : "Could not load workspace data.");
      setAuthStatus("error");
    }
  }

  function signOut() {
    void signOutSession();
    clearStoredSession();
    setSidebarOpen(false);
    setAuthStatus("signed-out");
    setAuthEmail("");
    setAuthRole(null);
    setAuthUserId("");
    setReady(false);
    setCatalog([]);
    setHistory([]);
  }

  useEffect(() => {
    if (!authUserId) return;
    const timer = window.setTimeout(() => {
      try {
        const stored = localStorage.getItem(`quotation-maker-draft-${authUserId}`);
        const savedPreparedBy = localStorage.getItem(`quotation-maker-prepared-by-${authUserId}`) || "";
        if (stored) {
          const data = JSON.parse(stored);
          setProjectTitle(data.projectTitle || "");
          setCustomer(data.customer || "");
          setAddress(data.address || "");
          setQuoteDate(data.quoteDate || todayDateInput());
          setPreparedBy(typeof data.preparedBy === "string" ? data.preparedBy : savedPreparedBy);
          setContact(data.contact || "");
          setVatAmount(data.vatAmount || "");
          setDraftRefNumber(data.draftRefNumber || "");
          setItems(Array.isArray(data.items) ? data.items : []);
          setCharges(Array.isArray(data.charges) ? data.charges : []);
          setRecentIds(Array.isArray(data.recentIds) ? data.recentIds : []);
        } else {
          setProjectTitle(""); setCustomer(""); setAddress(""); setQuoteDate(todayDateInput());
          setPreparedBy(savedPreparedBy); setContact(""); setVatAmount(""); setDraftRefNumber("");
          setItems([]); setCharges([]); setRecentIds([]);
        }
      } catch { /* A damaged local draft is ignored. */ }
      setReady(true);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [authUserId]);

  useEffect(() => {
    if (!ready || !authUserId) return;
    try {
      localStorage.setItem(
        `quotation-maker-draft-${authUserId}`,
        JSON.stringify({ projectTitle, customer, address, quoteDate, preparedBy, contact, vatAmount, draftRefNumber, items, charges, recentIds }),
      );
      if (preparedBy.trim()) {
        localStorage.setItem(`quotation-maker-prepared-by-${authUserId}`, preparedBy);
      }
    } catch { window.setTimeout(() => setNotice("Device storage is full; this draft was not saved."), 0); }
  }, [ready, authUserId, recentIds, projectTitle, customer, address, quoteDate, preparedBy, contact, vatAmount, draftRefNumber, items, charges]);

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
    const timer = window.setTimeout(() => setNotice(""), 3200);
    return () => window.clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    if (!sidebarOpen) return;
    const previousOverflow = document.body.style.overflow;
    if (window.innerWidth < 1024) document.body.style.overflow = "hidden";
    const close = (event: KeyboardEvent) => { if (event.key === "Escape") setSidebarOpen(false); };
    window.addEventListener("keydown", close);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", close);
    };
  }, [sidebarOpen]);

  const categories = allCategories(catalog);
  const isPipeOrFittingGroup = quoteGroup === "Pipes" || quoteGroup === "Fittings";
  const groupProducts = quoteGroup ? catalog.filter((p) => productGroup(p) === quoteGroup) : [];
  const categoryProducts = isPipeOrFittingGroup
    ? catalog.filter((p) => p.category === category)
    : groupProducts;
  const sectionProducts = categoryProducts.filter((p) => !section || p.section === section);
  const typeProducts = sectionProducts.filter((p) => !type || p.type === type);
  const availableTypes = section ? unique(catalog.filter((p) => p.section === section).map((p) => p.category === "PVC" ? "PVC" : p.type)) : [];
  const availableCompanies = type ? unique(typeProducts.map((p) => baseCompany(p.company))) : [];
  const hasTopChoiceLengths = category === "PVC" && company === "Top-Choice" &&
    typeProducts.some((p) => p.company.startsWith("Top Choice Nigeria "));
  const selectedCompany = hasTopChoiceLengths
    ? (length ? `Top Choice Nigeria ${length}` : "")
    : company === "Top-Choice" ? "Top Choice" : company;

  const flatNameProducts = !isPipeOrFittingGroup && quoteGroup && productName
    ? groupProducts.filter((p) => p.name === productName)
    : [];
  const flatCompanies = unique(flatNameProducts.map((p) => p.company));
  const activeFlatCompany = flatCompanies.length === 1 ? flatCompanies[0] : company;
  const flatCompanyProducts = activeFlatCompany
    ? flatNameProducts.filter((p) => p.company === activeFlatCompany)
    : [];

  const companyProducts = category === "General"
    ? flatCompanyProducts
    : typeProducts.filter((p) => selectedCompany && p.company === selectedCompany);
  const sizeProducts = companyProducts.filter((p) => !size || p.size === size);
  const nameProducts = sizeProducts.filter((p) => !productName || p.name === productName);
  const pricedVariants = productName && size
    ? nameProducts.filter((p) => p.priceKobo > 0)
    : [];
  const selected = category === "General"
    ? pricedVariants[0]
    : pricedVariants.find((p) => p.company === selectedCompany);
  const materialsTotal = items.reduce((sum, item) => sum + item.product.priceKobo * item.quantity, 0);
  const vatKobo = parseNaira(vatAmount.trim()) || 0;
  const total = materialsTotal + charges.reduce((sum, charge) => sum + charge.amountKobo, 0) + vatKobo;
  const parsedQuoteYear = quoteDate ? Number.parseInt(quoteDate.slice(0, 4), 10) : NaN;
  const displayRefNumber = draftRefNumber || (
    Number.isFinite(parsedQuoteYear)
      ? formatFallbackReference(history, parsedQuoteYear)
      : "Auto"
  );
  const canManageStaff = authRole === "owner" || authRole === "software-developer";

  function goToTab(nextTab: "home" | "quote" | "history" | "products" | "staff", nextMode?: "category" | "choose" | "wizard" | "upload") {
    if (nextTab === "staff" && !canManageStaff) return;
    setTab(nextTab);
    if (nextMode) setProductMode(nextMode);
    setSidebarOpen(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  function changeCategory(next: string) {
    const isPF = next === "Pipes" || next === "Fittings";
    setQuoteGroup(next);
    setSection(isPF ? next : "");
    setCategory(isPF ? "" : "General");
    setType(""); setCompany(""); setLength(""); setSize(""); setProductName("");
  }
  function addItem() {
    if (!selected || selected.priceKobo <= 0 || !Number.isSafeInteger(quantity) || quantity < 1) return;
    setItems((current) => [...current, { id: crypto.randomUUID(), product: selected, quantity }]);
    setRecentIds((current) => [selected.id, ...current.filter((id) => id !== selected.id)].slice(0, 5));
    setNotice(`${selected.name} added`);
    setQuoteGroup(""); setCategory(""); setSection(""); setType(""); setCompany(""); setLength(""); setSize(""); setProductName(""); setQuantity(1);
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
    setProjectTitle(""); setCustomer(""); setAddress(""); setQuoteDate(todayDateInput());
    setContact(""); setVatAmount(""); setDraftRefNumber(""); setItems([]); setCharges([]);
    setQuoteGroup(""); setCategory(""); setSection(""); setType(""); setCompany(""); setLength(""); setSize(""); setProductName(""); setQuantity(1);
    setChargeLabel("Labour"); setChargeAmount("");
  }
  function downloadPdf(bytes: Uint8Array, name: string) {
    const blob = new Blob([new Uint8Array(bytes)], { type: "application/pdf" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url; link.download = name; document.body.appendChild(link); link.click(); link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 60000);
  }
  async function ensureDraftReference() {
    if (draftRefNumber) return draftRefNumber;
    const assigned = await generateQuoteReference(history, quoteDate);
    setDraftRefNumber(assigned);
    return assigned;
  }
  async function generatePdf() {
    if (!customer.trim() || items.length === 0 || saving) return;
    setSaving(true);
    try {
      const referenceNumber = await ensureDraftReference();
      const saved: SavedQuote = {
        id: crypto.randomUUID(),
        referenceNumber,
        customer: customer.trim(),
        contact: contact.trim(),
        projectTitle: projectTitle.trim(),
        address: address.trim(),
        quoteDate: quoteDate || todayDateInput(),
        preparedBy: preparedBy.trim(),
        vatKobo,
        items,
        charges,
        savedAt: new Date().toISOString(),
      };
      const bytes = await makeQuotePdf(saved);
      await saveQuote(saved);
      setHistory((current) => [saved, ...current]);
      downloadPdf(bytes, quoteFileName(saved));
      clearQuote();
      setTab("history");
      window.scrollTo({ top: 0, behavior: "smooth" });
      setNotice(`PDF downloaded (${referenceNumber}) and saved to History`);
    } catch (error) { setNotice(`Could not save this quotation: ${error instanceof Error ? error.message : "Please try again."}`); }
    finally { setSaving(false); }
  }
  async function downloadSavedPdf(saved: SavedQuote) {
    try { downloadPdf(await makeQuotePdf(saved), quoteFileName(saved)); }
    catch { setNotice("Could not download this PDF."); }
  }
  async function openDraftShare() {
    if (!customer.trim() || items.length === 0 || saving) return;
    const referenceNumber = await ensureDraftReference();
    setShareTarget({
      quote: {
        id: crypto.randomUUID(),
        referenceNumber,
        customer: customer.trim(),
        contact: contact.trim(),
        projectTitle: projectTitle.trim(),
        address: address.trim(),
        quoteDate: quoteDate || todayDateInput(),
        preparedBy: preparedBy.trim(),
        vatKobo,
        items,
        charges,
        savedAt: new Date().toISOString(),
      },
      isSaved: false,
    });
  }
  async function saveSharedDraft(saved: SavedQuote) {
    try {
      await saveQuote(saved);
      setHistory((current) => [saved, ...current]);
      setDraftRefNumber("");
      setNotice(`Quotation ${saved.referenceNumber || ""} saved to History`.trim());
    } catch (error) {
      setNotice(`Could not save this quotation: ${error instanceof Error ? error.message : "Please try again."}`);
      throw error;
    }
  }
  function copyQuote(saved: SavedQuote) {
    setProjectTitle(saved.projectTitle || "");
    setCustomer(saved.customer);
    setAddress(saved.address || "");
    setQuoteDate(todayDateInput());
    if (saved.preparedBy) setPreparedBy(saved.preparedBy);
    setContact(saved.contact);
    setVatAmount(saved.vatKobo > 0 ? String(saved.vatKobo / 100) : "");
    setDraftRefNumber("");
    setItems(saved.items.map((item) => ({ ...item, id: crypto.randomUUID() })));
    setCharges(saved.charges.map((charge) => ({ ...charge, id: crypto.randomUUID() })));
    setTab("quote"); window.scrollTo({ top: 0, behavior: "smooth" });
    setNotice("Copied into a new quotation (a fresh Ref No. will be assigned)");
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
  async function saveWizard(payload: WizardSavePayload) {
    if (saving) return;
    setSaving(true);
    try {
      let nextCatalog = catalog;
      for (const entry of payload.entries) {
        const base = {
          category: payload.group,
          section: payload.group === "General" ? "" : payload.section,
          type: payload.type,
          size: entry.size,
          name: payload.name,
          note: payload.note || "",
        };
        nextCatalog = await saveProductVariants(nextCatalog, base, entry.prices);
      }
      setCatalog(nextCatalog);
      setProductCategory(payload.section || "General");
      setProductMode("choose");
      setNotice(
        payload.entries.length > 1
          ? `Saved ${payload.entries.length} sizes for everyone`
          : "Product saved for everyone",
      );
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
    setUploadPreview(null);
    setUploadStatus({ kind: "working", message: "Reading workbookâ€¦" });
    setSaving(true);
    try {
      const parsed = await parseExcelProducts(file);
      if (parsed.products.length === 0) {
        setUploadStatus({ kind: "error", message: "No product rows were found. Make sure the sheet has a Name (or Pipe) column and at least one row." });
        return;
      }
      setUploadPreview(parsed);
      setUploadStatus({ kind: "idle", message: "" });
    } catch (error) {
      setUploadStatus({ kind: "error", message: error instanceof Error ? error.message : "Could not read this Excel file." });
    } finally {
      setSaving(false);
    }
  }
  async function confirmExcelUpload() {
    if (!uploadPreview || saving) return;
    setUploadStatus({ kind: "working", message: "Saving products to Supabaseâ€¦" });
    setSaving(true);
    try {
      const latest = await loadSharedData();
      const result = await importProducts(latest.products, uploadPreview.products);
      setCatalog(result.products);
      const parts = [`Saved ${result.total} variants (${result.added} new, ${result.updated} updated) to Supabase.`];
      if (result.preserved) parts.push(`${result.preserved} existing prices were kept because the file had no price for them.`);
      if (uploadPreview.missingHeadings.length) {
        parts.push(`Missing headings: ${uploadPreview.missingHeadings.join(", ")}.`);
      }
      if (uploadPreview.skippedRows > 0) {
        parts.push(`${uploadPreview.skippedRows} empty/unnamed ${uploadPreview.skippedRows === 1 ? "row was" : "rows were"} skipped.`);
      }
      const message = parts.join(" ");
      setUploadStatus({ kind: "done", message });
      setUploadPreview(null);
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
  const productsInGroup = catalog.filter((product) => productGroup(product) === productCategory);
  const productRows = [...productsInGroup.reduce((map, product) => {
    const key = identity(product);
    map.set(key, [...(map.get(key) || []), product]);
    return map;
  }, new Map<string, Product[]>()).entries()]
    .filter(([, variants]) => [variants[0].name, variants[0].size, formatSize(variants[0].size), variants[0].type].some((value) => value.toLowerCase().includes(productSearch.toLowerCase())))
    .sort((a, b) => {
      const byName = a[1][0].name.localeCompare(b[1][0].name, undefined, { numeric: true });
      if (byName !== 0) return byName;
      return compareSizes(a[1][0].size, b[1][0].size);
    });

  const isQuoteActive = tab === "home" || tab === "quote";
  const isProductsActive = tab === "products" && productMode !== "upload";
  const isUploadActive = tab === "products" && productMode === "upload";
  const isHistoryActive = tab === "history";
  const isStaffActive = tab === "staff";

  const activePill = "bg-[#e04826] text-white shadow-[0_6px_18px_rgba(224,72,38,0.28)]";

  if (authStatus === "loading") return <AiLoader text="Loading" />;
  if (authStatus === "ready" && !ready) return <AiLoader text="Loading" />;
  if (authStatus === "signed-out") return <SignIn onSignedIn={(session) => void handleSignedIn(session)} />;
  if (authStatus === "denied") return <main className="grid min-h-screen place-items-center px-4 text-[#16263a]"><BorderBeam size="md" colorVariant="colorful" borderRadius={16} className="block w-full max-w-md"><div className={`${card} panel-enter text-center`}><h1 className="text-xl font-bold text-[#0f3b6e]">Access not approved</h1><p className="mt-3 text-sm text-[#5c6a78]">{authEmail} is not on the approved list. Ask the owner to add this email in Supabase.</p><button type="button" onClick={signOut} className="tap mt-6 min-h-12 rounded-xl bg-[#0f3b6e] px-6 text-sm font-bold text-white">Use another email</button></div></BorderBeam></main>;
  if (authStatus === "error") return <main className="grid min-h-screen place-items-center px-4 text-[#16263a]"><BorderBeam size="md" colorVariant="colorful" borderRadius={16} className="block w-full max-w-md"><div className={`${card} panel-enter text-center`}><h1 className="text-xl font-bold text-[#0f3b6e]">Could not open the workspace</h1><p className="mt-3 break-words text-sm text-[#5c6a78]">{authError}</p><button type="button" onClick={() => window.location.reload()} className="tap mt-6 min-h-12 rounded-xl bg-[#0f3b6e] px-6 text-sm font-bold text-white">Try again</button></div></BorderBeam></main>;

  return (
    <div className="min-h-screen text-[#16263a]">
      {/* Mobile Sidebar Backdrop */}
      <div
        aria-hidden={!sidebarOpen}
        onClick={() => setSidebarOpen(false)}
        className={`fixed inset-0 z-40 bg-[#0f2238]/35 backdrop-blur-[3px] transition-opacity duration-300 ease-out lg:hidden ${sidebarOpen ? "pointer-events-auto opacity-100" : "pointer-events-none opacity-0"}`}
      />
      {/* Persistent Desktop Sidebar / Animated Mobile Glassmorphism Drawer */}
      <aside
        role={sidebarOpen ? "dialog" : undefined}
        aria-modal={sidebarOpen || undefined}
        aria-label="Product and quote menu"
        className={`glass-sidebar fixed inset-y-0 left-0 z-50 flex w-[min(84vw,310px)] flex-col overflow-y-auto overscroll-contain p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] transition-transform duration-300 ease-out motion-reduce:transition-none lg:z-30 lg:w-72 lg:translate-x-0 lg:border-r lg:border-[#e3e1da] lg:bg-white/92 lg:pb-5 lg:shadow-none ${sidebarOpen ? "translate-x-0" : "-translate-x-full"}`}
      >
        <div className="mb-6 flex items-center justify-between">
          <button type="button" onClick={() => goToTab("home")} className="tap flex items-center gap-2.5 text-left">
            <span className="grid size-9 place-items-center rounded-xl bg-[#0f3b6e] text-white shadow-sm">
              <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z" /></svg>
            </span>
            <div>
              <strong className="block text-sm font-bold leading-tight text-[#0f3b6e]">Crystal Water</strong>
              <span className="text-[11px] font-semibold text-[#5c6a78]">Quotation Maker</span>
            </div>
          </button>
          <button type="button" aria-label="Close menu" onClick={() => setSidebarOpen(false)} className="tap grid size-10 place-items-center rounded-xl border border-[#dcd9d0] bg-white/75 text-lg text-[#425466] hover:bg-white lg:hidden">Ã—</button>
        </div>

        <nav className="grid gap-1.5" aria-label="Sidebar navigation">
          <button type="button" onClick={() => goToTab("quote")} className={`tap flex min-h-12 items-center gap-3 rounded-xl px-3.5 text-left text-sm font-bold ${isQuoteActive ? activePill : "text-[#2d3e50] hover:bg-white/70"}`}>
            <NavIcon kind="quote" className="size-4.5" /> Make Quote
          </button>
          <button type="button" onClick={() => goToTab("products", "category")} className={`tap flex min-h-12 items-center gap-3 rounded-xl px-3.5 text-left text-sm font-bold ${isProductsActive && productMode !== "wizard" ? activePill : "text-[#2d3e50] hover:bg-white/70"}`}>
            <NavIcon kind="products" className="size-4.5" /> Products
          </button>
          <button type="button" onClick={() => goToTab("products", "upload")} className={`tap flex min-h-12 items-center gap-3 rounded-xl px-3.5 text-left text-sm font-bold ${isUploadActive ? activePill : "text-[#2d3e50] hover:bg-white/70"}`}>
            <NavIcon kind="upload" className="size-4.5" /> Upload Excel
          </button>
          <button type="button" onClick={() => goToTab("history")} className={`tap flex min-h-12 items-center gap-3 rounded-xl px-3.5 text-left text-sm font-bold ${isHistoryActive ? activePill : "text-[#2d3e50] hover:bg-white/70"}`}>
            <NavIcon kind="history" className="size-4.5" /> History
          </button>
          {canManageStaff && (
            <button type="button" onClick={() => goToTab("staff")} className={`tap flex min-h-12 items-center gap-3 rounded-xl px-3.5 text-left text-sm font-bold ${isStaffActive ? activePill : "text-[#2d3e50] hover:bg-white/70"}`}>
              <NavIcon kind="staff" className="size-4.5" /> Staff Access
            </button>
          )}
        </nav>

        <p className="mb-2.5 mt-7 px-3.5 text-[11px] font-bold uppercase tracking-[.16em] text-[#6d7b89]">Product categories</p>
        <div className="grid gap-1.5">
          {categories.map((value) => {
            const activeCat = tab === "products" && productMode === "choose" && productCategory === value;
            return (
              <button
                key={value}
                type="button"
                onClick={() => { setProductCategory(value); setProductSearch(""); goToTab("products", "choose"); }}
                className={`tap flex min-h-11 items-center justify-between rounded-xl border px-3.5 text-left text-sm font-semibold ${activeCat ? "border-[#e04826] bg-[#fff1ed] text-[#e04826]" : "border-white/80 bg-white/55 text-[#2d3e50] hover:bg-white/85"}`}
              >
                <span>{value}</span>
                <span className="text-xs opacity-75">{new Set(catalog.filter((p) => productGroup(p) === value).map(identity)).size}</span>
              </button>
            );
          })}
        </div>

        <p className="mb-2.5 mt-7 px-3.5 text-[11px] font-bold uppercase tracking-[.16em] text-[#6d7b89]">Quick add</p>
        <button
          type="button"
          onClick={() => goToTab("products", "wizard")}
          className={`tap flex min-h-11 items-center gap-2.5 rounded-xl px-3.5 text-left text-sm font-bold ${tab === "products" && productMode === "wizard" ? activePill : "bg-[#0f3b6e] text-white hover:bg-[#0c2f59]"}`}
        >
          <NavIcon kind="add" className="size-4" /> Add New Product
        </button>

        <div className="mt-auto space-y-2.5 border-t border-[#e3e1da]/80 pt-5">
          <ThemeToggle variant="sidebar" />
          <InstallAppButton variant="sidebar" />
          <p className="truncate text-xs font-semibold text-[#5c6a78]">{authRole} Â· {authEmail}</p>
          <button type="button" onClick={signOut} className="tap min-h-10 w-full rounded-xl border border-[#dcd9d0] bg-white/75 text-xs font-bold text-[#425466] hover:bg-white">
            Sign out
          </button>
        </div>
      </aside>

      {/* Main Content Shell (offset for always-open desktop sidebar) */}
      <div className="lg:pl-72">
        {/* Top Architectural Navigation Bar */}
        <header className="sticky top-0 z-20 bg-white/92 backdrop-blur-md">
          <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-2 px-3 sm:gap-3 sm:px-6 lg:px-8">
            <div className="flex min-w-0 items-center gap-2 sm:gap-2.5">
              <button
                type="button"
                aria-label="Open menu"
                aria-expanded={sidebarOpen}
                onClick={() => setSidebarOpen(true)}
                className="tap grid size-10 shrink-0 place-items-center rounded-xl border border-[#e3e1da] bg-[#faf9f6] text-lg text-[#0f3b6e] hover:bg-[#f1f0ea] lg:hidden"
              >
                â˜°
              </button>
              <button type="button" onClick={() => goToTab("home")} className="tap flex min-w-0 items-center gap-2 text-left sm:gap-2.5 lg:hidden">
                <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-[#0f3b6e] text-white shadow-xs">
                  <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z" /></svg>
                </span>
                <span className="min-w-0 leading-tight">
                  <strong className="block truncate text-sm font-bold tracking-tight text-[#0f3b6e] sm:text-base">Crystal Water</strong>
                  <span className="hidden text-[11px] font-semibold text-[#6d7b89] sm:block">Quotation Maker</span>
                </span>
              </button>
              <span className="hidden text-xs font-bold uppercase tracking-[.14em] text-[#5c6a78] lg:inline">
                {tab === "home" ? "Workspace" : tab === "quote" ? "Make Quote" : tab === "history" ? "Quotation History" : tab === "staff" ? "Staff Access" : productMode === "upload" ? "Upload Excel" : productMode === "wizard" ? "Add New Product" : "Products"}
              </span>
            </div>

            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
              <ThemeToggle variant="header" />
              <InstallAppButton variant="header" />
              <span className="hidden max-w-48 truncate rounded-full border border-[#e3e1da] bg-[#faf9f6] px-3 py-1.5 text-xs font-semibold text-[#5c6a78] md:block">
                {authRole} Â· {authEmail}
              </span>
              <button type="button" onClick={signOut} className="tap hidden min-h-10 items-center rounded-xl border border-[#e3e1da] bg-white px-3 text-xs font-bold text-[#425466] hover:border-[#0f3b6e] hover:text-[#0f3b6e] sm:inline-flex">
                Sign out
              </button>
            </div>
          </div>
          <div className="brand-rule w-full" aria-hidden="true" />
        </header>

        <main className="mx-auto max-w-6xl px-3.5 pb-[calc(11.5rem+env(safe-area-inset-bottom))] pt-5 sm:px-6 sm:pt-6 lg:px-8 lg:pb-16 lg:pt-9">
        <div key={`${tab}-${productMode}`} className="panel-enter">
          <div className="mb-6 lg:mb-8">
            {tab !== "home" && (
              <p className="mb-1.5 text-[11px] font-bold uppercase tracking-[.18em] text-[#e04826]">
                {tab === "quote" ? "New quotation" : tab === "staff" ? "Access control" : tab === "products" && productMode === "upload" ? "Bulk import" : tab}
              </p>
            )}
            <h1 className="text-[28px] font-bold leading-[1.15] tracking-tight text-[#0f3b6e] sm:text-4xl">
              {tab === "home" ? "What would you like to do?" : tab === "quote" ? "Make a quote" : tab === "history" ? "Quotation history" : tab === "staff" ? "Staff access" : productMode === "upload" ? "Upload price list" : "Product catalogue"}
            </h1>
            {tab !== "home" && (
              <p className="mt-2 max-w-xl text-sm leading-relaxed text-[#5c6a78]">
                {tab === "quote" ? "Choose each product in order. Your Crystal Water quotation sheet updates live." : tab === "history" ? "Find a saved quote, re-download its PDF, or copy it into a new quotation." : tab === "staff" ? "Create staff logins, reset staff passwords, or deactivate access. Only Owners and Developers can manage staff." : productMode === "upload" ? "Import an Excel or CSV price sheet straight into Supabase." : "Browse, add, or update shared product prices across all devices."}
              </p>
            )}
          </div>

          {tab === "home" && (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <BorderBeam size="md" colorVariant="colorful" theme="dark" borderRadius={16} className="block h-full w-full">
                <button type="button" onClick={() => goToTab("quote")} className="tap group flex h-full min-h-44 w-full flex-col justify-between rounded-2xl bg-[#0f3b6e] p-6 text-left text-white shadow-[0_14px_32px_rgba(15,59,110,0.2)] hover:-translate-y-0.5 hover:bg-[#0c315c]">
                  <span className="text-[11px] font-bold uppercase tracking-[.16em] text-[#ffd2c6]">Customer quotation</span>
                  <span>
                    <strong className="block text-2xl">Make a quote</strong>
                    <small className="mt-1.5 block text-sm text-[#d4e1f0]">Choose materials and export Crystal Water PDF</small>
                  </span>
                  <span className="self-end text-2xl transition-transform duration-200 group-hover:translate-x-1">â†’</span>
                </button>
              </BorderBeam>
              <BorderBeam size="md" colorVariant="colorful" borderRadius={16} className="block h-full w-full">
                <button type="button" onClick={() => goToTab("products", "wizard")} className="tap group arch-card flex h-full min-h-44 w-full flex-col justify-between rounded-2xl p-6 text-left text-[#0f3b6e] hover:-translate-y-0.5 hover:border-[#0f3b6e]">
                  <span className="text-[11px] font-bold uppercase tracking-[.16em] text-[#e04826]">Manual entry</span>
                  <span>
                    <strong className="block text-2xl">Add New Product</strong>
                    <small className="mt-1.5 block text-sm text-[#5c6a78]">Answer one question at a time</small>
                  </span>
                  <span className="self-end text-2xl text-[#e04826] transition-transform duration-200 group-hover:translate-x-1">â†’</span>
                </button>
              </BorderBeam>
              <BorderBeam size="md" colorVariant="colorful" borderRadius={16} className="block h-full w-full sm:col-span-2 lg:col-span-1">
                <button type="button" onClick={() => goToTab("products", "upload")} className="tap group arch-card flex h-full min-h-44 w-full flex-col justify-between rounded-2xl p-6 text-left text-[#0f3b6e] hover:-translate-y-0.5 hover:border-[#0f3b6e]">
                  <span className="text-[11px] font-bold uppercase tracking-[.16em] text-[#5c6a78]">Bulk import</span>
                  <span>
                    <strong className="block text-2xl">Upload Excel</strong>
                    <small className="mt-1.5 block text-sm text-[#5c6a78]">Import .xlsx / .csv directly to Supabase</small>
                  </span>
                  <span className="self-end text-2xl text-[#0f3b6e] transition-transform duration-200 group-hover:translate-x-1">â†’</span>
                </button>
              </BorderBeam>
              {canManageStaff && (
                <BorderBeam size="md" colorVariant="colorful" borderRadius={16} className="block h-full w-full sm:col-span-2 lg:col-span-3">
                  <button type="button" onClick={() => goToTab("staff")} className="tap group arch-card flex h-full min-h-28 w-full items-center justify-between gap-4 rounded-2xl p-6 text-left text-[#0f3b6e] hover:-translate-y-0.5 hover:border-[#0f3b6e]">
                    <div>
                      <span className="text-[11px] font-bold uppercase tracking-[.16em] text-[#e04826]">Owner &amp; Developer only</span>
                      <strong className="mt-1 block text-xl">Manage Staff Access</strong>
                      <small className="mt-1 block text-sm text-[#5c6a78]">Create staff email &amp; password logins, reset passwords, or deactivate access</small>
                    </div>
                    <span className="text-2xl text-[#e04826] transition-transform duration-200 group-hover:translate-x-1">â†’</span>
                  </button>
                </BorderBeam>
              )}
            </div>
          )}

          <div className={`${tab === "quote" ? "grid" : "hidden"} gap-6 xl:grid-cols-[minmax(0,1.08fr)_minmax(340px,.92fr)] xl:items-start`}>
            <div className="space-y-6">
              <section aria-labelledby="items-heading">
                <BorderBeam size="md" colorVariant="colorful" borderRadius={16} className="block w-full">
                  <div className={card}>
                  <div className="mb-5 flex items-center justify-between gap-3">
                    <h2 id="items-heading" className="text-lg font-bold text-[#0f3b6e]">1 Â· Add Material</h2>
                    <span className="rounded-full bg-[#f4f2ec] px-3 py-1 text-xs font-bold text-[#5c6a78]">{items.length} {items.length === 1 ? "item" : "items"}</span>
                  </div>

                  {recent.length > 0 && (
                    <div className="mb-5">
                      <p className={label}>Recently used</p>
                      <div className="mt-2.5 flex gap-2 overflow-x-auto pb-1">
                        {recent.map((p) => (
                          <button key={p.id} type="button" onClick={() => { const group = productGroup(p); setQuoteGroup(group); setCategory(p.category); setSection(p.section || ""); setType(p.type); setSize(p.size); setProductName(p.name); setCompany(group === "Pipes" || group === "Fittings" ? baseCompany(p.company) : p.company); setLength(p.company.startsWith("Top Choice Nigeria ") ? p.company.slice("Top Choice Nigeria ".length) : ""); }} className="tap min-h-9 shrink-0 rounded-full border border-[#dcd9d0] bg-[#faf9f6] px-3.5 text-xs font-semibold text-[#0f3b6e] hover:border-[#0f3b6e] hover:bg-[#f1f5fa]">
                            {p.name} Â· {formatSize(p.size)}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className={`grid gap-2 rounded-xl border border-[#e3e1da] bg-[#f7f6f2] p-1 ${categories.length <= 3 ? "grid-cols-3" : "grid-cols-2 sm:grid-cols-3"}`} role="group" aria-label="Product category">
                    {categories.map((value) => (
                      <button
                        key={value}
                        type="button"
                        aria-pressed={quoteGroup === value}
                        onClick={() => changeCategory(value)}
                        className={`tap min-h-11 rounded-lg px-2 text-sm font-bold ${quoteGroup === value ? "bg-[#0f3b6e] text-white shadow-xs" : "text-[#425466] hover:bg-white/75"}`}
                      >
                        {value}
                      </button>
                    ))}
                  </div>

                  <div className="mt-5 grid gap-4 sm:grid-cols-2">
                    {section && (
                      <label className={label}>
                        {section === "Pipes" ? "Pipe type" : "Fitting type"}
                        <select className={field} value={type} onChange={(e) => { const next = e.target.value; setType(next); setCategory(next ? next === "PVC" ? "PVC" : "PPR" : ""); setCompany(""); setLength(""); setSize(""); setProductName(""); }}>
                          <option value="">Select a type</option>
                          {["PPR", "PVC", "Threaded", "Gumming", "Clipping", ...availableTypes.filter((value) => !["PPR", "PVC", "Threaded", "Gumming", "Clipping"].includes(value))].filter((value) => availableTypes.includes(value)).map((value) => <option key={value}>{value}</option>)}
                        </select>
                      </label>
                    )}
                    {section && type && (
                      <div className="sm:col-span-2">
                        <p className={label}>Company</p>
                        <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3" role="group" aria-label="Company">
                          {(() => {
                            const preferred = category === "PVC" ? ["Top-Choice", "Nigeria", "Foreign"] : ["Sanica", "Formul", "China"];
                            const ordered = [
                              ...preferred.filter((value) => availableCompanies.includes(value)),
                              ...availableCompanies.filter((value) => !preferred.includes(value)).sort((a, b) => a.localeCompare(b)),
                            ];
                            return ordered.map((value) => (
                              <button key={value} type="button" aria-pressed={company === value} onClick={() => { setCompany(value); setLength(""); setSize(""); setProductName(""); }} className={`tap min-h-12 rounded-xl border px-3 py-2 text-sm font-semibold ${company === value ? "border-[#0f3b6e] bg-[#edf4fb] text-[#0f3b6e]" : "border-[#dcd9d0] bg-[#fcfbf9] text-[#425466]"}`}>
                                {value}
                              </button>
                            ));
                          })()}
                        </div>
                      </div>
                    )}
                    {hasTopChoiceLengths && (
                      <div className="sm:col-span-2">
                        <p className={label}>Top-Choice option</p>
                        <div className="mt-2 grid grid-cols-2 gap-2" role="group" aria-label="Top-Choice option">
                          {["Long", "Short"].filter((value) => typeProducts.some((p) => p.company === `Top Choice Nigeria ${value}`)).map((value) => (
                            <button key={value} type="button" aria-pressed={length === value} onClick={() => { setLength(value); setSize(""); setProductName(""); }} className={`tap min-h-12 rounded-xl border px-3 py-2 text-sm font-semibold ${length === value ? "border-[#0f3b6e] bg-[#edf4fb] text-[#0f3b6e]" : "border-[#dcd9d0] bg-[#fcfbf9] text-[#425466]"}`}>
                              {value}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                    {category === "General" && (
                      <label className={label}>
                        Product name
                        <select className={field} value={productName} onChange={(e) => { setProductName(e.target.value); setType(""); setSize(""); setCompany(""); }}>
                          <option value="">Select a product</option>
                          {unique(groupProducts.map((p) => p.name)).sort().map((value) => <option key={value}>{value}</option>)}
                        </select>
                      </label>
                    )}
                    {category === "General" && productName && flatCompanies.length > 1 && (
                      <div className="sm:col-span-2">
                        <p className={label}>Company</p>
                        <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3" role="group" aria-label="Company">
                          {flatCompanies.map((value) => (
                            <button key={value} type="button" aria-pressed={company === value} onClick={() => { setCompany(value); setSize(""); }} className={`tap min-h-12 rounded-xl border px-3 py-2 text-sm font-semibold ${company === value ? "border-[#0f3b6e] bg-[#edf4fb] text-[#0f3b6e]" : "border-[#dcd9d0] bg-[#fcfbf9] text-[#425466]"}`}>
                              {formatCompany(value)}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                    {(category === "General" ? Boolean(activeFlatCompany) : Boolean(selectedCompany)) && <label className={label}>
                      Size
                      <select className={field} value={size} disabled={category === "General" ? !productName || !activeFlatCompany : !selectedCompany} onChange={(e) => { const next = e.target.value; setSize(next); setProductName(section === "Pipes" ? (category === "PVC" ? "PVC Pipe" : "Pipe") : category === "General" ? productName : ""); }}>
                        <option value="">Select a size</option>
                        {unique(companyProducts.map((p) => p.size)).sort(compareSizes).map((value) => {
                          const price = companyProducts.find((p) => p.size === value);
                          return <option key={value} value={value}>{formatSize(value)}{price && (section === "Pipes" || category === "General") ? ` â€” ${money(price.priceKobo)}` : ""}</option>;
                        })}
                      </select>
                    </label>}
                    {category !== "General" && section === "Fittings" && size && (
                      <label className={label}>
                        Product name
                        <select className={field} value={productName} onChange={(e) => setProductName(e.target.value)}>
                          <option value="">Select a product</option>
                          {unique(sizeProducts.map((p) => p.name)).sort().map((value) => {
                            const price = sizeProducts.find((p) => p.name === value);
                            return <option key={value} value={value}>{value}{price ? ` â€” ${money(price.priceKobo)}` : ""}</option>;
                          })}
                        </select>
                      </label>
                    )}
                    {productName && size && selected && (
                      <div className="sm:col-span-2">
                        <p className={label}>Unit price</p>
                        <p className="mt-2 rounded-xl border border-[#dcd9d0] bg-[#fcfbf9] px-4 py-3 text-lg font-bold tabular-nums text-[#0f3b6e]">{money(selected.priceKobo)}{selected.status === "Provisional" && <small className="ml-2 text-xs font-medium text-[#a85e10]">Provisional</small>}</p>
                      </div>
                    )}
                    <div>
                      <p className={label}>Quantity</p>
                      <div className="mt-2 flex h-12 items-center justify-between rounded-xl border border-[#dcd9d0] bg-[#fcfbf9] px-2">
                        <button type="button" aria-label="Decrease quantity" disabled={quantity <= 1} onClick={() => setQuantity((n) => Math.max(1, n - 1))} className="tap grid size-9 place-items-center rounded-lg text-lg text-[#0f3b6e] hover:bg-[#efede7] disabled:text-[#bcc5ce]">âˆ’</button>
                        <span className="font-bold tabular-nums text-[#16263a]">{quantity}</span>
                        <button type="button" aria-label="Increase quantity" onClick={() => setQuantity((n) => n + 1)} className="tap grid size-9 place-items-center rounded-lg text-lg text-[#0f3b6e] hover:bg-[#efede7]">+</button>
                      </div>
                    </div>
                  </div>

                  <div className="mt-5 flex min-h-14 items-center justify-between gap-3 rounded-xl border border-[#e7e5de] bg-[#faf9f6] px-4 py-3">
                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-[.08em] text-[#6d7b89]">Amount for {quantity} {quantity === 1 ? "item" : "items"}</p>
                      <strong className="mt-0.5 block text-lg tabular-nums text-[#0f3b6e]">
                        {selected ? money(selected.priceKobo * quantity) : "â€”"}
                      </strong>
                    </div>
                    <span className="text-right text-xs text-[#5c6a78]">
                      {selected ? `${quantity} Ã— ${money(selected.priceKobo)} each` : productName && size ? "Price needed in Products" : "Select options above"}
                    </span>
                  </div>

                  <button type="button" onClick={addItem} disabled={!selected || selected.priceKobo <= 0 || !Number.isSafeInteger(quantity) || quantity < 1} className="tap mt-4 min-h-12 w-full rounded-xl bg-[#0f3b6e] px-4 text-sm font-bold text-white shadow-xs hover:bg-[#0c2f59] disabled:bg-[#b5bec7]">
                    + Add to quote
                  </button>
                </div>
                </BorderBeam>

                <BorderBeam size="md" colorVariant="colorful" borderRadius={16} className="mt-5 block w-full">
                  <div className={card}>
                  <div className="flex items-center justify-between gap-3">
                    <h3 className="font-bold text-[#0f3b6e]">Items in this quote</h3>
                    <strong className="text-sm tabular-nums text-[#0f3b6e]">{money(materialsTotal)}</strong>
                  </div>
                  {items.length ? (
                    <div className="mt-2">
                      {items.map((item) => (
                        <div key={item.id} className="border-b border-[#eceae4] py-3.5 last:border-0">
                          <div className="flex justify-between gap-3">
                            <div className="min-w-0">
                              <strong className="block text-sm text-[#16263a]">{item.product.name}</strong>
                              <p className="mt-0.5 text-xs text-[#5c6a78]">{item.product.type} Â· {formatSize(item.product.size)} Â· {formatCompany(item.product.company)}</p>
                            </div>
                            <strong className="shrink-0 text-sm tabular-nums text-[#0f3b6e]">{money(item.product.priceKobo * item.quantity)}</strong>
                          </div>
                          <div className="mt-2.5 flex items-center justify-between">
                            <div className="flex h-9 items-center rounded-lg border border-[#dcd9d0] bg-[#fcfbf9]">
                              <button type="button" aria-label={`Decrease ${item.product.name} quantity`} disabled={item.quantity <= 1} onClick={() => updateQuantity(item.id, item.quantity - 1)} className="tap w-9 text-base disabled:text-[#b7c0c9]">âˆ’</button>
                              <span className="min-w-7 text-center text-xs font-bold tabular-nums">{item.quantity}</span>
                              <button type="button" aria-label={`Increase ${item.product.name} quantity`} onClick={() => updateQuantity(item.id, item.quantity + 1)} className="tap w-9 text-base">+</button>
                            </div>
                            <button type="button" onClick={() => setItems((current) => current.filter((entry) => entry.id !== item.id))} className="tap min-h-9 rounded-lg px-2.5 text-xs font-semibold text-[#c82829] hover:bg-[#fff1ed]">Remove</button>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="mt-4 rounded-xl bg-[#faf9f6] px-4 py-6 text-center text-sm text-[#7b8894]">Your selected materials will appear here.</p>
                  )}
                  <div className="mt-4 border-t border-[#eceae4] pt-3.5">
                    {categories.filter((value) => items.some((item) => productGroup(item.product) === value)).map((value) => (
                      <div key={value} className="flex justify-between py-1 text-sm text-[#5c6a78]">
                        <span>{value}</span>
                        <strong className="tabular-nums text-[#16263a]">{money(items.filter((item) => productGroup(item.product) === value).reduce((sum, item) => sum + item.product.priceKobo * item.quantity, 0))}</strong>
                      </div>
                    ))}
                    <div className="mt-2 flex justify-between border-t border-[#eceae4] pt-3 text-sm font-bold">
                      <span>Grand total</span>
                      <span className="tabular-nums text-[#0f3b6e]">{money(total)}</span>
                    </div>
                  </div>
                </div>
                </BorderBeam>
              </section>

              <section aria-labelledby="customer-heading">
                <BorderBeam size="md" colorVariant="colorful" borderRadius={16} className="block w-full">
                  <div className={card}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 id="customer-heading" className="text-lg font-bold text-[#0f3b6e]">2 Â· Cover Page, Charges &amp; VAT</h2>
                      <p className="mt-1 text-xs text-[#6d7b89]">These details appear on Page 1 (Cover Page) of the Crystal Water letterhead PDF, followed by the full calculation pages.</p>
                    </div>
                    <span className="rounded-full border border-[#cddbec] bg-[#edf4fb] px-3 py-1 text-xs font-bold text-[#0f3b6e]">
                      Ref: {displayRefNumber}
                    </span>
                  </div>

                  <div className="mt-4 grid gap-4 sm:grid-cols-2">
                    <label className={`${label} sm:col-span-2`}>
                      Project statement or title <span className="font-normal normal-case tracking-normal text-[#8d99a5]">(main cover heading)</span>
                      <textarea
                        rows={3}
                        className="mt-2 w-full rounded-xl border border-[#dcd9d0] bg-[#fcfbf9] px-3.5 py-3 text-base text-[#16263a] outline-none transition focus:border-[#0f3b6e] focus:bg-white focus:ring-3 focus:ring-[#0f3b6e]/12"
                        value={projectTitle}
                        onChange={(e) => setProjectTitle(e.target.value)}
                        placeholder="e.g. Supply and Installation of Plumbing Pipes & Fittings for New Office Complex"
                      />
                    </label>
                    <label className={label}>
                      For <span className="font-normal normal-case tracking-normal text-[#8d99a5]">(recipient name Â· H3)</span>
                      <input className={field} value={customer} onChange={(e) => setCustomer(e.target.value)} placeholder="Recipient name or organization" />
                    </label>
                    <label className={label}>
                      At <span className="font-normal normal-case tracking-normal text-[#8d99a5]">(address Â· H4)</span>
                      <input className={field} value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Site or client address" />
                    </label>
                    <label className={label}>
                      Date <span className="font-normal normal-case tracking-normal text-[#8d99a5]">({formatFullDate(quoteDate)})</span>
                      <input type="date" className={field} value={quoteDate} onChange={(e) => setQuoteDate(e.target.value)} />
                    </label>
                    <label className={label}>
                      Phone or email <span className="font-normal normal-case tracking-normal text-[#8d99a5]">(optional)</span>
                      <input className={field} value={contact} onChange={(e) => setContact(e.target.value)} placeholder="Contact detail" />
                    </label>
                    <label className={`${label} sm:col-span-2`}>
                      Prepared by <span className="font-normal normal-case tracking-normal text-[#8d99a5]">(bottom H3 name Â· signature added automatically)</span>
                      <input className={field} value={preparedBy} onChange={(e) => setPreparedBy(e.target.value)} placeholder="e.g. Engr. A. Yusuf (Managing Director)" />
                    </label>
                  </div>

                  <div className="mt-6 border-t border-[#eceae4] pt-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-sm font-bold text-[#0f3b6e]">Additional charges &amp; VAT</h3>
                      <div className="flex flex-wrap gap-1.5">
                        {["Carriage", "Installation Cost", "Contingencies", "Labour", "Service charge"].map((preset) => (
                          <button key={preset} type="button" onClick={() => setChargeLabel(preset)} className={`tap rounded-full border px-2.5 py-1 text-[11px] font-semibold ${chargeLabel === preset ? "border-[#e04826] bg-[#fff1ed] text-[#e04826]" : "border-[#dcd9d0] bg-[#faf9f6] text-[#5c6a78] hover:border-[#0f3b6e]"}`}>
                            + {preset}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
                      <label className={label}>Charge name<input className={field} list="charge-options" value={chargeLabel} onChange={(e) => setChargeLabel(e.target.value)} placeholder="e.g. Carriage" /><datalist id="charge-options"><option value="Carriage" /><option value="Installation Cost" /><option value="Contingencies" /><option value="Labour" /><option value="Service charge" /></datalist></label>
                      <label className={label}>Amount (â‚¦)<input className={field} inputMode="decimal" value={chargeAmount} onChange={(e) => setChargeAmount(e.target.value)} placeholder="0.00" /></label>
                      <button type="button" onClick={addCharge} disabled={!chargeLabel.trim() || !parseNaira(chargeAmount)} className="tap min-h-12 rounded-xl border border-[#0f3b6e] px-5 text-sm font-bold text-[#0f3b6e] hover:bg-[#f1f5fa] disabled:border-[#dcd9d0] disabled:text-[#a6afb8]">Add charge</button>
                    </div>
                    {charges.length > 0 && (
                      <div className="mt-4 border-t border-[#eceae4] pt-2">
                        {charges.map((charge) => (
                          <div key={charge.id} className="flex min-h-11 items-center justify-between gap-3 text-sm">
                            <span>{charge.label}</span>
                            <span className="flex items-center gap-3">
                              <strong className="tabular-nums text-[#0f3b6e]">{money(charge.amountKobo)}</strong>
                              <button type="button" aria-label={`Remove ${charge.label}`} onClick={() => setCharges((current) => current.filter((entry) => entry.id !== charge.id))} className="tap min-h-9 rounded-lg px-2 text-xs font-semibold text-[#c82829] hover:bg-[#fff1ed]">Remove</button>
                            </span>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="mt-5 rounded-xl border border-[#e7e5de] bg-[#faf9f6] p-3.5 sm:p-4">
                      <div className="flex flex-wrap items-end gap-3">
                        <label className={`${label} flex-1 min-w-44`}>
                          VAT Amount (â‚¦) <span className="font-normal normal-case tracking-normal text-[#8d99a5]">(enter manually, optional)</span>
                          <input
                            className={`${field} bg-white`}
                            inputMode="decimal"
                            value={vatAmount}
                            onChange={(e) => setVatAmount(e.target.value)}
                            placeholder="0.00"
                          />
                        </label>
                        {vatAmount.trim() && (
                          <button
                            type="button"
                            onClick={() => setVatAmount("")}
                            className="tap h-12 rounded-xl border border-[#dcd9d0] bg-white px-4 text-xs font-bold text-[#c82829] hover:bg-[#fff1ed]"
                          >
                            Clear VAT
                          </button>
                        )}
                      </div>
                      {vatAmount.trim() && parseNaira(vatAmount.trim()) === null && (
                        <p className="mt-2 text-xs font-semibold text-[#b93218]">Enter a valid amount (e.g. 25000 or 25000.50).</p>
                      )}
                    </div>
                  </div>
                </div>
                </BorderBeam>
              </section>
            </div>

            {/* Live Letterhead-Style Quotation Sheet */}
            <section id="review-heading" aria-labelledby="sheet-title" className="scroll-mt-24 xl:sticky xl:top-24">
              <BorderBeam size="md" colorVariant="colorful" borderRadius={16} className="block w-full">
                <div className="arch-card overflow-hidden rounded-2xl">
                <div className="brand-rule w-full" aria-hidden="true" />
                <div className="border-b border-[#eceae4] bg-[#fcfbf9] px-5 py-5 sm:px-6">
                  <div className="flex items-baseline justify-between gap-2">
                    <h2 id="sheet-title" className="text-base font-bold text-[#0f3b6e]">Live Quotation Sheet</h2>
                    <span className="rounded-full bg-[#fff1ed] px-2.5 py-0.5 text-[11px] font-bold tracking-[.06em] text-[#e04826]">
                      {displayRefNumber}
                    </span>
                  </div>
                  {projectTitle.trim() && (
                    <p className="mt-2.5 text-sm font-bold uppercase leading-snug text-[#0f3b6e]">{projectTitle.trim()}</p>
                  )}
                  <div className="mt-2.5 space-y-0.5">
                    <p className="text-[11px] font-bold uppercase tracking-[.08em] text-[#6d7b89]">For</p>
                    <p className="font-bold text-[#16263a]">{customer.trim() || "Recipient name not added"}</p>
                    {address.trim() && <p className="text-xs font-semibold text-[#425466]">At: {address.trim()}</p>}
                    {contact.trim() && <p className="text-xs text-[#5c6a78]">{contact}</p>}
                    <p className="pt-1 text-xs font-medium text-[#6d7b89]">{formatFullDate(quoteDate)}</p>
                  </div>
                </div>

                <div className="px-5 py-5 sm:px-6">
                  <div className="flex justify-between">
                    <h3 className="text-xs font-bold uppercase tracking-[.12em] text-[#6d7b89]">Materials</h3>
                    <span className="text-xs text-[#6d7b89]">{items.length} {items.length === 1 ? "item" : "items"}</span>
                  </div>
                  {items.length ? (
                    <div className="mt-2">
                      {items.map((item) => (
                        <div key={item.id} className="flex justify-between gap-3 border-b border-[#eceae4] py-3 text-sm last:border-0">
                          <span className="min-w-0">
                            <strong className="block text-[#16263a]">{item.product.name}</strong>
                            <small className="mt-0.5 block text-[#6d7b89]">{formatSize(item.product.size)} Â· {formatCompany(item.product.company)} Â· {item.quantity} Ã— {money(item.product.priceKobo)}</small>
                          </span>
                          <strong className="shrink-0 tabular-nums text-[#0f3b6e]">{money(item.product.priceKobo * item.quantity)}</strong>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="mt-4 rounded-xl bg-[#faf9f6] px-4 py-6 text-center text-sm text-[#7b8894]">Add a material to start your quote.</p>
                  )}
                </div>

                <div className="border-t border-[#eceae4] px-5 py-5 sm:px-6">
                  <div className="flex justify-between gap-3 text-sm text-[#5c6a78]">
                    <span>Materials subtotal</span>
                    <span className="tabular-nums">{money(materialsTotal)}</span>
                  </div>
                  {charges.map((charge) => (
                    <div key={charge.id} className="mt-2.5 flex justify-between gap-3 text-sm text-[#5c6a78]">
                      <span>{charge.label}</span>
                      <span className="tabular-nums">{money(charge.amountKobo)}</span>
                    </div>
                  ))}
                  {vatKobo > 0 && (
                    <div className="mt-2.5 flex justify-between gap-3 text-sm font-semibold text-[#425466]">
                      <span>VAT</span>
                      <span className="tabular-nums">{money(vatKobo)}</span>
                    </div>
                  )}
                  <div className="mt-4 flex items-baseline justify-between gap-3 border-t-2 border-[#0f3b6e]/15 pt-4">
                    <strong className="text-sm uppercase tracking-[.08em] text-[#0f3b6e]">Grand total</strong>
                    <strong className="text-2xl tabular-nums tracking-tight text-[#0f3b6e]">{money(total)}</strong>
                  </div>
                  <p className="mt-1.5 text-xs text-[#7b8894]">{vatKobo > 0 ? "VAT included above." : "No VAT applied."}</p>

                  <div className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-[#eceae4] bg-[#faf9f6] px-3.5 py-2.5">
                    <div className="min-w-0">
                      <p className="text-[10px] font-bold uppercase tracking-[.1em] text-[#6d7b89]">Prepared by</p>
                      <p className="truncate text-xs font-bold text-[#0f3b6e]">{preparedBy.trim() || "Editable on cover page"}</p>
                    </div>
                    <Image src="/signature.png" alt="Automatic signature preview" width={84} height={40} unoptimized className="sig-preview h-9 w-auto shrink-0 object-contain opacity-90" />
                  </div>
                </div>

                <div className="border-t border-[#eceae4] bg-[#fcfbf9] px-5 py-5 sm:px-6">
                  <button type="button" onClick={generatePdf} disabled={!customer.trim() || items.length === 0 || saving} className="tap min-h-13 w-full rounded-xl bg-[#0f3b6e] text-sm font-bold text-white shadow-sm hover:bg-[#0c2f59] disabled:bg-[#b5bec7]">
                    {saving ? "Generating PDFâ€¦" : "Generate & Download PDF"}
                  </button>
                  <button type="button" onClick={() => void openDraftShare()} disabled={!customer.trim() || items.length === 0 || saving} className="tap mt-2.5 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-[#0f3b6e] bg-white text-sm font-bold text-[#0f3b6e] hover:bg-[#f1f5fa] disabled:border-[#dcd9d0] disabled:text-[#a6afb8]">
                    <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2">
                      <circle cx="18" cy="5" r="3" />
                      <circle cx="6" cy="12" r="3" />
                      <circle cx="18" cy="19" r="3" />
                      <line x1="8.59" y1="13.51" x2="15.42" y2="17.49" />
                      <line x1="15.41" y1="6.51" x2="8.59" y2="10.49" />
                    </svg>
                    Share quotation
                  </button>
                  <button type="button" onClick={() => { if (window.confirm("Clear every field in this draft?")) clearQuote(); }} className="tap mt-2 min-h-10 w-full rounded-xl text-xs font-semibold text-[#c82829] hover:bg-[#fff1ed]">
                    Clear this quote
                  </button>
                  <p className="mt-2 text-center text-xs text-[#7b8894]">Uses the Crystal Water letterhead. Download saves to History; Share opens all device &amp; web options.</p>
                </div>
              </div>
              </BorderBeam>
              <p className="mt-3 text-center text-xs text-[#7b8894]">Draft saves on this device. Products and history sync via Supabase.</p>
            </section>
          </div>

          {tab === "history" && (
            <section className="mx-auto max-w-3xl">
              <label className={label}>Find a quotation<input className={field} value={historySearch} onChange={(e) => setHistorySearch(e.target.value)} placeholder="Search by customer, ref no., or project title" /></label>
              {history.length > 0 && (
                <button type="button" onClick={() => { if (window.confirm("Clear all shared quotations?")) void clearSavedQuotes(history.map((quote) => quote.id)); }} className="tap mt-3 min-h-10 rounded-lg px-2 text-xs font-semibold text-[#c82829] hover:bg-[#fff1ed]">
                  Clear all history
                </button>
              )}
              <div className="mt-4 space-y-3">
                {history.filter((quote) => {
                  const q = historySearch.toLowerCase();
                  return !q ||
                    quote.customer.toLowerCase().includes(q) ||
                    (quote.referenceNumber || "").toLowerCase().includes(q) ||
                    (quote.projectTitle || "").toLowerCase().includes(q);
                }).map((quote) => (
                  <BorderBeam key={quote.id} size="md" colorVariant="colorful" borderRadius={16} className="block w-full">
                    <article className={`${card} overflow-hidden`}>
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h2 className="font-bold text-[#0f3b6e]">{quote.customer}</h2>
                            {quote.referenceNumber && (
                              <span className="rounded-full bg-[#edf4fb] px-2.5 py-0.5 text-[11px] font-bold text-[#0f3b6e]">
                                {quote.referenceNumber}
                              </span>
                            )}
                          </div>
                          {quote.projectTitle && (
                            <p className="mt-1 truncate text-xs font-semibold text-[#425466]">{quote.projectTitle}</p>
                          )}
                          <p className="mt-1 text-xs text-[#6d7b89]">
                            {formatFullDate(quote.quoteDate || quote.savedAt)} Â· {quote.items.length} {quote.items.length === 1 ? "item" : "items"}
                            {quote.vatKobo > 0 ? " Â· VAT incl." : ""}
                          </p>
                        </div>
                        <strong className="shrink-0 text-base tabular-nums text-[#0f3b6e]">
                          {money(quoteTotals(quote).grandTotal)}
                        </strong>
                      </div>
                      <div className="mt-4 flex flex-wrap gap-2">
                        <button type="button" onClick={() => downloadSavedPdf(quote)} className="tap min-h-11 rounded-xl bg-[#0f3b6e] px-4 text-xs font-bold text-white hover:bg-[#0c2f59]">Download PDF</button>
                        <button type="button" onClick={() => setShareTarget({ quote, isSaved: true })} className="tap inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-[#e04826] px-4 text-xs font-bold text-white shadow-xs hover:bg-[#c83d1e]">
                          <svg viewBox="0 0 24 24" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="2.2">
                            <circle cx="18" cy="5" r="3" />
                            <circle cx="6" cy="12" r="3" />
                            <circle cx="18" cy="19" r="3" />
                            <line x1="8.59" y1="13.51" x2="15.42" y2="17.49" />
                            <line x1="15.41" y1="6.51" x2="8.59" y2="10.49" />
                          </svg>
                          Share
                        </button>
                        <button type="button" onClick={() => copyQuote(quote)} className="tap min-h-11 rounded-xl border border-[#0f3b6e] px-4 text-xs font-bold text-[#0f3b6e] hover:bg-[#f1f5fa]">Copy to new quote</button>
                        <button type="button" onClick={() => { if (window.confirm(`Clear the saved quote for ${quote.customer}?`)) void clearSavedQuotes([quote.id]); }} className="tap min-h-11 rounded-xl px-3 text-xs font-semibold text-[#c82829] hover:bg-[#fff1ed]">Clear</button>
                      </div>
                    </article>
                  </BorderBeam>
                ))}
                {history.length === 0 && <BorderBeam size="md" colorVariant="colorful" borderRadius={16} className="block w-full"><p className={`${card} text-center text-sm text-[#7b8894]`}>Saved quotations will appear here.</p></BorderBeam>}
              </div>
            </section>
          )}

          {tab === "products" && (
            <section className="mx-auto max-w-4xl">
              {productMode === "wizard" && <ProductWizard catalog={catalog} onSave={saveWizard} onCancel={() => setProductMode("category")} />}

              {productMode === "category" && (
                <>
                  <div className="mb-6 flex flex-wrap gap-3">
                    <button type="button" onClick={() => setProductMode("wizard")} className="tap min-h-12 rounded-xl bg-[#0f3b6e] px-5 text-sm font-bold text-white shadow-xs hover:bg-[#0c2f59]">+ Add New Product</button>
                    <button type="button" onClick={() => setProductMode("upload")} className="tap min-h-12 rounded-xl border border-[#0f3b6e] bg-white px-5 text-sm font-bold text-[#0f3b6e] hover:bg-[#f1f5fa]">Upload Excel</button>
                  </div>
                  <h2 className="mb-3 text-sm font-bold uppercase tracking-[.12em] text-[#6d7b89]">Browse the price list</h2>
                  <div className="grid gap-3 sm:grid-cols-3">
                    {categories.map((value) => (
                      <BorderBeam key={value} size="md" colorVariant="colorful" borderRadius={16} className="block h-full w-full">
                        <button
                          type="button"
                          onClick={() => { setProductCategory(value); setProductSearch(""); setProductMode("choose"); }}
                          className="tap group arch-card flex h-full min-h-32 w-full flex-col justify-between rounded-2xl p-5 text-left hover:-translate-y-0.5 hover:border-[#0f3b6e]"
                        >
                          <strong className="text-xl text-[#0f3b6e]">{value}</strong>
                          <span className="flex items-center justify-between text-sm text-[#5c6a78]">
                            <span><strong className="tabular-nums text-[#16263a]">{new Set(catalog.filter((product) => productGroup(product) === value).map(identity)).size}</strong> products</span>
                            <span className="text-[#e04826] transition-transform duration-200 group-hover:translate-x-1" aria-hidden="true">â†’</span>
                          </span>
                        </button>
                      </BorderBeam>
                    ))}
                  </div>
                </>
              )}

              {productMode === "upload" && (
                <BorderBeam size="md" colorVariant="colorful" borderRadius={16} className="block w-full">
                  <div className={card}>
                  <button type="button" onClick={() => setProductMode("category")} className="tap mb-4 min-h-9 rounded-lg px-2 text-xs font-bold text-[#0f3b6e] hover:bg-[#f1f5fa]">â† Back to products</button>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h2 className="text-xl font-bold text-[#0f3b6e]">Upload a price list</h2>
                      <p className="mt-1.5 text-sm text-[#5c6a78]">Select an Excel or CSV file, review the products, then confirm the import. Existing prices stay in place when the file has no price.</p>
                    </div>
                    <button type="button" onClick={downloadExcelTemplate} className="tap min-h-11 rounded-xl border border-[#0f3b6e] bg-white px-4 text-xs font-bold text-[#0f3b6e] hover:bg-[#f1f5fa]">Download Excel template</button>
                  </div>
                  <div className="mt-4 rounded-xl border border-[#e7e5de] bg-[#faf9f6] px-4 py-3 text-xs text-[#425466]">
                    <p className="font-bold text-[#0f3b6e]">Expected headings</p>
                    <p className="mt-1 leading-relaxed">{EXCEL_TEMPLATE_HEADERS.join(" Â· ")}</p>
                    <p className="mt-1 text-[#6d7b89]">Multi-brand price columns (Sanica, Formul, China, Top-Choice Long, Top-Choice Short, Nigeria, Foreign) are also supported automatically.</p>
                  </div>
                  <label className="tap mt-5 block cursor-pointer rounded-xl border-2 border-dashed border-[#c9c5ba] bg-[#fcfbf9] p-6 text-center text-sm font-bold text-[#0f3b6e] hover:border-[#0f3b6e] hover:bg-[#f6f8fb]">
                    {uploadStatus.kind === "working" ? uploadStatus.message : "Select Excel file to import (.xlsx, .xls, .csv)"}
                    <input type="file" accept=".xlsx,.xls,.csv" disabled={saving} onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ""; void handleExcelUpload(file); }} className="mt-3 block w-full text-xs font-normal text-[#5c6a78]" />
                  </label>
                  {uploadFileName && <p className="mt-3 text-xs text-[#6d7b89]">File: {uploadFileName}</p>}
                  {uploadPreview && <div className="mt-4 rounded-xl border border-[#cddbec] bg-[#f1f6fc] p-4 text-sm text-[#2d3e50]">
                    <h3 className="font-bold text-[#0f3b6e]">Review import Â· {uploadPreview.products.length} variants</h3>
                    <p className="mt-1">{uploadPreview.products.filter((product) => product.priceKobo > 0).length} priced Â· {uploadPreview.products.filter((product) => product.priceKobo === 0).length} without a price Â· {uploadPreview.skippedRows} skipped rows</p>
                    {uploadPreview.missingHeadings.length > 0 && <p className="mt-2 font-semibold text-[#b93218]">Missing headings: {uploadPreview.missingHeadings.join(", ")}. Check the inferred values below before saving.</p>}
                    <div className="mt-3 max-h-52 overflow-auto rounded-lg bg-white p-2">
                      {uploadPreview.products.map((product, index) => <p key={`${index}-${product.name}`} className="border-b border-[#eceae4] px-2 py-2 last:border-0">{product.category} Â· {product.section || "General"} Â· {product.type} Â· {product.name} Â· {formatSize(product.size)} Â· {product.company} â€” {product.priceKobo > 0 ? money(product.priceKobo) : "Price needed"}</p>)}
                    </div>
                    <div className="mt-4 flex flex-wrap gap-2"><button type="button" disabled={saving} onClick={() => void confirmExcelUpload()} className="tap min-h-11 rounded-xl bg-[#0f3b6e] px-5 font-bold text-white">Confirm import</button><button type="button" onClick={() => setUploadPreview(null)} className="tap min-h-11 rounded-xl border border-[#0f3b6e] px-5 font-bold text-[#0f3b6e]">Cancel</button></div>
                  </div>}
                  {uploadStatus.kind === "working" && <p role="status" className="panel-enter mt-3 rounded-xl border border-[#cddbec] bg-[#f1f6fc] px-4 py-3 text-sm text-[#0f3b6e]">{uploadStatus.message}</p>}
                  {uploadStatus.kind === "done" && <p role="status" className="panel-enter mt-3 rounded-xl border border-[#c9e5d3] bg-[#edf8f1] px-4 py-3 text-sm text-[#245c3c]">{uploadStatus.message}</p>}
                  {uploadStatus.kind === "error" && <p role="alert" className="panel-enter mt-3 rounded-xl border border-[#f5ccc4] bg-[#fff2ef] px-4 py-3 text-sm text-[#b93218]">{uploadStatus.message}</p>}
                </div>
                </BorderBeam>
              )}

              {productMode === "choose" && (
                <>
                  <button type="button" onClick={() => setProductMode("category")} className="tap mb-4 min-h-9 rounded-lg px-2 text-xs font-bold text-[#0f3b6e] hover:bg-[#f1f5fa]">â† All groups</button>
                  <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                    <h2 className="text-xl font-bold text-[#0f3b6e]">{productCategory} products</h2>
                    <div className="flex gap-2">
                      <button type="button" onClick={() => setProductMode("upload")} className="tap min-h-10 rounded-xl border border-[#0f3b6e] bg-white px-3.5 text-xs font-bold text-[#0f3b6e] hover:bg-[#f1f5fa]">Upload Excel</button>
                      <button type="button" onClick={() => setProductMode("wizard")} className="tap min-h-10 rounded-xl bg-[#0f3b6e] px-4 text-xs font-bold text-white hover:bg-[#0c2f59]">+ Add New</button>
                    </div>
                  </div>
                  <label className={label}>Find a product<input className={field} value={productSearch} onChange={(e) => setProductSearch(e.target.value)} placeholder="Search name, type or size" /></label>
                  <div className="mt-5 grid gap-3">
                    {productRows.map(([key, variants]) => {
                      const first = variants[0];
                      return (
                        <BorderBeam key={key} size="md" colorVariant="colorful" borderRadius={16} className="block w-full">
                          <article className={card}>
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0">
                                <strong className="block text-sm text-[#0f3b6e]">{first.name}</strong>
                                <p className="mt-0.5 text-xs text-[#6d7b89]">{first.section ? `${first.section} Â· ` : ""}{first.type} Â· {formatSize(first.size)}</p>
                                {variants.some((product) => product.status === "Provisional") && <p className="mt-2 inline-block rounded-full bg-[#fff5e6] px-2.5 py-0.5 text-[11px] font-bold text-[#a85e10]">Provisional price â€” tap Edit to change</p>}
                              </div>
                              <button type="button" onClick={() => void removeProduct(key, variants)} className="tap min-h-9 shrink-0 rounded-lg px-2.5 text-xs font-bold text-[#c82829] hover:bg-[#fff1ed]">Remove</button>
                            </div>
                            <div className="mt-3 grid gap-2">
                              {variants.filter((product) => product.priceKobo > 0).map((product) => (
                                <div key={product.id} className="flex items-center justify-between gap-3 border-t border-[#eceae4] pt-2 text-sm">
                                  <span className="text-[#425466]">{formatCompany(product.company)}</span>
                                  <span className="flex items-center gap-2">
                                    <strong className="tabular-nums text-[#0f3b6e]">{money(product.priceKobo)}</strong>
                                    <button type="button" onClick={() => { setEditingId(product.id); setPriceDraft(String(product.priceKobo / 100)); }} className="tap min-h-9 rounded-lg px-2.5 text-xs font-bold text-[#e04826] hover:bg-[#fff1ed]">Edit</button>
                                  </span>
                                </div>
                              ))}
                              {variants.every((product) => product.priceKobo === 0) && (
                                <span className="mt-1 inline-block w-fit rounded-full bg-[#fff5e6] px-3 py-1 text-xs font-bold text-[#a85e10]">Price needed</span>
                              )}
                            </div>
                            {variants.some((product) => product.id === editingId) && (
                              <div className="panel-enter mt-4 flex flex-col gap-2 sm:flex-row">
                                <label className="sr-only" htmlFor="price-edit">New price</label>
                                <input id="price-edit" className={`${field} mt-0 flex-1`} inputMode="decimal" value={priceDraft} onChange={(e) => setPriceDraft(e.target.value)} />
                                <div className="flex gap-2">
                                  <button type="button" onClick={() => updatePrice(editingId)} className="tap min-h-11 flex-1 rounded-xl bg-[#0f3b6e] px-4 text-sm font-bold text-white hover:bg-[#0c2f59] sm:flex-none">Save</button>
                                  <button type="button" onClick={() => setEditingId("")} className="tap min-h-11 rounded-xl border border-[#dcd9d0] px-3 text-xs font-bold text-[#5c6a78] hover:bg-[#f4f2ec]">Cancel</button>
                                </div>
                              </div>
                            )}
                          </article>
                        </BorderBeam>
                      );
                    })}
                    {productRows.length === 0 && <BorderBeam size="md" colorVariant="colorful" borderRadius={16} className="block w-full"><p className={`${card} text-center text-sm text-[#6d7b89]`}>No products found in this group.</p></BorderBeam>}
                  </div>
                </>
              )}
            </section>
          )}

          {tab === "staff" && canManageStaff && (
            <StaffAccessPanel currentEmail={authEmail} onFeedback={setNotice} />
          )}
        </div>

        {notice && (
          <div role="status" className="panel-enter fixed bottom-32 left-1/2 z-40 w-max max-w-[calc(100%-2rem)] -translate-x-1/2 rounded-full bg-[#0f3b6e] px-5 py-3 text-xs font-bold text-white shadow-xl lg:bottom-6 lg:left-[calc(50%+9rem)]">
            {notice}
          </div>
        )}
        {shareTarget && (
          <ShareQuoteModal
            quote={shareTarget.quote}
            isSaved={shareTarget.isSaved}
            onSaveToHistory={shareTarget.isSaved ? undefined : () => saveSharedDraft(shareTarget.quote)}
            onClose={() => setShareTarget(null)}
            onFeedback={setNotice}
          />
        )}
      </main>
      </div>

      {/* Mobile Floating Total Pill + Bottom Navigation */}
      <div className="fixed inset-x-0 bottom-0 z-30 lg:hidden">
        {tab === "quote" && (
          <div className="px-3 pb-2">
            <div className="flex items-center justify-between gap-2.5 rounded-2xl bg-[#0f3b6e] px-3.5 py-2.5 text-white shadow-[0_12px_30px_rgba(15,59,110,0.35)]">
              <div className="min-w-0">
                <span className="block text-[10px] font-bold uppercase tracking-[.14em] text-[#bfd3ea]">
                  Total Â· {items.length} {items.length === 1 ? "item" : "items"}
                </span>
                <strong className="block truncate text-base tabular-nums">{money(total)}</strong>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                {customer.trim() && items.length > 0 && (
                  <button
                    type="button"
                    onClick={() => void openDraftShare()}
                    aria-label="Share quotation"
                    className="tap grid size-9 place-items-center rounded-xl bg-[#e04826] text-white shadow-xs"
                  >
                    <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2.2">
                      <circle cx="18" cy="5" r="3" />
                      <circle cx="6" cy="12" r="3" />
                      <circle cx="18" cy="19" r="3" />
                      <line x1="8.59" y1="13.51" x2="15.42" y2="17.49" />
                      <line x1="15.41" y1="6.51" x2="8.59" y2="10.49" />
                    </svg>
                  </button>
                )}
                <a href="#review-heading" className="tap flex min-h-9 items-center rounded-xl bg-white px-3.5 text-xs font-bold text-[#0f3b6e] shadow-xs">
                  Review â†’
                </a>
              </div>
            </div>
          </div>
        )}
        <nav aria-label="Main navigation" className={`grid border-t border-[#e3e1da] bg-white/95 px-2 pb-[env(safe-area-inset-bottom)] backdrop-blur-md ${canManageStaff ? "grid-cols-4" : "grid-cols-3"}`}>
          {([
            ["quote", "Quote", isQuoteActive, "quote"],
            ["products", "Products", tab === "products", "products"],
            ["history", "History", isHistoryActive, "history"],
            ...(canManageStaff ? ([["staff", "Staff", isStaffActive, "staff"]] as const) : []),
          ] as const).map(([value, name, active, icon]) => (
            <button
              key={value}
              type="button"
              onClick={() => goToTab(value)}
              aria-current={active ? "page" : undefined}
              className={`tap relative flex min-h-16 flex-col items-center justify-center gap-1 border-t-2 text-xs font-bold ${active ? "border-[#e04826] text-[#e04826]" : "border-transparent text-[#6d7b89]"}`}
            >
              <span className="relative">
                <NavIcon kind={icon} className="size-5" />
                {active && <span className="absolute -right-1.5 -top-0.5 size-2 rounded-full bg-[#e04826]" aria-hidden="true" />}
              </span>
              <span>{name}</span>
            </button>
          ))}
        </nav>
      </div>
    </div>
  );
}
