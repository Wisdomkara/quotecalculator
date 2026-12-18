import { PDFDocument, PDFPage, PDFFont, StandardFonts, rgb } from "pdf-lib";
import { formatCompany } from "@/lib/product";

export type QuotePdfData = {
  customer: string;
  contact: string;
  savedAt: string;
  items: {
    product: { name: string; type: string; size: string; company?: string; priceKobo: number };
    quantity: number;
  }[];
  charges: { label: string; amountKobo: number }[];
};

const navy = rgb(0.07, 0.20, 0.33);
const muted = rgb(0.38, 0.47, 0.55);
const border = rgb(0.84, 0.89, 0.92);
const pale = rgb(0.94, 0.97, 0.98);
const stripe = rgb(0.985, 0.99, 0.995);
const accent = rgb(0.06, 0.56, 0.63);

const width = 595.28;
const left = 50;
const right = 545;
const tableTop = 524;
const rowHeight = 26;
const safeBottom = 172;

const price = (kobo: number) =>
  `NGN ${(kobo / 100).toLocaleString("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const safe = (value: string) =>
  value
    .replaceAll("½", "1/2")
    .replaceAll("¼", "1/4")
    .replaceAll("¾", "3/4")
    .replaceAll(/[–—]/g, "-")
    .replaceAll("₦", "NGN")
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .replace(/[^\x20-\x7E]/g, "?");

function clipped(value: string, font: PDFFont, size: number, maxWidth: number) {
  const clean = safe(value);
  if (font.widthOfTextAtSize(clean, size) <= maxWidth) return clean;
  const suffix = "...";
  const suffixWidth = font.widthOfTextAtSize(suffix, size);
  let text = clean;
  while (text && font.widthOfTextAtSize(text, size) + suffixWidth > maxWidth) {
    text = text.slice(0, -1);
  }
  return text.trimEnd() + suffix;
}

function centered(page: PDFPage, text: string, x: number, y: number, font: PDFFont, size: number, color = navy) {
  page.drawText(text, { x: x - font.widthOfTextAtSize(text, size) / 2, y, font, size, color });
}

function rightAligned(page: PDFPage, text: string, x: number, y: number, font: PDFFont, size: number, color = navy) {
  page.drawText(text, { x: x - font.widthOfTextAtSize(text, size), y, font, size, color });
}

function drawTableHeader(page: PDFPage, bold: PDFFont) {
  page.drawRectangle({ x: left, y: tableTop, width: right - left, height: 30, color: pale });
  centered(page, "S/N", 64, tableTop + 11, bold, 8.5);
  page.drawText("DESCRIPTION", { x: 80, y: tableTop + 11, font: bold, size: 8.5, color: navy });
  page.drawText("COMPANY", { x: 258, y: tableTop + 11, font: bold, size: 8.5, color: navy });
  centered(page, "QTY", 364, tableTop + 11, bold, 8.5);
  centered(page, "UNIT PRICE", 420, tableTop + 11, bold, 8.5);
  centered(page, "AMOUNT", 503, tableTop + 11, bold, 8.5);
  page.drawLine({ start: { x: left, y: tableTop }, end: { x: right, y: tableTop }, thickness: 0.7, color: border });
}

export async function makeQuotePdf(quote: QuotePdfData): Promise<Uint8Array> {
  const response = await fetch("/letterhead-template.pdf");
  if (!response.ok) throw new Error("The letterhead could not be loaded.");
  const template = await PDFDocument.load(await response.arrayBuffer());
  const document = await PDFDocument.create();
  const regular = await document.embedFont(StandardFonts.Helvetica);
  const bold = await document.embedFont(StandardFonts.HelveticaBold);

  const materialsTotal = quote.items.reduce((sum, item) => sum + item.product.priceKobo * item.quantity, 0);
  const total = materialsTotal + quote.charges.reduce((sum, charge) => sum + charge.amountKobo, 0);
  const formattedDate = new Date(quote.savedAt).toLocaleDateString("en-NG");
  const pages: PDFPage[] = [];

  async function addPage(heading: string) {
    const [page] = await document.copyPages(template, [0]);
    document.addPage(page);
    pages.push(page);
    page.drawText(heading, { x: left, y: 608, font: bold, size: 16, color: navy });
    rightAligned(page, formattedDate, right, 611, regular, 9, muted);
    page.drawText(`Prepared for: ${clipped(quote.customer, regular, 9, 390)}`, { x: left, y: 588, font: regular, size: 9, color: muted });
    if (quote.contact) {
      page.drawText(clipped(quote.contact, regular, 9, 450), { x: left, y: 574, font: regular, size: 9, color: muted });
    }
    return page;
  }

  let page = await addPage("QUOTATION");
  drawTableHeader(page, bold);
  let y = tableTop;
  let rowOnPage = 0;

  for (let i = 0; i < quote.items.length; i++) {
    if (y - rowHeight < safeBottom) {
      rightAligned(page, "Continued on next page...", right, y - 14, regular, 8, muted);
      page = await addPage("QUOTATION (CONTINUED)");
      drawTableHeader(page, bold);
      y = tableTop;
      rowOnPage = 0;
    }

    const item = quote.items[i];
    if (rowOnPage % 2 === 1) {
      page.drawRectangle({ x: left, y: y - rowHeight, width: right - left, height: rowHeight, color: stripe });
    }
    const baseline = y - 17;
    const companyText = item.product.company ? formatCompany(item.product.company) : "-";
    const descriptionText = `${item.product.size} ${item.product.name}`;

    centered(page, String(i + 1), 64, baseline, regular, 8.5);
    page.drawText(clipped(descriptionText, regular, 8.5, 172), { x: 80, y: baseline, font: regular, size: 8.5, color: navy });
    page.drawText(clipped(companyText, regular, 8, 88), { x: 258, y: baseline, font: regular, size: 8, color: muted });
    centered(page, String(item.quantity), 364, baseline, regular, 8.5);
    centered(page, clipped(price(item.product.priceKobo), regular, 8, 78), 420, baseline, regular, 8);
    centered(page, clipped(price(item.product.priceKobo * item.quantity), regular, 8, 82), 503, baseline, regular, 8);

    y -= rowHeight;
    rowOnPage += 1;
    page.drawLine({ start: { x: left, y }, end: { x: right, y }, thickness: 0.6, color: border });
  }

  // Keep the summary block (subtotal, charges, and grand total) well above the letterhead footer.
  const summaryBlockHeight = 24 + 20 + quote.charges.length * 20 + 54;
  if (y - summaryBlockHeight < safeBottom) {
    rightAligned(page, "Totals continued on next page...", right, y - 14, regular, 8, muted);
    page = await addPage("QUOTATION SUMMARY");
    page.drawRectangle({ x: left, y: 526, width: right - left, height: 26, color: pale });
    page.drawText("SUMMARY & ADDITIONAL CHARGES", { x: left + 10, y: 535, font: bold, size: 9, color: navy });
    page.drawLine({ start: { x: left, y: 526 }, end: { x: right, y: 526 }, thickness: 0.7, color: border });
    y = 526;
  }

  y -= 24;
  rightAligned(page, "Materials subtotal", 430, y, regular, 9, muted);
  rightAligned(page, price(materialsTotal), right, y, regular, 9, muted);

  for (const charge of quote.charges) {
    if (y - 22 < safeBottom + 48) {
      rightAligned(page, "Continued on next page...", right, y - 16, regular, 8, muted);
      page = await addPage("QUOTATION SUMMARY (CONTINUED)");
      y = 548;
    }
    y -= 20;
    rightAligned(page, clipped(charge.label, regular, 9, 210), 430, y, regular, 9, muted);
    rightAligned(page, price(charge.amountKobo), right, y, regular, 9, muted);
  }

  if (y - 54 < safeBottom) {
    page = await addPage("QUOTATION SUMMARY (CONTINUED)");
    y = 548;
  }

  y -= 16;
  page.drawLine({ start: { x: 310, y }, end: { x: right, y }, thickness: 1, color: accent });
  y -= 22;
  rightAligned(page, "GRAND TOTAL", 430, y, bold, 11);
  rightAligned(page, price(total), right, y, bold, 11);
  y -= 16;
  rightAligned(page, "No discount or VAT applied.", right, y, regular, 8, muted);

  const pageCount = pages.length;
  pages.forEach((entry, index) => {
    centered(entry, `Page ${index + 1} of ${pageCount}`, width / 2, 140, regular, 8, muted);
  });

  return document.save();
}
