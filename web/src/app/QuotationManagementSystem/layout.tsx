import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Crystal Water · Quotation Management System",
  description: "Build Nigerian naira product quotations, manage shared prices, and export Crystal Water PDFs.",
};

export default function QuotationManagementLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return children;
}
