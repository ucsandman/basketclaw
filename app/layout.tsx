import type { Metadata } from "next";
import { IBM_Plex_Mono, IBM_Plex_Sans, Unbounded } from "next/font/google";
import "./globals.css";

const unbounded = Unbounded({ variable: "--font-unbounded", subsets: ["latin"], weight: ["700", "900"] });
const plexSans = IBM_Plex_Sans({ variable: "--font-plex-sans", subsets: ["latin"], weight: ["400", "500", "600"] });
const plexMono = IBM_Plex_Mono({ variable: "--font-plex-mono", subsets: ["latin"], weight: ["400", "500"] });

export const metadata: Metadata = {
  metadataBase: new URL("https://basketclaw.vercel.app"),
  title: "BasketClaw · say what you want to own, an agent builds it, a human approves it",
  description:
    "Plain-words intent to a basket of Coinbase tokenized stocks on Base. Live Chainlink NAV, B20 pause and multiplier checks, Aerodrome quotes, and a DashClaw human approval gate before any execution material is released.",
  other: { "base:app_id": "6a981b8ccfa2c998e36b5aed" }, // Base dashboard domain verification (Builder Code attribution)
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${unbounded.variable} ${plexSans.variable} ${plexMono.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
