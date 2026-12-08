import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "LTSE: Know what's actually in your wallet",
  description:
    "LTSE reads every token's live on-chain security and liquidity signals on Solana. No transaction, no signature. Just a public address.",
  openGraph: {
    title: "LTSE: Know what's actually in your wallet",
    description:
      "Live on-chain security and liquidity signals for every token in a Solana wallet. Read-only, no signature required.",
    type: "website",
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
