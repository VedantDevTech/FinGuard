import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";

const geistSans = localFont({
  src: "./fonts/GeistVF.woff2",
  variable: "--font-geist-sans",
  weight: "100 900",
  display: "swap",
});

const geistMono = localFont({
  src: "./fonts/GeistMonoVF.woff2",
  variable: "--font-geist-mono",
  weight: "100 900",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "FinGuard AI — Know What You Can Truly Afford",
    template: "%s | FinGuard AI",
  },
  description:
    "Your bank balance isn't your spending balance. Consolidate accounts, cards, bills, EMIs, and protected savings to discover what you can safely spend before payday — powered by Google Gemini.",
  keywords: [
    "FinGuard AI",
    "safe to spend",
    "personal finance India",
    "salary budget planner",
    "UPI expense tracker",
    "EMI affordability calculator",
    "Google Gemini finance",
  ],
  openGraph: {
    title: "FinGuard AI — Know What You Can Truly Afford",
    description:
      "Bring your accounts, cards, bills, and savings together. Discover what you can safely spend before your next payday with your AI financial guardian.",
    type: "website",
    locale: "en_IN",
    siteName: "FinGuard AI",
  },
  robots: {
    index: true,
    follow: true,
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable}`}>
      <body className="antialiased selection:bg-[#00B44C]/15 selection:text-[#041335]">
        {children}
      </body>
    </html>
  );
}
