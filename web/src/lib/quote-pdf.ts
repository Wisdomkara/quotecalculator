import { PDFDocument, PDFImage, PDFPage, PDFFont, StandardFonts, rgb } from "pdf-lib";
import { formatCompany, formatSize } from "@/lib/product";

export type QuotePdfData = {
  referenceNumber?: string;
  customer: string;
  contact: string;
  projectTitle?: string;
  address?: string;
  quoteDate?: string;
  preparedBy?: string;
  vatKobo?: number;
  savedAt: string;
  items: {
    product: { name: string; type: string; size: string; company?: string; priceKobo: number };
    quantity: number;
  }[];
  charges: { label: string; amountKobo: number }[];
};

const navy = rgb(0.06, 0.20, 0.38);
const ink = rgb(0.09, 0.14, 0.21);
const muted = rgb(0.32, 0.40, 0.48);
const border = rgb(0.76, 0.82, 0.88);
const pale = rgb(0.93, 0.96, 0.99);
const stripe = rgb(0.97, 0.985, 0.995);
const accent = rgb(0.88, 0.28, 0.15);
const white = rgb(1, 1, 1);

const pageWidth = 595.28;
const pageHeight = 841.89;
const left = 42;
const right = 553;
const contentWidth = right - left;
const calcTableTop = 706;
const baseRowHeight = 28;
const twoLineRowHeight = 38;
const calcSafeBottom = 74;

const price = (kobo: number) =>
  `NGN ${(kobo / 100).toLocaleString("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const safe = (value: string) =>
  value
    .replaceAll("½", "1/2")
    .replaceAll("¼", "1/4")
    .replaceAll("¾", "3/4")
    .replaceAll("×", "x")
    .replaceAll(/[–—]/g, "-")
    .replaceAll("₦", "NGN ")
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .replace(/[^\x20-\x7E]/g, " ");

function formatFullDate(value?: string) {
  if (!value) {
    return new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
  }
  const dateOnly = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const parsed = dateOnly
    ? new Date(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3]))
    : new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
}

function formatShortDate(value?: string) {
  if (!value) {
    return new Date().toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
  }
  const dateOnly = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const parsed = dateOnly
    ? new Date(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3]))
    : new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

function clipped(value: string, font: PDFFont, size: number, maxWidth: number) {
  const clean = safe(value).trim();
  if (font.widthOfTextAtSize(clean, size) <= maxWidth) return clean;
  const suffix = "...";
  const suffixWidth = font.widthOfTextAtSize(suffix, size);
  let text = clean;
  while (text && font.widthOfTextAtSize(text, size) + suffixWidth > maxWidth) {
    text = text.slice(0, -1);
  }
  return text.trimEnd() + suffix;
}

function wrapText(value: string, font: PDFFont, size: number, maxWidth: number, maxLines?: number): string[] {
  const paragraphs = safe(value)
    .split(/\r?\n/)
    .map((line) => line.trim());
  const lines: string[] = [];

  for (const para of paragraphs) {
    if (!para) {
      if (lines.length > 0 && lines[lines.length - 1] !== "") lines.push("");
      continue;
    }
    const words = para.split(/\s+/);
    let current = "";
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
        current = candidate;
      } else {
        if (current) lines.push(current);
        if (font.widthOfTextAtSize(word, size) > maxWidth) {
          current = clipped(word, font, size, maxWidth);
        } else {
          current = word;
        }
      }
    }
    if (current) lines.push(current);
  }

  while (lines.length > 0 && lines[lines.length - 1] === "") lines.pop();

  if (maxLines && lines.length > maxLines) {
    const trimmed = lines.slice(0, maxLines);
    trimmed[maxLines - 1] = clipped(trimmed[maxLines - 1], font, size, maxWidth);
    return trimmed;
  }
  return lines;
}

function centered(page: PDFPage, text: string, x: number, y: number, font: PDFFont, size: number, color = navy) {
  const clean = safe(text);
  page.drawText(clean, { x: x - font.widthOfTextAtSize(clean, size) / 2, y, font, size, color });
}

function rightAligned(page: PDFPage, text: string, x: number, y: number, font: PDFFont, size: number, color = navy) {
  const clean = safe(text);
  page.drawText(clean, { x: x - font.widthOfTextAtSize(clean, size), y, font, size, color });
}

function stampLetterheadHeader(
  page: PDFPage,
  bold: PDFFont,
  referenceNumber: string,
  shortDate: string,
) {
  // Coordinates aligned directly onto the printed "Our Ref: ________" and "Date: ________" lines of letterhead-template.pdf
  if (referenceNumber) {
    page.drawText(clipped(referenceNumber, bold, 9.5, 128), {
      x: 96,
      y: 659,
      font: bold,
      size: 9.5,
      color: navy,
    });
  }
  if (shortDate) {
    page.drawText(clipped(shortDate, bold, 9.5, 112), {
      x: 423,
      y: 659,
      font: bold,
      size: 9.5,
      color: navy,
    });
  }
}

function drawSignatureImage(page: PDFPage, sigImage: PDFImage | null, centerX: number, bottomY: number, maxW = 136, maxH = 62) {
  if (!sigImage) return;
  const scale = Math.min(maxW / sigImage.width, maxH / sigImage.height);
  const drawW = sigImage.width * scale;
  const drawH = sigImage.height * scale;
  page.drawImage(sigImage, {
    x: centerX - drawW / 2,
    y: bottomY,
    width: drawW,
    height: drawH,
  });
}

function drawTableHeader(page: PDFPage, bold: PDFFont, topY = calcTableTop) {
  const headerH = 30;
  page.drawRectangle({ x: left, y: topY, width: contentWidth, height: headerH, color: navy });
  centered(page, "S/N", 56, topY + 11, bold, 9, white);
  page.drawText("DESCRIPTION", { x: 74, y: topY + 11, font: bold, size: 9, color: white });
  page.drawText("COMPANY", { x: 268, y: topY + 11, font: bold, size: 9, color: white });
  centered(page, "QTY", 367, topY + 11, bold, 9, white);
  rightAligned(page, "UNIT PRICE", 464, topY + 11, bold, 9, white);
  rightAligned(page, "AMOUNT", 547, topY + 11, bold, 9, white);
}

export async function makeQuotePdf(quote: QuotePdfData): Promise<Uint8Array> {
  const [templateResp, signatureResp] = await Promise.all([
    fetch("/letterhead-template.pdf"),
    fetch("/signature.png").catch(() => null),
  ]);
  if (!templateResp.ok) throw new Error("The letterhead could not be loaded.");

  const templateBytes = await templateResp.arrayBuffer();
  const signatureBytes = signatureResp && signatureResp.ok ? await signatureResp.arrayBuffer() : null;

  return buildQuotePdfFromAssets(quote, templateBytes, signatureBytes);
}

export async function buildQuotePdfFromAssets(
  quote: QuotePdfData,
  templateBytes: ArrayBuffer | Uint8Array,
  signatureBytes: ArrayBuffer | Uint8Array | null,
): Promise<Uint8Array> {
  const template = await PDFDocument.load(templateBytes);
  const document = await PDFDocument.create();
  const regular = await document.embedFont(StandardFonts.Helvetica);
  const bold = await document.embedFont(StandardFonts.HelveticaBold);
  const signatureImage = signatureBytes ? await document.embedPng(signatureBytes) : null;

  const referenceNumber = (quote.referenceNumber || "").trim();
  const fullDate = formatFullDate(quote.quoteDate || quote.savedAt);
  const shortDate = formatShortDate(quote.quoteDate || quote.savedAt);
  const projectTitle = (quote.projectTitle || "").trim() || "QUOTATION FOR SUPPLY OF MATERIALS";
  const recipient = quote.customer.trim();
  const address = (quote.address || "").trim();
  const preparedBy = (quote.preparedBy || "").trim();
  const vatKobo = Math.max(0, Math.round(quote.vatKobo || 0));

  const materialsTotal = quote.items.reduce((sum, item) => sum + item.product.priceKobo * item.quantity, 0);
  const chargesTotal = quote.charges.reduce((sum, charge) => sum + charge.amountKobo, 0);
  const total = materialsTotal + chargesTotal + vatKobo;
  const pages: PDFPage[] = [];

  // =========================================================================
  // PAGE 1: COVER PAGE (with Letterhead, Project Statement, For, At, Date, Prepared By, Signature)
  // =========================================================================
  const [coverPage] = await document.copyPages(template, [0]);
  document.addPage(coverPage);
  pages.push(coverPage);
  stampLetterheadHeader(coverPage, bold, referenceNumber, shortDate);

  let coverY = 594;
  // Eyebrow badge
  centered(coverPage, "PROJECT QUOTATION", pageWidth / 2, coverY, bold, 10, accent);
  coverY -= 10;
  coverPage.drawLine({
    start: { x: pageWidth / 2 - 48, y: coverY },
    end: { x: pageWidth / 2 + 48, y: coverY },
    thickness: 2,
    color: accent,
  });

  // Main Heading (H1): Project statement or title
  const titleFontSize = projectTitle.length > 90 ? 17 : projectTitle.length > 50 ? 19 : 22;
  const titleLineHeight = titleFontSize + 7;
  const titleLines = wrapText(projectTitle.toUpperCase(), bold, titleFontSize, contentWidth - 44, 5);
  coverY -= titleFontSize + 14;
  for (const line of titleLines) {
    centered(coverPage, line, pageWidth / 2, coverY, bold, titleFontSize, navy);
    coverY -= titleLineHeight;
  }

  // Subtle decorative divider below project title
  coverY -= 8;
  coverPage.drawLine({
    start: { x: left + 36, y: coverY },
    end: { x: right - 36, y: coverY },
    thickness: 0.9,
    color: border,
  });

  // FOR (H3): Recipient's name
  coverY -= 26;
  centered(coverPage, "FOR", pageWidth / 2, coverY, bold, 9.5, accent);
  coverY -= 22;
  const forLines = wrapText(recipient, bold, 15.5, contentWidth - 60, 2);
  for (const line of forLines) {
    centered(coverPage, line, pageWidth / 2, coverY, bold, 15.5, ink);
    coverY -= 21;
  }
  if (quote.contact && quote.contact.trim()) {
    centered(coverPage, clipped(quote.contact, regular, 10, contentWidth - 80), pageWidth / 2, coverY + 2, regular, 10, muted);
    coverY -= 16;
  }

  // AT (H4): Address
  if (address) {
    coverY -= 12;
    centered(coverPage, "AT", pageWidth / 2, coverY, bold, 9.5, accent);
    coverY -= 18;
    const atLines = wrapText(address, bold, 12.5, contentWidth - 60, 3);
    for (const line of atLines) {
      centered(coverPage, line, pageWidth / 2, coverY, bold, 12.5, navy);
      coverY -= 17;
    }
  }

  // DATE: Full date
  coverY -= 14;
  centered(coverPage, "DATE", pageWidth / 2, coverY, bold, 9.5, accent);
  coverY -= 18;
  centered(coverPage, fullDate, pageWidth / 2, coverY, bold, 12, ink);

  // Bottom Cover Block: Prepared by (H3 + Name line) & Automatic Signature
  const footerBlockTop = Math.min(coverY - 26, 286);
  const baseBlockY = Math.max(footerBlockTop, 250);
  coverPage.drawLine({
    start: { x: left + 10, y: baseBlockY + 12 },
    end: { x: right - 10, y: baseBlockY + 12 },
    thickness: 0.8,
    color: border,
  });

  // Left column: Prepared by (H3 heading) + editable name + underline
  const leftColX = left + 18;
  coverPage.drawText("Prepared by:", {
    x: leftColX,
    y: baseBlockY - 12,
    font: bold,
    size: 13.5,
    color: navy,
  });
  if (preparedBy) {
    const prepLines = wrapText(preparedBy, bold, 11.5, 220, 2);
    let prepY = baseBlockY - 34;
    for (const line of prepLines) {
      coverPage.drawText(line, { x: leftColX, y: prepY, font: bold, size: 11.5, color: ink });
      prepY -= 15;
    }
    coverPage.drawLine({
      start: { x: leftColX, y: prepY + 6 },
      end: { x: leftColX + 210, y: prepY + 6 },
      thickness: 0.9,
      color: navy,
    });
  } else {
    coverPage.drawLine({
      start: { x: leftColX, y: baseBlockY - 46 },
      end: { x: leftColX + 210, y: baseBlockY - 46 },
      thickness: 0.9,
      color: navy,
    });
    coverPage.drawText("Name / Title", {
      x: leftColX,
      y: baseBlockY - 60,
      font: regular,
      size: 8.5,
      color: muted,
    });
  }

  // Right column: Automatic signature near the bottom
  const sigCenterX = right - 106;
  const sigLineY = baseBlockY - 58;
  drawSignatureImage(coverPage, signatureImage, sigCenterX, sigLineY + 3, 145, 62);
  coverPage.drawLine({
    start: { x: sigCenterX - 82, y: sigLineY },
    end: { x: sigCenterX + 82, y: sigLineY },
    thickness: 0.9,
    color: navy,
  });
  centered(coverPage, "Authorized Signature", sigCenterX, sigLineY - 13, bold, 9, navy);

  // =========================================================================
  // PAGES 2+: PLAIN A4 BOLD CALCULATION PAGES (no letterhead — cover page only)
  // =========================================================================
  function addCalcPage(heading: string) {
    const page = document.addPage([pageWidth, pageHeight]);
    pages.push(page);

    page.drawText(heading, { x: left, y: 786, font: bold, size: 16, color: navy });
    if (referenceNumber) {
      rightAligned(page, `Ref: ${referenceNumber}`, right, 788, bold, 10, accent);
    }
    page.drawText(`For: ${clipped(recipient, bold, 10, 325)}`, {
      x: left,
      y: 766,
      font: bold,
      size: 10,
      color: ink,
    });
    rightAligned(page, fullDate, right, 766, bold, 9.5, muted);

    const subLineParts = [address, quote.contact].filter((v) => v && v.trim()).join("  |  ");
    if (subLineParts) {
      page.drawText(clipped(subLineParts, regular, 9.2, contentWidth), {
        x: left,
        y: 750,
        font: regular,
        size: 9.2,
        color: muted,
      });
    }

    // Crisp divider rule separating plain page header from table
    page.drawLine({ start: { x: left, y: 742 }, end: { x: right, y: 742 }, thickness: 1.5, color: navy });
    page.drawLine({ start: { x: left, y: 739.5 }, end: { x: right, y: 739.5 }, thickness: 0.9, color: accent });
    return page;
  }

  let page = addCalcPage("QUOTATION SCHEDULE");
  drawTableHeader(page, bold, calcTableTop);
  let y = calcTableTop;
  let rowOnPage = 0;

  for (let i = 0; i < quote.items.length; i++) {
    const item = quote.items[i];
    const companyText = item.product.company ? formatCompany(item.product.company) : "-";
    const formattedSize = formatSize(item.product.size);
    const descriptionRaw = formattedSize ? `${formattedSize} ${item.product.name}` : item.product.name;
    const descLines = wrapText(descriptionRaw, bold, 9.5, 188, 2);
    const currentRowHeight = descLines.length > 1 ? twoLineRowHeight : baseRowHeight;

    if (y - currentRowHeight < calcSafeBottom) {
      rightAligned(page, "Continued on next page...", right, y - 16, bold, 8.5, muted);
      page = addCalcPage("QUOTATION SCHEDULE (CONTINUED)");
      drawTableHeader(page, bold, calcTableTop);
      y = calcTableTop;
      rowOnPage = 0;
    }

    if (rowOnPage % 2 === 1) {
      page.drawRectangle({
        x: left,
        y: y - currentRowHeight,
        width: contentWidth,
        height: currentRowHeight,
        color: stripe,
      });
    }

    const midBaseline = y - currentRowHeight / 2 - 3.5;

    centered(page, String(i + 1), 56, midBaseline, bold, 9.5, navy);

    if (descLines.length === 1) {
      page.drawText(descLines[0], { x: 74, y: midBaseline, font: bold, size: 9.5, color: ink });
    } else {
      page.drawText(descLines[0], { x: 74, y: y - 15, font: bold, size: 9.2, color: ink });
      page.drawText(descLines[1], { x: 74, y: y - 28, font: bold, size: 9.2, color: ink });
    }

    page.drawText(clipped(companyText, regular, 9, 78), { x: 268, y: midBaseline, font: regular, size: 9, color: muted });
    centered(page, String(item.quantity), 367, midBaseline, bold, 9.5, ink);
    rightAligned(page, clipped(price(item.product.priceKobo), regular, 9, 80), 464, midBaseline, regular, 9, ink);
    rightAligned(page, clipped(price(item.product.priceKobo * item.quantity), bold, 9.5, 84), 547, midBaseline, bold, 9.5, navy);

    y -= currentRowHeight;
    rowOnPage += 1;
    page.drawLine({ start: { x: left, y }, end: { x: right, y }, thickness: 0.75, color: border });
  }

  // Summary block height calculation (Subtotal + Charges + optional VAT + Grand Total)
  const extraRows = quote.charges.length + (vatKobo > 0 ? 1 : 0);
  const totalsBlockHeight = 30 + extraRows * 22 + 86;

  if (y - totalsBlockHeight < calcSafeBottom) {
    rightAligned(page, "Totals continued on next page...", right, y - 16, bold, 8.5, muted);
    page = addCalcPage("QUOTATION SUMMARY");
    page.drawRectangle({ x: left, y: calcTableTop, width: contentWidth, height: 28, color: navy });
    page.drawText("SUMMARY & ADDITIONAL CHARGES", { x: left + 12, y: calcTableTop + 10, font: bold, size: 9.5, color: white });
    y = calcTableTop;
  }

  const summaryStartY = y;

  y -= 24;
  rightAligned(page, "Materials Subtotal", 436, y, bold, 10, ink);
  rightAligned(page, price(materialsTotal), right - 6, y, bold, 10, navy);

  for (const charge of quote.charges) {
    if (y - 24 < calcSafeBottom + 60) {
      rightAligned(page, "Continued on next page...", right, y - 16, bold, 8.5, muted);
      page = addCalcPage("QUOTATION SUMMARY (CONTINUED)");
      y = calcTableTop + 14;
    }
    y -= 22;
    rightAligned(page, clipped(charge.label, bold, 10, 220), 436, y, bold, 10, muted);
    rightAligned(page, price(charge.amountKobo), right - 6, y, bold, 10, ink);
  }

  if (vatKobo > 0) {
    if (y - 24 < calcSafeBottom + 60) {
      rightAligned(page, "Continued on next page...", right, y - 16, bold, 8.5, muted);
      page = addCalcPage("QUOTATION SUMMARY (CONTINUED)");
      y = calcTableTop + 14;
    }
    y -= 22;
    rightAligned(page, "VAT", 436, y, bold, 10, muted);
    rightAligned(page, price(vatKobo), right - 6, y, bold, 10, ink);
  }

  if (y - 68 < calcSafeBottom) {
    page = addCalcPage("QUOTATION SUMMARY (CONTINUED)");
    y = calcTableTop + 14;
  }

  y -= 14;
  const grandTotalBoxBottom = y - 34;
  page.drawRectangle({
    x: 278,
    y: grandTotalBoxBottom,
    width: right - 278,
    height: 34,
    color: pale,
    borderColor: navy,
    borderWidth: 1.2,
  });
  page.drawText("GRAND TOTAL", { x: 290, y: y - 22, font: bold, size: 12, color: navy });
  rightAligned(page, price(total), right - 10, y - 22, bold, 12.5, navy);

  y -= 48;
  rightAligned(
    page,
    vatKobo > 0 ? "VAT included above." : "No VAT applied.",
    right - 6,
    y,
    bold,
    8.5,
    muted,
  );

  // Automatic Signature block on the left side alongside the totals/Grand Total box so it never orphans onto a blank page
  const finalSigCenterX = left + 96;
  const finalSigLineY = Math.max(calcSafeBottom + 20, Math.min(grandTotalBoxBottom + 2, summaryStartY - 70));
  drawSignatureImage(page, signatureImage, finalSigCenterX, finalSigLineY + 3, 136, 56);
  page.drawLine({
    start: { x: finalSigCenterX - 80, y: finalSigLineY },
    end: { x: finalSigCenterX + 80, y: finalSigLineY },
    thickness: 0.9,
    color: navy,
  });
  centered(page, "Authorized Signature", finalSigCenterX, finalSigLineY - 12, bold, 8.5, navy);
  if (preparedBy) {
    centered(page, clipped(preparedBy, regular, 8.5, 175), finalSigCenterX, finalSigLineY - 23, regular, 8.5, muted);
  }

  const pageCount = pages.length;
  pages.forEach((entry, index) => {
    const pageNumY = index === 0 ? 140 : 36;
    centered(entry, `Page ${index + 1} of ${pageCount}`, pageWidth / 2, pageNumY, bold, 8.5, muted);
  });

  return document.save();
}
