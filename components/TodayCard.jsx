"use client";
import { useMemo, useState } from "react";
import { useAccount } from "wagmi";
import { Download } from "lucide-react";
import { useActivity } from "@/hooks/useActivity";
import { useNetwork } from "@/lib/network";
import { formatUsdc } from "@/lib/money";
import { todaySummary, toCsv } from "@/lib/summary";
import Button from "./ui/Button";
import Card from "./ui/Card";

const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

// Money in today, and the recent history as a CSV for the books.
export default function TodayCard() {
  const { address } = useAccount();
  const { network } = useNetwork();
  const { all, source, isLoading } = useActivity(address);
  const [now] = useState(() => new Date());
  const { total, count } = useMemo(() => todaySummary(all, now), [all, now]);
  if (!address || isLoading) return null;

  function exportCsv() {
    const url = URL.createObjectURL(new Blob([toCsv(all)], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `flashtap-${network.id}-${ymd(new Date())}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <Card>
      <p className="text-sm text-zinc-400">Today</p>
      <p className="text-2xl font-bold">
        ${formatUsdc(total)} <span className="text-base font-normal text-zinc-400">from {count} {count === 1 ? "payment" : "payments"}</span>
      </p>
      {source === "rpc" && <p className="mt-1 text-xs text-amber-400">Last few hours only</p>}
      <Button variant="secondary" className="mt-3 w-full" onClick={exportCsv} disabled={all.length === 0}>
        <Download size={18} /> Export CSV
      </Button>
    </Card>
  );
}
