import Link from "next/link";
import { Droplets, ExternalLink, Fingerprint, FileText, Smartphone, Volume2 } from "lucide-react";
import Card from "@/components/ui/Card";
import Highlight from "@/components/ui/Highlight";

export const metadata = { title: "FlashTap demo guide" };

const FAUCETS = [
  { href: "https://faucet.circle.com", label: "Circle faucet: testnet USDC on Arc Testnet and Base Sepolia" },
  { href: "https://explorer.testnet.arc.io", label: "Arc Testnet explorer" },
];

const STEPS = [
  { Icon: Fingerprint, title: "Create a wallet with your fingerprint", text: "On Home, open \"New to crypto?\", name your wallet and tap Create wallet with passkey. No app, no seed phrase. Gas on Arc Testnet is sponsored." },
  { Icon: Droplets, title: "Get test USDC", text: "Copy your address from Home and request USDC on Arc Testnet from the Circle faucet. For Gateway pay, also deposit Base Sepolia USDC under Add funds (needs a browser wallet)." },
  { Icon: Volume2, title: "Phone A: Merchant", text: "Open Merchant, type $1, tap Request & chirp. Turn the volume up." },
  { Icon: Smartphone, title: "Phone B: Pay", text: "Open Pay, tap listen, and hold it near phone A. Check the amount and full address, then confirm. Phone A turns green within seconds." },
  { Icon: FileText, title: "Link and receipt", text: "Every Merchant request also has a link: share it instead of chirping. After it's paid, tap Share receipt: anyone can verify it on Arc." },
];

export default function DemoPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-display font-extrabold">Demo <Highlight>guide</Highlight></h1>
        <p className="mt-2 text-muted">
          FlashTap lets anyone get paid in USDC from anywhere — any chain, one tap or one sound, settled in seconds on Arc.
          It uses Circle Gateway, Bridge Kit and Modular Wallets. Everything below runs on Arc Testnet.
        </p>
      </div>

      <Card>
        <h2 className="text-lg font-semibold">Faucets & explorer</h2>
        <ul className="mt-3 space-y-2">
          {FAUCETS.map(({ href, label }) => (
            <li key={href}>
              <a href={href} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-2 text-accent underline-offset-4 hover:underline">
                {label} <ExternalLink size={14} />
              </a>
            </li>
          ))}
        </ul>
      </Card>

      <section>
        <h2 className="text-lg font-semibold">2-phone demo in 60 seconds</h2>
        <ol className="mt-3 space-y-3">
          {STEPS.map(({ Icon, title, text }, i) => (
            <li key={title}>
              <Card className="flex gap-4">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-accent/15 text-accent"><Icon size={20} /></span>
                <div>
                  <p className="text-xs text-subtle">Step {i + 1}</p>
                  <h3 className="font-semibold">{title}</h3>
                  <p className="mt-1 text-sm text-muted">{text}</p>
                </div>
              </Card>
            </li>
          ))}
        </ol>
      </section>

      <section>
        <h2 className="text-lg font-semibold">Escrow deal</h2>
        <Card className="mt-3">
          <p className="text-sm text-muted">Needs two wallets on Arc Testnet. The freelancer sends their hire link from the Escrow tab (Get hired). The client opens it, writes the work to be done, sets the amount and due date, and pays into escrow in one step. The freelancer sends the work, the client raises a problem and asks the AI for a fair split. When both agree, it pays out.</p>
          <p className="mt-2 text-sm text-muted">No agreement? The arbiter settles it from <Link href="/escrow/admin" className="text-accent underline-offset-4 hover:underline">the arbiter screen</Link> (arbiter wallet only).</p>
        </Card>
      </section>

      <p className="text-sm text-subtle">
        No microphone? Every request also has a QR code and a link. <Link href="/app" className="text-accent underline-offset-4 hover:underline">Open the app</Link>
      </p>
    </div>
  );
}
