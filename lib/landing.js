// Landing page data that is worth testing: the hero card stack and the FAQ.

export const nextCard = (i, n) => (i + 1) % n;

// Drawn FlashTap screens for the fanned stack. tone: "night" (black), "brand" (lime), "paper" (white).
export const STACK_CARDS = [
  {
    title: "Tap to pay",
    tone: "night",
    label: "Heard a request",
    amount: "$5.00",
    status: "Nothing moves until you confirm",
    checks: ["Full address shown first", "Pay from any chain"],
  },
  {
    title: "Escrow",
    tone: "paper",
    label: "Hire & pay",
    amount: "$250.00",
    status: "Locked on Arc",
    checks: ["Released when the work is accepted", "Arc Testnet only"],
  },
  {
    title: "Split",
    tone: "brand",
    label: "Dinner, 4 ways",
    amount: "$48.00",
    status: "2 of 4 paid",
    checks: ["One request per friend", "Shares turn green as they pay"],
  },
  {
    title: "Merchant",
    tone: "night",
    label: "Today",
    amount: "$12.50",
    status: "Paid on Arc",
    checks: ["Turns green from the chain", "End the day with a CSV"],
  },
];

// Facts only from the landing page and README.md.
export const FAQ_ITEMS = [
  {
    q: "How does escrow work?",
    a: "Escrow deals run on Arc Testnet only for now. The client locks the USDC in a contract on Arc until the work is accepted. Once the freelancer sends the work, the client has 3 days to release the payment or raise a problem; if no problem is raised, the freelancer can claim it. If a problem is raised, both sides can agree a split, or FlashTap's arbiter (the owner's wallet) can rule; if it is still unsettled 14 days later, anyone can split it 50/50. The money only ever goes to the deal's client and freelancer.",
  },
  {
    q: "What does a payment cost?",
    a: "The payer pays the Circle Gateway fee, so the merchant gets the exact amount asked for. Gas on Arc is paid in USDC too, so there is no other token to hold, and passkey wallets get their gas sponsored on Arc Testnet. If Circle refuses, the wallet pays about $0.01.",
  },
  {
    q: "Testnet or mainnet?",
    a: "FlashTap works on Arc Testnet and Arc Mainnet. Passkey wallets and escrow deals are Arc Testnet only for now; escrow stays off mainnet until the contract has had an outside review.",
  },
  {
    q: "What if there's no mic, or it's too noisy?",
    a: "The same request works as a QR code or a link. Scan it or open it and pay as usual.",
  },
  {
    q: "What does FlashTap know about me?",
    a: "No accounts, no cookies, no analytics. Settings and requests stay on your phone, and so does your profile photo; your profile name travels in the links, QR codes and chirps you share. Your browser pays through Arc and Circle directly. The server does two things: it counts FlashTap payments on the public /stats page, and when an escrow problem is raised and a side asks, it sends the deal's brief, work and reason to Anthropic's Claude for a suggested split. An escrow deal's brief and work are public on Arc. The Privacy page has the details.",
  },
  {
    q: "How do I know I was really paid?",
    a: "The merchant's screen turns green from the on-chain event, not from a promise, and every receipt is checked against Arc rather than taken on trust.",
  },
];
