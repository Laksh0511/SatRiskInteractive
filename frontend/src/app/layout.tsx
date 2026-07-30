import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "SatRisk Interactive",
  description: "CelesTrak-backed orbital conjunction dashboard"
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
