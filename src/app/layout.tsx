import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import localFont from "next/font/local";
import "./globals.css";
import { Sidebar } from "@/components/sidebar";
import { Toaster } from "@/components/toaster";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const windsor = localFont({
  src: "../../public/fonts/WindsorProBold.ttf",
  variable: "--font-windsor",
});

export const metadata: Metadata = {
  title: "BrewHub · Munger Brewing",
  description: "Manage your beer, cider, and other brewing batches",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  // Stops iOS Safari from zooming in when focusing small inputs (pinch-zoom still works on iOS).
  maximumScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body
        className={`${geistSans.variable} ${geistMono.variable} ${windsor.variable} antialiased`}
      >
        <div className="flex h-svh flex-col overflow-hidden md:flex-row">
          <Sidebar />
          <main className="min-h-0 min-w-0 flex-1 overflow-auto">
            <div className="p-3 sm:p-4 md:p-6">
              {children}
            </div>
          </main>
        </div>
        <Toaster />
      </body>
    </html>
  );
}