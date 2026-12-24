import { TOKENS } from "@/lib/theme";

export default function manifest() {
  return {
    name: "FlashTap",
    short_name: "FlashTap",
    description: "Get paid in USDC on Arc — one tap or one sound.",
    start_url: "/app",
    display: "standalone",
    background_color: TOKENS.light.ink,
    theme_color: TOKENS.light.ink,
    icons: [
      { src: "/brand/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any maskable" },
      { src: "/brand/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any maskable" },
    ],
  };
}
