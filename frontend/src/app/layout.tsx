import type { Metadata } from "next";
import { Inter, Outfit } from "next/font/google";
import { Providers } from "@/components/providers";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

const outfit = Outfit({
  variable: "--font-outfit",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Blade & Chair — Premium Barber Booking",
  description:
    "Book your perfect cut with our expert barbers. Seamless scheduling, instant confirmations.",
  manifest: "/manifest.json",
  icons: {
    icon: "/icon.svg",
    apple: "/icon.svg",
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "BarberShop",
  },
};

import Link from "next/link";
import { AppHeader } from "@/components/app-header";

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${outfit.variable} h-full antialiased`}
    >
      <body className="min-h-full bg-background text-foreground flex flex-col">
        <Providers>
          <AppHeader />
          <div className="flex-1">{children}</div>
          <footer className="border-t border-zinc-800/80 bg-[#0d1117] px-4 py-5 text-center text-xs text-zinc-500">
            <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-center gap-4">
              <span>© {new Date().getFullYear()} Blade &amp; Chair</span>
              <Link href="/privacy" className="hover:text-orange-400 transition-colors">
                Privacy Policy
              </Link>
              <Link href="/terms" className="hover:text-orange-400 transition-colors">
                Terms of Service
              </Link>
            </div>
          </footer>
        </Providers>
      </body>
    </html>
  );
}

