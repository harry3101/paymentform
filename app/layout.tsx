import type { Metadata, Viewport } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import CookieConsent from "@/components/CookieConsent";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const jetbrains = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains",
  display: "swap",
});

export const metadata: Metadata = {
  title: "SOC Arena — Curious Rabit presents",
  description:
    "Phase 1 career guidance workshop and Phase 2 SOC Arena Hackathon. Presented by Curious Rabit.",
  icons: {
    icon: [
      { url: "/favicon.ico" },
      { url: "/curious-rabit-logo.png", type: "image/png" },
    ],
    apple: "/curious-rabit-logo.png",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#6a1b9a",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className={`${inter.variable} ${jetbrains.variable} antialiased`}>
        {children}
        <CookieConsent />
      </body>
    </html>
  );
}
