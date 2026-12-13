import BalanceCard from "@/components/BalanceCard";
import DepositCard from "@/components/DepositCard";
import FaucetHint from "@/components/FaucetHint";

export default function Funds() {
  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold">Funds</h1>
      <BalanceCard />
      <DepositCard />
      <FaucetHint />
    </div>
  );
}
