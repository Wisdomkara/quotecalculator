import type { Metadata } from "next";
import "./globals.css";
import ServiceWorker from "./service-worker";

export const metadata: Metadata = {
  title: "Quotation Maker",
  description: "Create clear, accurate product quotations for customers.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body><ServiceWorker />{children}</body></html>;
}
