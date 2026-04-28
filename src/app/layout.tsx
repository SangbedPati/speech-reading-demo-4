import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "SpeedRead — RSVP Speed Reading",
  description: "Read faster with one-word-at-a-time RSVP reading. Upload PDF, DOCX, or paste text.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="bg-[#0b0f0d] text-slate-100 antialiased">{children}</body>
    </html>
  );
}
