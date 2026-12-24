import EscrowDeploy from "@/components/EscrowDeploy";

export const metadata = { title: "Deploy escrow · FlashTap", robots: { index: false } };

// Owner-only setup page, deliberately not linked from the navigation.
export default function EscrowDeployPage() {
  return <EscrowDeploy />;
}
