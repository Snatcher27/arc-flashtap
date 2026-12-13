"use client";
import AppHeader from "./AppHeader";
import BottomNav from "./BottomNav";
import { ToastProvider } from "./ui/Toast";

export default function AppShell({ children }) {
  return (
    <ToastProvider>
      <AppHeader />
      <main className="mx-auto max-w-md px-4 pb-28 pt-6">{children}</main>
      <BottomNav />
    </ToastProvider>
  );
}
