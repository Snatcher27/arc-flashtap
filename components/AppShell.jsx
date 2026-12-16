"use client";
import { usePathname } from "next/navigation";
import { isLanding } from "@/lib/routes";
import AppHeader from "./AppHeader";
import BottomNav from "./BottomNav";
import PasskeyGuard from "./PasskeyGuard";
import { ToastProvider } from "./ui/Toast";

export default function AppShell({ children }) {
  // The landing page (/) is full-width and has no app chrome.
  if (isLanding(usePathname())) return <ToastProvider>{children}</ToastProvider>;
  return (
    <ToastProvider>
      <AppHeader />
      <main className="mx-auto max-w-md px-4 pb-28 pt-6"><PasskeyGuard>{children}</PasskeyGuard></main>
      <BottomNav />
    </ToastProvider>
  );
}
