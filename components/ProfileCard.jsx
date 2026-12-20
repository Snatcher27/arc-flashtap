"use client";
import Link from "next/link";
import { useAccount } from "wagmi";
import { ChevronRight } from "lucide-react";
import { useProfile } from "@/hooks/useProfile";
import Avatar from "./ui/Avatar";

export default function ProfileCard() {
  const { address } = useAccount();
  const { name, photo } = useProfile();
  return (
    <Link href="/profile" className="flex items-center gap-3 rounded-3xl border border-line bg-panel p-4 transition hover:border-accent focus-visible:outline-2 focus-visible:outline-accent">
      <Avatar address={address} photo={photo} size={44} />
      <div className="min-w-0 flex-1">
        <p className="truncate font-semibold">{name ? `Hi, ${name}` : "Set up your profile"}</p>
        <p className="text-xs text-subtle">{name ? "Edit photo and name" : "Add a photo and the name payers see"}</p>
      </div>
      <ChevronRight className="text-subtle" size={20} />
    </Link>
  );
}
