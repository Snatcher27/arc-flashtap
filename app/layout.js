import { Anybody, Inter } from "next/font/google";
import "./globals.css";
import "@rainbow-me/rainbowkit/styles.css";
import Providers from "./providers";
import AppShell from "@/components/AppShell";
import { THEME_SCRIPT, TOKENS } from "@/lib/theme";

const display = Anybody({ subsets: ["latin"], weight: ["700", "800"], style: ["normal", "italic"], variable: "--font-display", fallback: ["system-ui", "sans-serif"] });
const sans = Inter({ subsets: ["latin"], variable: "--font-sans", fallback: ["system-ui", "sans-serif"] });

export const metadata = {
  title: "FlashTap",
  description: "Get paid in USDC from anywhere — any chain, one tap or one sound, settled in seconds on Arc.",
};

export const viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: TOKENS.light.ink,
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" data-theme="light" className={`${display.variable} ${sans.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body>
        <Providers>
          <AppShell>{children}</AppShell>
        </Providers>
      </body>
    </html>
  );
}
