"use client";
import { useAccount } from "wagmi";
import { useProfile } from "@/hooks/useProfile";
import Avatar from "./ui/Avatar";

// RainbowKit's account avatar: your own photo for your wallet, the address picture for any other.
export default function WalletAvatar({ address, size }) {
  const { address: me } = useAccount();
  const { photo } = useProfile();
  const mine = me && address && me.toLowerCase() === address.toLowerCase();
  return <Avatar address={address} photo={mine ? photo : null} size={size} />;
}
