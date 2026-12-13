import "./globals.css";
import "@rainbow-me/rainbowkit/styles.css";
import Providers from "./providers";
import AppShell from "@/components/AppShell";

export const metadata = {
  title: "FlashTap",
  description: "Sound Pay on Arc — pay with a chirp, settle with Circle Gateway.",
};

export const viewport = { width: "device-width", initialScale: 1, themeColor: "#000000" };

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>
        <Providers>
          <AppShell>{children}</AppShell>
        </Providers>
      </body>
    </html>
  );
}
