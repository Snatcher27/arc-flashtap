import Link from "next/link";
import { ArrowRight, Check, Ear, Fingerprint, Globe2, Laptop, Layers, ShieldCheck, Store, Users, Volume2, Zap } from "lucide-react";
import SoundWaves from "@/components/landing/SoundWaves";
import { APP_HOME } from "@/lib/routes";
import ThemeToggle from "@/components/ThemeToggle";

const STEPS = [
  { Icon: Volume2, title: "Chirp", text: "The merchant types an amount. Their phone plays a two-second chirp that carries the request." },
  { Icon: Ear, title: "Hear & confirm", text: "Your phone hears it and shows the amount and the full recipient address. Nothing moves until you confirm." },
  { Icon: Check, title: "Paid", text: "USDC lands on Arc. The merchant's screen turns green from the on-chain event, not from a promise." },
];

const AUDIENCES = [
  {
    Icon: Laptop,
    title: "Freelancers paid from abroad",
    problem: "International wires take days, and fees and FX spreads eat into every payment.",
    answer: "Send a FlashTap invoice link. Your client pays from any chain and you get a verifiable receipt.",
  },
  {
    Icon: Store,
    title: "Shops & event stalls",
    problem: "Card terminals cost money and crypto QR codes confuse customers.",
    answer: "Type the amount, your phone chirps, the screen turns green when it's paid. End the day with a CSV.",
  },
  {
    Icon: Users,
    title: "Friends splitting a bill",
    problem: "Someone always ends up chasing everyone else for their share.",
    answer: "Split the total, each friend gets their own request, and you watch the shares turn green one by one.",
  },
];

const STACK = [
  { Icon: Layers, title: "Circle Gateway", text: "One USDC balance across Base, Avalanche and Arc. Pay from any of them and it arrives on Arc in seconds." },
  { Icon: Globe2, title: "Circle Bridge Kit", text: "Top up from Ethereum to Arc in a couple of taps." },
  { Icon: Fingerprint, title: "Circle Modular Wallets", text: "New to crypto? Create a wallet with your fingerprint or face. No seed phrase, and gas is sponsored on Arc." },
  { Icon: Zap, title: "Arc", text: "Settles in USDC on Arc, where gas is paid in USDC too. No other token to hold." },
];

const TRUST = [
  "Works on Arc Testnet and Arc Mainnet",
  "The full recipient address is always shown before you pay",
  "You pay the Gateway fee. The merchant gets the exact amount",
  "No mic? Scan a QR or open a link instead",
  "Every receipt is checked against Arc, never taken on trust",
  "No backend: your browser talks to Arc and Circle directly",
];

function OpenApp({ className = "" }) {
  return (
    <Link href={APP_HOME}
      className={`inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-accent to-accent-2 px-6 font-semibold text-accent-fg shadow-lg shadow-accent/20 transition hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${className}`}>
      Open app <ArrowRight size={18} />
    </Link>
  );
}

export default function Landing() {
  return (
    <div className="min-h-screen overflow-x-hidden">
      <header className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5">
        <span className="flex items-center gap-2 text-lg font-bold">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-accent to-accent-2 text-accent-fg"><Zap size={18} /></span>
          FlashTap
        </span>
        <div className="flex items-center gap-2">
          <ThemeToggle />
          <Link href={APP_HOME} className="inline-flex min-h-11 items-center rounded-xl border border-line px-4 text-sm font-semibold hover:border-accent">
            Open app
          </Link>
        </div>
      </header>

      <main>
        <section className="mx-auto grid max-w-6xl items-center gap-12 px-5 pb-20 pt-10 md:grid-cols-2 md:pt-20">
          <div>
            <p className="text-sm font-semibold uppercase tracking-widest text-accent">USDC payments on Arc</p>
            <h1 className="mt-3 text-5xl font-bold leading-[1.05] tracking-tight sm:text-6xl">Get paid. From anywhere.</h1>
            <p className="mt-5 max-w-lg text-lg text-muted">
              Get paid in USDC from anywhere — any chain, one tap or one sound, settled in seconds.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <OpenApp />
              <a href="#how" className="inline-flex min-h-12 items-center rounded-2xl border border-line px-6 font-semibold hover:border-subtle">
                How it works ↓
              </a>
            </div>
          </div>
          <SoundWaves />
        </section>

        <section className="mx-auto max-w-6xl px-5 py-20">
          <h2 className="text-3xl font-bold tracking-tight">Who it&apos;s for</h2>
          <div className="mt-8 grid gap-4 md:grid-cols-3">
            {AUDIENCES.map(({ Icon, title, problem, answer }, i) => (
              <div key={title} style={{ animationDelay: `${i * 90}ms` }} className="ft-rise rounded-3xl border border-line bg-panel p-6">
                <Icon className="text-accent" size={28} />
                <h3 className="mt-4 text-xl font-semibold">{title}</h3>
                <p className="mt-2 text-subtle">{problem}</p>
                <p className="mt-2 text-fg">{answer}</p>
              </div>
            ))}
          </div>
        </section>

        <section id="how" className="scroll-mt-6 border-t border-line bg-panel/40">
          <div className="mx-auto max-w-6xl px-5 py-20">
            <h2 className="text-3xl font-bold tracking-tight">How Sound Pay works</h2>
            <ol className="mt-8 grid gap-4 md:grid-cols-3">
              {STEPS.map(({ Icon, title, text }, i) => (
                <li key={title} style={{ animationDelay: `${i * 90}ms` }} className="ft-rise rounded-3xl border border-line bg-panel p-6">
                  <div className="flex items-center gap-3">
                    <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-accent/15 text-accent"><Icon size={22} /></span>
                    <span className="text-sm text-subtle">Step {i + 1}</span>
                  </div>
                  <h3 className="mt-4 text-xl font-semibold">{title}</h3>
                  <p className="mt-2 text-muted">{text}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-5 py-20">
          <h2 className="text-3xl font-bold tracking-tight">Built on Arc and Circle</h2>
          <p className="mt-2 max-w-2xl text-muted">The chirp only carries the request. The money moves through Circle&apos;s infrastructure and settles on Arc.</p>
          <div className="mt-8 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            {STACK.map(({ Icon, title, text }, i) => (
              <div key={title} style={{ animationDelay: `${i * 90}ms` }} className="ft-rise rounded-3xl border border-line bg-panel p-6">
                <Icon className="text-accent" size={28} />
                <h3 className="mt-4 text-xl font-semibold">{title}</h3>
                <p className="mt-2 text-muted">{text}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="border-t border-line bg-panel/40">
          <div className="mx-auto max-w-6xl px-5 py-20">
            <h2 className="flex items-center gap-3 text-3xl font-bold tracking-tight"><ShieldCheck className="text-accent" size={30} /> Safe by default</h2>
            <ul className="mt-8 grid gap-3 md:grid-cols-2">
              {TRUST.map((line) => (
                <li key={line} className="flex items-start gap-3 text-muted">
                  <Check className="mt-0.5 shrink-0 text-success" size={20} /> {line}
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-5 py-20 text-center">
          <h2 className="text-4xl font-bold tracking-tight">Try it with two phones.</h2>
          <p className="mx-auto mt-3 max-w-md text-muted">Open FlashTap on both: one in Merchant mode, one on Pay. Then just listen.</p>
          <OpenApp className="mt-8" />
        </section>
      </main>

      <footer className="border-t border-line py-8 text-center text-sm text-subtle">
        FlashTap · Get paid in USDC on Arc with Circle Gateway, Bridge Kit and Modular Wallets · <Link href="/demo" className="underline-offset-4 hover:underline">Demo guide</Link>
      </footer>
    </div>
  );
}
