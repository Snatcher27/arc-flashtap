import Link from "next/link";
import { ArrowRight, Briefcase, Check, CircleAlert, Clock3, CreditCard, ExternalLink, Laptop, ShieldCheck, Store, Users, Volume2 } from "lucide-react";
import { Suspense } from "react";
import Hero3D from "@/components/landing/Hero3D";
import LiveStats from "@/components/landing/LiveStats";
import CardStack from "@/components/landing/CardStack";
import { APP_HOME } from "@/lib/routes";
import { FAQ_ITEMS } from "@/lib/landing";
import ThemeToggle from "@/components/ThemeToggle";
import Logo from "@/components/ui/Logo";
import Highlight from "@/components/ui/Highlight";
import NightSection from "@/components/ui/NightSection";
import Reveal from "@/components/ui/Reveal";
import ArrowRow from "@/components/ui/ArrowRow";
import Faq from "@/components/ui/Faq";
import Card from "@/components/ui/Card";

const PROOF = [
  { value: "0.7 sec", label: "From tap to paid*" },
  { value: "Any chain", label: "Pay with USDC from Base, Avalanche or Arc" },
  { value: "No seed phrase", label: "Your wallet opens with your fingerprint or face" },
];

const PROBLEMS = [
  { Icon: CreditCard, title: "Card machines cost money", text: "A terminal to buy or rent, a fee on every sale, and the money arrives days later." },
  { Icon: Clock3, title: "Payments from abroad crawl", text: "International transfers take days, and fees and exchange spreads eat into every one." },
  { Icon: CircleAlert, title: "Crypto QR codes confuse people", text: "Which chain? Which token? One wrong tap and the money is stuck somewhere else." },
];

const STEPS = [
  { title: "Chirp", text: "The merchant types an amount. Their phone plays a two-second chirp that carries the request." },
  { title: "Hear & confirm", text: "Your phone hears it and shows the amount and the full recipient address. Nothing moves until you confirm." },
  { title: "Paid", text: "USDC lands on Arc. The merchant's screen turns green from the on-chain event, not from a promise." },
];

const AUDIENCES = [
  {
    Icon: Laptop,
    title: "Freelancers paid from abroad",
    problem: "International wires take days, and fees and FX spreads eat into every payment.",
    answer: "Make a request in Merchant mode and share its link. Your client pays from any chain and you get a verifiable receipt.",
  },
  {
    Icon: Briefcase,
    title: "Remote work",
    problem: "Paying before the work is done takes trust, and so does starting work before you're paid.",
    answer: "Escrow deals: the client's USDC is locked in a contract on Arc until the work is accepted. Arc Testnet only.",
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

const FLOW = [
  { title: "Chirp", text: "carries the request: amount and address" },
  { title: "Circle Gateway", text: "attests your USDC from whichever chain you hold it on" },
  { title: "Arc", text: "mints the USDC to the merchant and confirms it" },
];

const GITHUB = "https://github.com/Snatcher27/arc-flashtap";
const code = (path) => `${GITHUB}/blob/main/${path}`;

const STACK = [
  { title: "Circle Gateway", href: code("lib/gateway.js"), text: "One USDC balance across Base, Avalanche and Arc. Pay from any of them and it arrives on Arc in seconds." },
  { title: "Circle Bridge Kit", href: code("hooks/useBridge.js"), text: "Top up from Ethereum to Arc in a couple of taps." },
  { title: "Circle Modular Wallets", href: code("lib/passkeyConnector.js"), text: "New to crypto? Create a wallet with your fingerprint or face. No seed phrase, and gas is sponsored on Arc Testnet. If Circle refuses, the wallet pays about $0.01." },
  { title: "Arc", href: code("lib/chains.js"), text: "Settles in USDC on Arc, where gas is paid in USDC too. No other token to hold." },
];

const TRUST = [
  "No FlashTap server: your browser talks to Arc and Circle directly",
  "The full recipient address is always shown before you pay",
  "Every receipt is checked against Arc, never taken on trust",
  "You pay the Gateway fee. The merchant gets the exact amount",
  "No mic? Scan a QR or open a link instead",
  "Works on Arc Testnet and Arc Mainnet",
];

const Eyebrow = ({ children, className = "" }) => (
  <p className={`flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-accent ${className}`}>
    <span className="h-2 w-2 rounded-[2px] bg-brand" aria-hidden />
    {children}
  </p>
);

const H2 = ({ children, className = "" }) => (
  <h2 className={`font-display text-3xl font-extrabold leading-[1.05] tracking-tight sm:text-5xl ${className}`}>{children}</h2>
);

function OpenApp({ className = "" }) {
  return (
    <Link href={APP_HOME}
      className={`inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-brand px-6 font-semibold text-brand-fg shadow-lg shadow-brand/25 transition hover:brightness-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${className}`}>
      Open app <ArrowRight size={18} />
    </Link>
  );
}

// The live payment line reads the counter on each visit.
export const dynamic = "force-dynamic";

export default function Landing() {
  return (
    <div className="min-h-screen overflow-x-hidden">
      <header className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5">
        <span className="flex items-center gap-2 font-display text-lg font-extrabold">
          <Logo size={32} />
          FlashTap
        </span>
        <div className="flex items-center gap-2">
          <ThemeToggle />
          <Link href={APP_HOME} className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-fg px-4 text-sm font-semibold text-ink transition hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">
            Open app <ArrowRight size={16} />
          </Link>
        </div>
      </header>

      <main>
        {/* Hero. Text is not wrapped in Reveal: it is the LCP and must paint before hydration. */}
        <section className="mx-auto max-w-6xl px-5 pb-16 pt-10 md:pt-16">
          <div className="grid items-center gap-12 md:grid-cols-[1.15fr_0.85fr]">
            <div>
              <Eyebrow>USDC payments on Arc</Eyebrow>
              <h1 className="mt-4 font-display text-[2.75rem] font-extrabold leading-[0.98] tracking-tight sm:text-6xl lg:text-7xl">
                Hold out your <em className="font-extrabold">phone.</em>{" "}
                <Highlight className="whitespace-nowrap">Get paid.</Highlight>
              </h1>
              <p className="mt-6 max-w-lg text-lg text-muted">
                A two-second sound becomes a USDC payment on Arc. Payers can pay from any chain. No card machine, no seed phrase.
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <OpenApp />
                <Link href="/try" className="inline-flex min-h-12 items-center gap-2 rounded-2xl border border-line bg-panel px-6 font-semibold transition hover:border-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">
                  <Volume2 size={18} /> Hear a payment
                </Link>
              </div>
            </div>
            {/* HERO_SLOT: the hero's right column: Blender still, then the three.js scene. */}
            <div className="flex min-h-72 items-center justify-center">
              <Hero3D />
            </div>
          </div>

          <dl className="mt-14 border-y border-line md:flex">
            {PROOF.map(({ value, label }, i) => (
              <div key={value} className={`py-5 md:flex-auto md:px-6 md:py-7 ${i ? "border-t border-line md:border-l md:border-t-0" : "md:pl-0"}`}>
                <dt className="whitespace-nowrap font-display text-2xl font-extrabold tracking-tight lg:text-4xl">{value}</dt>
                <dd className="mt-1 text-sm text-subtle lg:whitespace-nowrap">{label}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-3 text-xs text-subtle">*Measured on Arc Testnet, from the pay tap to the money arriving.</p>
          <Suspense fallback={null}><LiveStats /></Suspense>
        </section>

        <section className="mx-auto grid max-w-6xl items-center gap-12 px-5 py-16 md:grid-cols-2 md:py-24">
          <div>
            <Eyebrow>One app</Eyebrow>
            <H2 className="mt-3">Tap, hire, split or sell. <em>One wallet</em> for all of it.</H2>
            <p className="mt-5 max-w-md text-lg text-muted">
              Pay from any chain with Circle Gateway, lock a freelancer&apos;s fee in escrow (Arc Testnet only), split a bill, or run a stall with a live Paid screen.
            </p>
            <OpenApp className="mt-8" />
          </div>
          <CardStack />
        </section>

        <section className="border-t border-line">
          <div className="mx-auto max-w-6xl px-5 py-16 md:py-24">
            <Eyebrow>The problem</Eyebrow>
            <H2 className="mt-3 max-w-3xl">Getting paid is still <em>slow, costly</em> or <Highlight>confusing.</Highlight></H2>
            <div className="mt-10 grid gap-4 md:grid-cols-3">
              {PROBLEMS.map(({ Icon, title, text }, i) => (
                <Reveal key={title} delay={i * 90}>
                  <Card className="h-full rounded-3xl p-6">
                    <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-danger/10 text-danger"><Icon size={22} /></span>
                    <h3 className="mt-5 font-display text-xl font-bold">{title}</h3>
                    <p className="mt-2 text-muted">{text}</p>
                  </Card>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        <NightSection id="how" className="scroll-mt-6">
          <div className="mx-auto max-w-6xl px-5 py-16 md:py-24">
            <Eyebrow>The FlashTap way</Eyebrow>
            <H2 className="mt-3 max-w-3xl">Pay with a sound. <Highlight>Done</Highlight> in <em>three steps.</em></H2>
            <ol className="mt-12 grid gap-px overflow-hidden rounded-3xl border border-line bg-line md:grid-cols-3">
              {STEPS.map(({ title, text }, i) => (
                <Reveal as="li" key={title} delay={i * 90} className="relative bg-ink p-6 sm:p-8">
                  <span className="block font-display text-7xl font-extrabold leading-none text-fg/10 sm:text-8xl" aria-hidden>0{i + 1}</span>
                  <p className="mt-6 text-xs font-semibold uppercase tracking-[0.2em] text-accent">Step {i + 1}</p>
                  <h3 className="mt-2 font-display text-2xl font-bold">{title}</h3>
                  <p className="mt-2 text-muted">{text}</p>
                </Reveal>
              ))}
            </ol>
            <p className="mt-6 text-muted">No mic or too noisy? The same request works as a QR code or a link.</p>
          </div>
        </NightSection>

        <section className="mx-auto max-w-6xl px-5 py-16 md:py-24">
          <Eyebrow>Who it&apos;s for</Eyebrow>
          <H2 className="mt-3 max-w-3xl">Anyone who needs to <Highlight className="whitespace-nowrap">get paid.</Highlight></H2>
          <div className="mt-10 grid gap-4 md:grid-cols-2">
            {AUDIENCES.map(({ Icon, title, problem, answer }, i) => (
              <Reveal key={title} delay={(i % 2) * 90}>
                <Card className="flex h-full flex-col rounded-3xl p-6 sm:p-8">
                  <div className="flex items-center justify-between gap-4">
                    <h3 className="font-display text-xl font-bold sm:text-2xl">{title}</h3>
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand text-brand-fg"><Icon size={22} /></span>
                  </div>
                  <p className="mt-4 text-subtle">{problem}</p>
                  <p className="mt-4 flex items-start gap-2 border-t border-line pt-4 text-fg">
                    <Check className="mt-0.5 shrink-0 text-accent" size={18} strokeWidth={3} /> {answer}
                  </p>
                </Card>
              </Reveal>
            ))}
          </div>
        </section>

        <section className="border-t border-line">
          <div className="mx-auto grid max-w-6xl gap-12 px-5 py-16 md:grid-cols-[0.9fr_1.1fr] md:py-24">
            <div>
              <Eyebrow>Under the hood</Eyebrow>
              <H2 className="mt-3">Built on <em>Arc</em> and <Highlight>Circle.</Highlight></H2>
              <p className="mt-5 max-w-md text-muted">The chirp only carries the request. The money moves through Circle&apos;s infrastructure and settles on Arc.</p>
              <ol className="mt-8 space-y-3">
                {FLOW.map(({ title, text }, i) => (
                  <li key={title} className="flex items-start gap-3">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-fg font-display text-sm font-bold text-ink">{i + 1}</span>
                    <p className="pt-1"><span className="font-semibold">{title}</span> <span className="text-muted">{text}</span></p>
                  </li>
                ))}
              </ol>
            </div>
            <div className="border-t border-line md:self-center">
              {STACK.map(({ title, href, text }, i) => (
                <Reveal key={title} delay={i * 70}>
                  <ArrowRow href={href} title={title} text={text} target="_blank" rel="noreferrer" aria-label={`${title}: read the code on GitHub`} className="py-5" />
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-5 pb-16 md:pb-24">
          <Card className="rounded-3xl p-6 sm:p-10">
            <div className="grid gap-10 md:grid-cols-[0.8fr_1.2fr]">
              <div>
                <Eyebrow>Trust</Eyebrow>
                <H2 className="mt-3 flex items-start gap-3"><ShieldCheck className="mt-1 shrink-0 text-accent" size={36} /> <span>Your money <em>never</em> touches us.</span></H2>
                <div className="mt-8 flex flex-wrap gap-3">
                  <a href={GITHUB} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-line px-4 text-sm font-semibold hover:border-accent">
                    Read the code on GitHub <ExternalLink size={16} />
                  </a>
                  <Link href="/privacy" className="inline-flex min-h-11 items-center rounded-xl border border-line px-4 text-sm font-semibold hover:border-accent">
                    Privacy
                  </Link>
                </div>
              </div>
              <ul className="grid gap-x-6 sm:grid-cols-2">
                {TRUST.map((line) => (
                  <li key={line} className="flex items-start gap-3 border-b border-line py-4 text-muted">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-brand text-brand-fg"><Check size={14} strokeWidth={3} /></span>
                    {line}
                  </li>
                ))}
              </ul>
            </div>
          </Card>
        </section>

        <section className="border-t border-line">
          <div className="mx-auto grid max-w-6xl gap-10 px-5 py-16 md:grid-cols-[0.8fr_1.2fr] md:py-24">
            <div>
              <Eyebrow>FAQ</Eyebrow>
              <H2 className="mt-3">Questions, <em>answered.</em></H2>
              <p className="mt-5 max-w-sm text-muted">Escrow, fees, networks and privacy, in short.</p>
            </div>
            <Faq items={FAQ_ITEMS} className="border-t border-line" />
          </div>
        </section>

        <div className="mx-auto max-w-6xl px-5 pb-16 md:pb-24">
          <NightSection className="overflow-hidden rounded-3xl px-6 py-16 text-center sm:py-20">
            <h2 className="font-display text-4xl font-extrabold leading-[1.05] tracking-tight sm:text-6xl">
              Try it with <Highlight className="whitespace-nowrap">two phones.</Highlight>
            </h2>
            <p className="mx-auto mt-4 max-w-md text-muted">Open FlashTap on both: one in Merchant mode, one on Pay. Then just listen.</p>
            <OpenApp className="mt-8" />
            <p className="mt-4 text-sm text-muted">
              Only one phone? <Link href="/try" className="font-semibold text-accent underline-offset-4 hover:underline">Hear a payment request</Link>
            </p>
          </NightSection>
        </div>
      </main>

      <footer className="border-t border-line py-8 text-center text-sm text-subtle">
        FlashTap · Get paid in USDC on Arc with Circle Gateway, Bridge Kit and Modular Wallets
        <nav className="mt-2 flex justify-center gap-4">
          <Link href="/try" className="underline-offset-4 hover:underline">Try it</Link>
          <Link href="/stats" className="underline-offset-4 hover:underline">Usage</Link>
          <Link href="/demo" className="underline-offset-4 hover:underline">Demo guide</Link>
          <Link href="/privacy" className="underline-offset-4 hover:underline">Privacy</Link>
          <a href={GITHUB} target="_blank" rel="noreferrer" className="underline-offset-4 hover:underline">GitHub</a>
        </nav>
      </footer>
    </div>
  );
}
