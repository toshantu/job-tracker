import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { SESSION_HINT_SCRIPT } from "@/lib/session-hint";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Job Tracker",
  description: "Keep each job application, its interviews and the CV you sent in one place.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // The script may add an attribute to <html> before React starts, which React would report as a mismatch
    // with the HTML it expects. suppressHydrationWarning covers this one element, not what is inside it.
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: SESSION_HINT_SCRIPT }} />
      </head>
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
