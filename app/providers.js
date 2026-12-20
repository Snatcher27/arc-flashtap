"use client";
import { WagmiProvider } from "wagmi";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { RainbowKitProvider, darkTheme, lightTheme } from "@rainbow-me/rainbowkit";
import { wagmiConfig } from "@/lib/wagmi";
import { NetworkProvider } from "@/lib/network";
import { TOKENS } from "@/lib/theme";
import { useTheme } from "@/hooks/useTheme";
import WalletAvatar from "@/components/WalletAvatar";

const queryClient = new QueryClient();

export default function Providers({ children }) {
  const { theme } = useTheme();
  const t = TOKENS[theme];
  const rkTheme = (theme === "dark" ? darkTheme : lightTheme)({ accentColor: t.accent, accentColorForeground: t["accent-fg"], borderRadius: "large" });
  return (
    <WagmiProvider config={wagmiConfig}>
      <QueryClientProvider client={queryClient}>
        <RainbowKitProvider theme={rkTheme} avatar={WalletAvatar}>
          <NetworkProvider>{children}</NetworkProvider>
        </RainbowKitProvider>
      </QueryClientProvider>
    </WagmiProvider>
  );
}
