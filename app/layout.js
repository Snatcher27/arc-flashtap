import "./globals.css";
import "@rainbow-me/rainbowkit/styles.css";
import Providers from "./providers";
import AppShell from "@/components/AppShell";
import { THEME_SCRIPT } from "@/lib/theme";

export const metadata = {
  title: "FlashTap",
  description: "Get paid in USDC from anywhere — any chain, one tap or one sound, settled in seconds on Arc.",
};

export const viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#0A0A0A" },
    { media: "(prefers-color-scheme: light)", color: "#F5F5F2" },
  ],
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" suppressHydrationWarning>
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
