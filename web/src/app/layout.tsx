import type { Metadata, Viewport } from "next";
import "./globals.css";
import ServiceWorker from "./service-worker";
import { ThemeProvider } from "./theme-provider";
import { InstallProvider } from "./install-prompt";

export const metadata: Metadata = {
  applicationName: "Crystal Water Quotation Maker",
  title: "Crystal Water Engineering Services Ltd",
  description: "Crystal Water Engineering Services Ltd — Water Engineering, Building Construction, Agro-Allied, Marine Works, and Building Materials.",
  appleWebApp: {
    capable: true,
    title: "Crystal Quotes",
    statusBarStyle: "default",
  },
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
};

export const viewport: Viewport = {
  themeColor: "#0f3b6e",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        <ThemeProvider>
          <InstallProvider>
            <ServiceWorker />
            {children}
          </InstallProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
