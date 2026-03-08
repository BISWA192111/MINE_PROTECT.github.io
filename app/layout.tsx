import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({ subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Mine Roof AI | TeXmin",
  description:
    "AI-Based Mine Roof Collapse Prediction System for Underground Coal Mines in India",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className={`${inter.className} bg-mine-bg text-mine-text`}>
        {children}
      </body>
    </html>
  );
}
