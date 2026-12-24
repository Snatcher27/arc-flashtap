"use client";
import { useState } from "react";
import Link from "next/link";
import { ArrowRight, Ear, ReceiptText, Smartphone, Volume2 } from "lucide-react";
import Button from "@/components/ui/Button";
import Card from "@/components/ui/Card";
import Highlight from "@/components/ui/Highlight";
import Avatar from "@/components/ui/Avatar";
import AddressView from "@/components/ui/AddressView";
import { decodeRequest, encodeRequest } from "@/lib/payload";
import { formatUsdc } from "@/lib/money";
import { SAMPLE_RECEIPT, sampleRequest } from "@/lib/sample";
import { chirpAndRead } from "@/lib/sound";

// One phone, no wallet: play a sample request's chirp and show what a payer's phone reads from that same sound.
export default function TryChirp() {
  const [status, setStatus] = useState("idle"); // idle | playing | heard | failed
  const [heard, setHeard] = useState(null);

  async function play() {
    setStatus("playing");
    setHeard(null);
    try {
      const bytes = await chirpAndRead(encodeRequest(sampleRequest()));
      const req = bytes && decodeRequest(bytes);
      setHeard(req || null);
      setStatus(req ? "heard" : "failed");
    } catch {
      setStatus("failed");
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-display font-extrabold">Try it, <Highlight>no wallet</Highlight> needed</h1>
        <p className="mt-2 text-muted">
          A shop asks for $1 by playing a short sound. Tap play and listen: that sound is the whole payment request.
        </p>
      </div>

      <Card>
        <p className="flex items-center gap-2 text-sm text-subtle"><Volume2 size={16} /> Step 1 · The shop&apos;s phone</p>
        <p className="mt-2 font-semibold">Corner Café asks for $1.00 for a flat white</p>
        <Button className="mt-4 w-full" loading={status === "playing"} onClick={play}>
          <Volume2 size={18} /> {status === "playing" ? "Playing the request…" : heard ? "Play it again" : "Play the request"}
        </Button>
        <p className="mt-2 text-xs text-subtle">Turn your volume up. It lasts about two seconds.</p>
      </Card>

      {status === "failed" && (
        <p className="text-sm text-danger" role="alert">Couldn&apos;t play the sound on this device. Try another browser, or use two phones from the demo guide.</p>
      )}

      {heard && (
        <Card className="border-accent/50">
          <p className="flex items-center gap-2 text-sm text-subtle"><Ear size={16} /> Step 2 · What the payer&apos;s phone reads from that sound</p>
          <p className="mt-3 text-4xl font-bold tracking-tight">${formatUsdc(heard.amount)}</p>
          <div className="mt-4 flex items-center gap-3">
            <Avatar address={heard.to} size={40} />
            <div>
              <p className="font-semibold">{heard.name}</p>
              <p className="text-sm text-muted">{heard.note}</p>
            </div>
          </div>
          <div className="mt-4"><AddressView address={heard.to} /></div>
          <p className="mt-3 text-sm text-muted">
            The payer checks this and taps Pay. Nothing moves until they confirm. Here it was read from the sound this phone just made; in a shop, a
            second phone hears it.
          </p>
        </Card>
      )}

      <Card>
        <p className="flex items-center gap-2 text-sm text-subtle"><ReceiptText size={16} /> Step 3 · After the payer confirms</p>
        <p className="mt-2 text-muted">USDC lands on Arc in about a second, and anyone can check the receipt on-chain. Here is a real $1 FlashTap payment.</p>
        <Link href={SAMPLE_RECEIPT} className="mt-4 inline-flex min-h-11 items-center gap-2 font-semibold text-accent underline-offset-4 hover:underline">
          See a real receipt on Arc <ArrowRight size={16} />
        </Link>
      </Card>

      <Card className="flex gap-4">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-accent/15 text-accent"><Smartphone size={20} /></span>
        <div>
          <p className="font-semibold">Have two phones?</p>
          <p className="mt-1 text-sm text-muted">Do it for real on Arc Testnet: one phone asks, the other hears and pays.</p>
          <Link href="/demo" className="mt-2 inline-flex min-h-11 items-center gap-2 font-semibold text-accent underline-offset-4 hover:underline">
            Open the demo guide <ArrowRight size={16} />
          </Link>
        </div>
      </Card>
    </div>
  );
}
