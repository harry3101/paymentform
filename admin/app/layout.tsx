import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Admin · Student Participation",
  description: "Payments and banner management",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
