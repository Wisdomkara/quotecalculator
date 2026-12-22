import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  async redirects() {
    return [
      {
        source: "/quotationmanagementsystem",
        destination: "/QuotationManagementSystem",
        permanent: false,
      },
      {
        source: "/quotationmanagementsystem/:path*",
        destination: "/QuotationManagementSystem/:path*",
        permanent: false,
      },
      {
        source: "/QuotationManagement",
        destination: "/QuotationManagementSystem",
        permanent: false,
      },
      {
        source: "/quotationmanagement",
        destination: "/QuotationManagementSystem",
        permanent: false,
      },
      {
        source: "/qms",
        destination: "/QuotationManagementSystem",
        permanent: false,
      },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
