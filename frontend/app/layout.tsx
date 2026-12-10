import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";
import ThemeProvider from "@/components/ThemeProvider";
import AuthProvider from "@/components/AuthProvider";
import ChatGate from "@/components/ChatGate";

export const metadata: Metadata = {
  title: { default: "BankPulse | Know who will say yes before you call", template: "%s | BankPulse" },
  description: "BankPulse ranks bank customers by their chance to subscribe to a term deposit and explains every score. Upload a CSV and get a ranked call list.",
  icons: { icon: "/favicon.svg" },
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: [{ media: "(prefers-color-scheme: dark)", color: "#070b14" }, { media: "(prefers-color-scheme: light)", color: "#f7f9fc" }] };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="min-h-screen font-sans">
        <ThemeProvider><AuthProvider>{children}<ChatGate /></AuthProvider></ThemeProvider>
      </body>
    </html>
  );
}
