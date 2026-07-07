import type { Metadata } from "next";
import { Fraunces, Hanken_Grotesk } from "next/font/google";
import localFont from "next/font/local";
import "./globals.css";

// Editorial display serif — characterful, optical, used with restraint.
const display = Fraunces({
  variable: "--ff-display",
  subsets: ["latin"],
  display: "swap",
  style: ["normal", "italic"],
});

// Quiet humanist body — warmer and less ubiquitous than Inter.
const body = Hanken_Grotesk({
  variable: "--ff-body",
  subsets: ["latin"],
  display: "swap",
});

// The signature face: a self-hosted pixel terminal mono carrying all data/labels.
const mono = localFont({
  src: "./fonts/DepartureMono-Regular.woff2",
  variable: "--ff-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "CereBro",
  description: "Read the world's sentiment off the wire.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${display.variable} ${body.variable} ${mono.variable} h-full`}
    >
      <body className="grain vignette min-h-full">{children}</body>
    </html>
  );
}
