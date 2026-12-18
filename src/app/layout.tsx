import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  subsets: ["latin"],
  variable: "--font-geist-sans",
});

const geistMono = Geist_Mono({
  subsets: ["latin"],
  variable: "--font-geist-mono",
});

export const metadata: Metadata = {
  title: "Hojohborolo — Kernel 1.0 Judging",
  description:
    "Grand Finale judging, stage timer, and scoring for Hojohborolo (Kernel 1.0), Department of Information Technology, Jadavpur University.",
  icons: {
    icon: "/favicon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable}`}>
      <body className="min-h-screen bg-[#F7F7F4] font-sans text-[#17181A] antialiased">
        {children}
      </body>
    </html>
  );
}
