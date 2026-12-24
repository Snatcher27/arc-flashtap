"use client";
import { hireUrl } from "@/lib/escrow";
import { useProfile } from "@/hooks/useProfile";
import RequestCard from "../RequestCard";

// "Get hired": the freelancer's hire link, as a QR and a link to copy or share.
export default function HireLink({ address }) {
  const { name } = useProfile();
  const url = hireUrl({ address, name, origin: window.location.origin });
  return (
    <div>
      <p className="font-semibold">Your hire link</p>
      <p className="mt-1 text-sm text-muted">Send this to your client. They fill in the work and pay into escrow.</p>
      <p className="mb-4 mt-3 break-all rounded-2xl border border-line bg-field p-3 font-mono text-xs text-fg">{url}</p>
      <RequestCard qrFirst link={url} title={name ? `Hire ${name} on FlashTap` : "Hire me on FlashTap"} text="Pay into escrow with FlashTap" />
    </div>
  );
}
