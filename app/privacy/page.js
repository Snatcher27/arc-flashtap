import Card from "@/components/ui/Card";

export const metadata = { title: "Privacy · FlashTap" };

const SECTIONS = [
  ["No FlashTap server", "FlashTap has no backend and no database. There are no accounts, no cookies and no analytics. Your browser talks to Arc and Circle directly."],
  ["Stored on your phone", "Your passkey wallet reference, invoices, payment labels, your profile name and photo, and your theme and network choice are saved in this browser only. Clearing the site's data removes them."],
  ["What others can see", "Payments are public on the Arc blockchain, like any blockchain transaction. Your profile name travels inside the payment links, QR codes, invoices and sound chirps you share, so anyone who gets the link or hears the chirp can read it. Your photo never leaves your phone."],
  ["Microphone and camera", "The microphone is on only while you tap Listen, and the sound is decoded on your phone; nothing is recorded or uploaded. The camera is used only to scan a QR code."],
  ["Services FlashTap uses", "Arc RPC and explorer (balances and payments), Circle Gateway, Bridge Kit and Modular Wallets (moving USDC and passkey wallets), WalletConnect (connecting other wallets) and Vercel (hosting the site). Each has its own privacy policy."],
];

export default function Privacy() {
  return (
    <div className="space-y-4">
      <h1 className="text-3xl font-bold">Privacy</h1>
      <p className="text-muted">Short version: your money and your data stay with you.</p>
      {SECTIONS.map(([title, text]) => (
        <Card key={title}>
          <h2 className="font-semibold">{title}</h2>
          <p className="mt-1 text-sm text-muted">{text}</p>
        </Card>
      ))}
    </div>
  );
}
