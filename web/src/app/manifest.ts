import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Crystal Water Quotation Maker",
    short_name: "Crystal Quotes",
    description: "Build Nigerian naira product quotations, manage shared prices, and export Crystal Water PDFs.",
    start_url: "/QuotationManagementSystem",
    scope: "/",
    display: "standalone",
    orientation: "portrait-primary",
    background_color: "#f9f8f5",
    theme_color: "#0f3b6e",
    icons: [
      {
        src: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
