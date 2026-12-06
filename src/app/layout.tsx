import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Fix-My-Ledger",
  description:
    "Zero-friction, offline-first shared expense tracker with fixed-point financial precision.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className="min-h-dvh font-sans antialiased">{children}</body>
    </html>
  );
}
