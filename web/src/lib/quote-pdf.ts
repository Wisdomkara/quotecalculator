import { PDFDocument, PDFPage, PDFFont, StandardFonts, rgb } from "pdf-lib";

export type QuotePdfData = {
  customer: string;
  contact: string;
  savedAt: string;
  items: { product: { name: string; type: string; size: string; priceKobo: number }; quantity: number }[];
  charges: { label: string; amountKobo: number }[];
};

const navy = rgb(0.07, 0.20, 0.33);
const muted = rgb(0.38, 0.47, 0.55);
const border = rgb(0.84, 0.89, 0.92);
const pale = rgb(0.94, 0.97, 0.98);
const width = 595.28;
const left = 50;
const right = 545;
const rowsPerPage = 10;
const rowHeight = 27;
const tableTop = 524;
const price = (kobo: number) => `NGN ${(kobo / 100).toLocaleString("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const safe = (value: string) => value.replaceAll("½", "1/2").replaceAll("¼", "1/4").replaceAll("¾", "3/4").replaceAll(/[–—]/g, "-").replaceAll("₦", "NGN").normalize("NFKD").replace(/\p{M}/gu, "").replace(/[^\x20-\x7E]/g, "?");
function clipped(value: string, font: PDFFont, size: number, maxWidth: number) {
  let text = safe(value);
  while (text && font.widthOfTextAtSize(text, size) > maxWidth) text = text.slice(0, -1);
  return text === safe(value) ? text : text.trimEnd() + "…".replace("…", "...");
}
function centered(page: PDFPage, text: string, x: number, y: number, font: PDFFont, size: number) {
  page.drawText(text, { x: x - font.widthOfTextAtSize(text, size) / 2, y, font, size, color: navy });
}
function rightAligned(page: PDFPage, text: string, x: number, y: number, font: PDFFont, size: number, color = navy) {
  page.drawText(text, { x: x - font.widthOfTextAtSize(text, size), y, font, size, color });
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
  const itemPages = Math.max(1, Math.ceil(quote.items.length / rowsPerPage));
  const lastRows = quote.items.length % rowsPerPage || Math.min(quote.items.length, rowsPerPage);
  const totalsBottom = tableTop - lastRows * rowHeight - 22 - quote.charges.length * 20 - 17 - 23;
  const pageCount = itemPages + (totalsBottom < 158 ? 1 : 0);

  for (let pageIndex = 0; pageIndex < pageCount; pageIndex++) {
    const [page] = await document.copyPages(template, [0]);
    document.addPage(page);
    page.drawText("QUOTATION", { x: left, y: 608, font: bold, size: 17, color: navy });
    rightAligned(page, new Date(quote.savedAt).toLocaleDateString("en-NG"), right, 611, regular, 9, muted);
    page.drawText(`Prepared for: ${clipped(quote.customer, regular, 9, 390)}`, { x: left, y: 588, font: regular, size: 9, color: muted });
    if (quote.contact) page.drawText(clipped(quote.contact, regular, 9, 450), { x: left, y: 574, font: regular, size: 9, color: muted });
    const group = quote.items.slice(pageIndex * rowsPerPage, (pageIndex + 1) * rowsPerPage);
    if (group.length > 0) {
      page.drawRectangle({ x: left, y: tableTop, width: right - left, height: 32, color: pale });
      centered(page, "S/N", 69, tableTop + 12, bold, 9);
      page.drawText("DESCRIPTION", { x: 89, y: tableTop + 12, font: bold, size: 9, color: navy });
      centered(page, "QTY", 360, tableTop + 12, bold, 9);
      centered(page, "UNIT PRICE", 433, tableTop + 12, bold, 9);
      centered(page, "AMOUNT", 510, tableTop + 12, bold, 9);
      page.drawLine({ start: { x: left, y: tableTop }, end: { x: right, y: tableTop }, thickness: 0.7, color: border });
    }
    let y = group.length > 0 ? tableTop : 550;
    group.forEach((item, index) => {
      if (index % 2 === 1) page.drawRectangle({ x: left, y: y - rowHeight, width: right - left, height: rowHeight, color: rgb(0.985, 0.99, 0.995) });
      const baseline = y - 18;
      centered(page, String(pageIndex * rowsPerPage + index + 1), 69, baseline, regular, 9);
      page.drawText(clipped(`${item.product.size} ${item.product.name}`, regular, 9, 237), { x: 89, y: baseline, font: regular, size: 9, color: navy });
      centered(page, String(item.quantity), 360, baseline, regular, 9);
      centered(page, price(item.product.priceKobo), 433, baseline, regular, 8);
      centered(page, price(item.product.priceKobo * item.quantity), 510, baseline, regular, 8);
      y -= rowHeight;
      page.drawLine({ start: { x: left, y }, end: { x: right, y }, thickness: 0.6, color: border });
    });
    if (pageIndex === pageCount - 1) {
      y -= 22;
      rightAligned(page, "Materials subtotal", 430, y, regular, 9, muted);
      rightAligned(page, price(materialsTotal), right, y, regular, 9, muted);
      for (const charge of quote.charges) {
        y -= 20;
        rightAligned(page, clipped(charge.label, regular, 9, 130), 430, y, regular, 9, muted);
        rightAligned(page, price(charge.amountKobo), right, y, regular, 9, muted);
      }
      y -= 17;
      page.drawLine({ start: { x: 330, y }, end: { x: right, y }, thickness: 1, color: rgb(0.06, 0.56, 0.63) });
      y -= 23;
      rightAligned(page, "GRAND TOTAL", 430, y, bold, 11);
      rightAligned(page, price(total), right, y, bold, 11);
    }
    centered(page, `Page ${pageIndex + 1} of ${pageCount}`, width / 2, 140, regular, 8);
  }
  return document.save();
}
