"use client";
import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { escrowFromUrl } from "@/lib/escrow";
import { cleanName } from "@/lib/profile";
import EscrowDeal, { BadLink } from "@/components/EscrowDeal";

function EscrowScreen() {
  const params = useSearchParams();
  const link = escrowFromUrl(params);
  if (!link) return <BadLink />;
  return <EscrowDeal key={`${link.net}:${link.id}`} net={link.net} id={link.id} name={cleanName(params.get("n"))} />;
}

export default function EscrowPage() {
  return (
    <Suspense>
      <EscrowScreen />
    </Suspense>
  );
}
