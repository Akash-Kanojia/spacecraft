import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Spacecraft — Your vision. Local talent. Limitless possibilities.",
  description:
    "AI-powered custom furniture design and local carpenter marketplace built with Gemini 4, Nano Banana 3, Decisions API, and Gemini Live.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-[#FAF8F5] text-[#1F1B18] antialiased selection:bg-[#B4653A]/20">
        {children}
      </body>
    </html>
  );
}
