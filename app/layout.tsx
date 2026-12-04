import type { Metadata } from "next";
import { Bricolage_Grotesque, Figtree, Geist } from "next/font/google";
import "./globals.css";

const bricolage = Bricolage_Grotesque({
  variable: "--font-bricolage",
  subsets: ["latin"],
});

const figtree = Figtree({
  variable: "--font-figtree",
  subsets: ["latin"],
});

// Geist: for numbers in badges (class font-num). Its digits sit centered in a round badge.
const geist = Geist({
  variable: "--font-geist",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Webdash | Demo",
  description: "A demo of a booking and admin dashboard for a small service company. All data is made up.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="sv" className={`${bricolage.variable} ${figtree.variable} ${geist.variable} antialiased`}>
      <body className="min-h-screen font-sans">{children}</body>
    </html>
  );
}