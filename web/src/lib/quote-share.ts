import { formatCompany } from "@/lib/product";
import { makeQuotePdf } from "@/lib/quote-pdf";
import type { SavedQuote } from "@/lib/shared-data";

const money = (kobo: number) =>
  new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN" }).format(kobo / 100);

export function quoteTotals(quote: SavedQuote) {
  const materialsTotal = quote.items.reduce((sum, item) => sum + item.product.priceKobo * item.quantity, 0);
  const chargesTotal = quote.charges.reduce((sum, charge) => sum + charge.amountKobo, 0);
  return { materialsTotal, chargesTotal, grandTotal: materialsTotal + chargesTotal };
}

export function quoteFileName(quote: SavedQuote) {
  const slug = quote.customer
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 32);
  return `crystal-water-quotation-${slug || quote.id.slice(0, 8)}.pdf`;
}

export function formatQuoteSummary(quote: SavedQuote) {
  const { materialsTotal, grandTotal } = quoteTotals(quote);
  const date = new Date(quote.savedAt).toLocaleDateString("en-NG");
  const lines = [
    "CRYSTAL WATER ENGINEERING SERVICES LTD",
    `Quotation for: ${quote.customer}`,
    `Date: ${date}`,
    "",
    ...quote.items.map((item, idx) => {
      const brand = item.product.company && item.product.company !== "Standard"
        ? ` (${formatCompany(item.product.company)})`
        : "";
      return `${idx + 1}. ${item.product.size} ${item.product.name}${brand} × ${item.quantity} — ${money(item.product.priceKobo * item.quantity)}`;
    }),
    "",
    `Materials subtotal: ${money(materialsTotal)}`,
    ...quote.charges.map((charge) => `${charge.label}: ${money(charge.amountKobo)}`),
    `GRAND TOTAL: ${money(grandTotal)}`,
    "No discount or VAT applied.",
  ];
  return lines.join("\n");
}

export function extractContact(contact: string) {
  const trimmed = contact.trim();
  if (!trimmed) return { email: "", phone: "", waPhone: "" };
  const emailMatch = trimmed.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
  const email = emailMatch ? emailMatch[0] : "";
  const digits = trimmed.replace(/[^\d+]/g, "");
  const plainDigits = digits.replace(/\D/g, "");
  let waPhone = "";
  if (plainDigits.length >= 10 && plainDigits.length <= 15) {
    // Normalize Nigerian local numbers (e.g. 08012345678 -> 2348012345678) for wa.me
    waPhone = plainDigits.length === 11 && plainDigits.startsWith("0")
      ? `234${plainDigits.slice(1)}`
      : plainDigits;
  }
  const phone = plainDigits.length >= 7 ? digits : "";
  return { email, phone, waPhone };
}

export function buildShareLinks(quote: SavedQuote) {
  const subject = `Crystal Water Quotation — ${quote.customer}`;
  const body = formatQuoteSummary(quote);
  const { email, phone, waPhone } = extractContact(quote.contact);

  const whatsappUrl = waPhone
    ? `https://wa.me/${waPhone}?text=${encodeURIComponent(body)}`
    : `https://wa.me/?text=${encodeURIComponent(body)}`;
  const mailtoUrl = `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  const gmailUrl = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(email)}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  const telegramUrl = `https://t.me/share/url?url=${encodeURIComponent(" ")}&text=${encodeURIComponent(body)}`;
  const smsUrl = `sms:${phone}?body=${encodeURIComponent(body)}`;

  return { subject, body, email, phone, whatsappUrl, mailtoUrl, gmailUrl, telegramUrl, smsUrl };
}

export async function createQuotePdfFile(quote: SavedQuote) {
  const bytes = await makeQuotePdf(quote);
  const filename = quoteFileName(quote);
  const blob = new Blob([new Uint8Array(bytes)], { type: "application/pdf" });
  const file = new File([blob], filename, { type: "application/pdf" });
  return { bytes, blob, file, filename };
}
