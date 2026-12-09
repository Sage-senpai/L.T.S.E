import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { WalletProviders } from "./components/WalletProviders";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const siteUrl = process.env.VERCEL_URL
  ? `https://${process.env.VERCEL_URL}`
  : "http://localhost:3000";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: "LTSE: Know what's actually in your wallet",
  description:
    "LTSE reads every token's live on-chain security and liquidity signals on Solana. No transaction, no signature. Just a public address.",
  keywords: [
    "Solana",
    "wallet scanner",
    "token security",
    "rug check",
    "on-chain analysis",
    "liquidity check",
  ],
  openGraph: {
    title: "LTSE: Know what's actually in your wallet",
    description:
      "Live on-chain security and liquidity signals for every token in a Solana wallet. Read-only, no signature required.",
    type: "website",
    siteName: "LTSE",
  },
  twitter: {
    card: "summary_large_image",
    title: "LTSE: Know what's actually in your wallet",
    description:
      "Live on-chain security and liquidity signals for every token in a Solana wallet. Read-only, no signature required.",
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <a
          href="#scanner"
          className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-sm focus:bg-zinc-900 focus:px-3 focus:py-2 focus:font-mono focus:text-xs focus:text-zinc-50 dark:focus:bg-zinc-100 dark:focus:text-zinc-900"
        >
          skip to scanner
        </a>
        <WalletProviders>{children}</WalletProviders>
      </body>
    </html>
  );
}
