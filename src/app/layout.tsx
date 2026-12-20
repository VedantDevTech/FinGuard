import type { Metadata } from "next";
import localFont from "next/font/local";
import { AuthProvider } from "@/features/auth/auth-context";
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
    default: "FinGuard AI — Your Money. Smarter Decisions.",
    template: "%s | FinGuard AI",
  },
  description:
    "Manage every account, track every expense, protect your savings and discover what you can safely spend with your personal AI financial guardian.",
  keywords: [
    "FinGuard AI",
    "personal finance platform",
    "safe to spend",
    "smart budgeting India",
    "multi-bank tracker",
    "AI financial advisor",
  ],
  openGraph: {
    title: "FinGuard AI — Your Money. Smarter Decisions.",
    description:
      "Manage every account, track every expense, protect your savings and discover what you can safely spend with your personal AI financial guardian.",
    type: "website",
    locale: "en_IN",
    siteName: "FinGuard AI",
  },
  robots: {
    index: true,
    follow: true,
  },
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/icon.png", type: "image/png", sizes: "128x128" },
    ],
    shortcut: ["/favicon.ico"],
    apple: [{ url: "/finguard-logo.png" }],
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
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
