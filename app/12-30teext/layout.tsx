import type { Metadata } from "next";
import "./admin-panel.css";

export const metadata: Metadata = {
  title: "Console",
  robots: { index: false, follow: false },
};

export default function OpsLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return <div className="ops-shell">{children}</div>;
}
