"use client";
import { useState } from "react";
import QRCode from "react-qr-code";
import { Check, Link2, QrCode, Share2, Volume2, VolumeX } from "lucide-react";
import { requestToUrl } from "@/lib/payload";
import { invoiceToUrl } from "@/lib/invoice";
import { useProfile } from "@/hooks/useProfile";
import Button from "./ui/Button";

// Every way to hand a request to a payer: chirp (loop from useChirpLoop), QR, copy/share link.
// Invoices are long-distance: no chirp, and the link carries the invoice details (i=).
// `link` replaces the request link (an escrow deal or hire link has its own page); a bare link has no chirp and is
// shared as `title`/`text`.
export default function RequestCard({ request, loop, qrFirst = false, invoice = null, block = null, link = null, title = null, text = null }) {
  const [showQr, setShowQr] = useState(qrFirst);
  const [copied, setCopied] = useState(false);
  const { name } = useProfile();
  const url = link ?? (invoice ? invoiceToUrl(request, invoice, window.location.origin, block) : requestToUrl(request, window.location.origin, name, block));
  const canShare = typeof navigator.share === "function";
  const longDistance = invoice || link;

  async function share() {
    if (canShare) {
      try {
        await navigator.share({
          title: title ?? (invoice ? (invoice.name ? `Invoice from ${invoice.name}` : "Invoice") : "FlashTap payment request"),
          text: text ?? (invoice?.forText || request?.note || "Pay me with FlashTap"),
          url,
        });
        return;
      } catch (e) {
        if (e?.name === "AbortError") return;
      }
    }
    await navigator.clipboard?.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <div>
      {showQr && (
        <div className="mx-auto mb-4 w-fit rounded-2xl bg-white p-4">
          <QRCode value={url} size={220} />
        </div>
      )}
      <div className={`grid gap-3 ${longDistance ? "grid-cols-1" : "grid-cols-2"}`}>
        {!longDistance && (
          <Button onClick={() => loop.toggle(request)} variant={loop.chirping ? "secondary" : "primary"}>
            {loop.chirping ? <><VolumeX size={18} /> Stop</> : <><Volume2 size={18} /> Chirp</>}
          </Button>
        )}
        <Button variant="secondary" onClick={() => setShowQr((v) => !v)}>
          <QrCode size={18} /> {showQr ? "Hide QR" : "Show QR"}
        </Button>
      </div>
      <Button variant="secondary" className="mt-3 w-full" onClick={share}>
        {copied ? <><Check size={18} /> Link copied</> : canShare ? <><Share2 size={18} /> Share link</> : <><Link2 size={18} /> Copy link</>}
      </Button>
    </div>
  );
}
