# Quotation Maker

A private web app for approved business users to build product quotations in Nigerian naira, save them, and share branded PDFs with customers. The product reference is the supplied `Quotation_Maker_Complete.pdf`.

## Confirmed decisions

- Currency: Nigerian naira (₦).
- Multiple approved owner and staff accounts may exist.
- Owner and staff accounts have the same capabilities, including product management.
- Customers do not sign in.
- Product selection runs Category → Type → Company → Size → Quantity.
- Quotations have no discount or VAT.
- Labour, service, carriage, or other charges may be added manually. When none are added, the total is the sum of product category totals.
- Products without a listed manufacturer use `Unspecified` as the company choice.

## Current state

`web/` contains a mobile-first preview, built with Next.js, TypeScript, and Tailwind CSS. The opening screen has two primary actions: **Make a quote** and **Add a product**. Adding a product first shows **Pipes**, **Fittings**, and **General**, then offers **Upload price list** and **Add manually** within the selected category. A collapsible sidebar provides navigation and category shortcuts. The quote builder selects Category → Type → Company → Size → Quantity, then shows item, category, and grand totals. On wider screens the calculation stays beside the form; on phones the total stays above the three bottom tabs. The preview uses representative products and prices from the supplied images as demo data only. General products without supplied prices show **Price needed** until edited.

Manual product entry, price changes, quote building, optional charges, local draft saving, recently used products, and History copying work in the browser. Generating a PDF downloads the quotation, saves its product and price snapshots in History, and clears the form. History can regenerate the PDF, copy a quote, or clear one or all entries. These records are stored on the current device only. A service worker caches the app shell and static assets for repeat visits; navigation checks the network first. Excel selection is visible, but parsing and confirmation await a sample sheet. Sign-in, shared storage across devices, install prompts, and native PDF sharing are not connected yet.

`output/pdf/sample-quotation-letterhead.pdf` is a rendered example using the supplied random letterhead. Unit prices and amounts are centered in aligned columns. The same sample is linked from the quote preview. It is not a final company template.

Run it locally with:

```powershell
cd web
npm install
npm run dev
```

Open http://localhost:3000.

## Build sequence

1. Review the phone screen and sample PDF layout.
2. Add Supabase projects, schema migrations, private storage, account approval, and Row Level Security. Access policies will treat approved owner and staff accounts equally.
3. Add product management and validated Excel preview/import. Archive removed products and keep an audit log.
4. Add saved quotations. The server will calculate totals from stored decimal prices, and quotation items will store price and product snapshots.
5. Generate signed PDFs on the provided letterhead, then add phone sharing and download fallback.
6. Add monitoring, backup/restore practice, accessibility checks, security review, and deployment.

## Inputs still needed

- Final company letterhead PDF and signature file. The current letterhead is a sample only.
- Sample product Excel sheet.
- Confirmation of current product prices before populating the live catalog. Some example sheets have different prices for similar items and arithmetic mistakes.
- Approved account email addresses when authentication is configured.
- Supabase and Vercel project access when deployment begins.

The assets and credentials are intentionally absent from the repository.

