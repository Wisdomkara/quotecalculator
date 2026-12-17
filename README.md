# Quotation Maker

A private web app for approved business users to build product quotations in Nigerian naira, save them, and share branded PDFs with customers. The product reference is the supplied `Quotation_Maker_Complete.pdf`.

## Confirmed decisions

- Currency: Nigerian naira (₦).
- Multiple approved owner and staff accounts may exist.
- Owner and staff accounts have the same capabilities, including product management.
- Customers do not sign in.
- Product selection follows the PPR, PVC, or General group, then the available section, type, size, product, price option, and quantity.
- Quotations have no discount or VAT.
- Labour, service, carriage, or other charges may be added manually. When none are added, the total is the sum of product category totals.
- Products without a listed manufacturer use `Unspecified` as the company choice.

## Current state

`web/` contains a mobile-first app, built with Next.js, TypeScript, and Tailwind CSS. The opening screen has two primary actions: **Make a quote** and **Add New Product**. The product wizard asks one question at a time and follows the selected PPR, PVC, or General path. Existing options are selectable, and type, size, and product names can be entered. It checks for an existing product, shows its prices, and updates that product instead of making a duplicate. At least one price is required. The product catalogue can also be browsed and products removed. The quote builder uses the same groups and displays item, group, and grand totals. On wider screens the calculation stays beside the form; on phones the total stays above the three bottom tabs.

The supplied `Plumbing_Price_List.xlsx` is imported as the initial catalogue. Its repeated rows are deduplicated. Prices marked as placeholders in the workbook remain unpriced and cannot be quoted until updated. The `scripts/import_price_list.py` script regenerates `web/src/data/price-list.json` from that workbook. General products without supplied prices also show **Price needed**. Prices from the older example images are no longer the initial catalogue.

Manual product entry, price changes, quote building, optional charges, local draft saving, recently used products, and History copying work in the browser. Generating a PDF downloads the quotation, saves its product and price snapshots in History, and clears the form. History can regenerate the PDF, copy a quote, or clear one or all entries. These records are stored on the current device only. A service worker caches the app shell and static assets for repeat visits; navigation checks the network first. Selecting another Excel file does not import it yet. Sign-in, shared storage across devices, install prompts, and native PDF sharing are not connected yet.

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
- Confirmation of current product prices before using them for live customer quotations. The supplied workbook explicitly marks some prices as placeholders.
- Approved account email addresses when authentication is configured.
- Supabase and Vercel project access when deployment begins.

The assets and credentials are intentionally absent from the repository.

