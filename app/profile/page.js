"use client";
import { useRef, useState } from "react";
import Link from "next/link";
import { useAccount } from "wagmi";
import { Camera, Trash2 } from "lucide-react";
import { NAME_MAX } from "@/lib/profile";
import { photoFromFile, useProfile } from "@/hooks/useProfile";
import { useToast } from "@/components/ui/Toast";
import Avatar from "@/components/ui/Avatar";
import Button from "@/components/ui/Button";
import Highlight from "@/components/ui/Highlight";
import Card from "@/components/ui/Card";

export default function ProfilePage() {
  const { address } = useAccount();
  const profile = useProfile();
  const toast = useToast();
  const file = useRef(null);
  const [draft, setDraft] = useState(null); // null = untouched, shows the saved profile
  const view = draft ?? { name: profile.name, photo: profile.photo };

  async function pick(e) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    try {
      setDraft({ ...view, photo: await photoFromFile(f) });
    } catch {
      toast("That photo could not be used. Try another one.", "error");
    }
  }

  function save() {
    if (!profile.save(view)) return toast("Could not save on this phone. Free some space and try again.", "error");
    setDraft(null);
    toast("Profile saved", "success");
  }

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-display font-extrabold"><Highlight>Profile</Highlight></h1>
      <Card className="text-center">
        <button onClick={() => file.current?.click()} className="relative mx-auto block rounded-full focus-visible:outline-2 focus-visible:outline-accent" aria-label="Choose a photo">
          <Avatar address={address} photo={view.photo} size={112} className="border-2 border-line" />
          <span className="absolute right-0 bottom-0 flex h-9 w-9 items-center justify-center rounded-full bg-accent text-accent-fg shadow-lg">
            <Camera size={18} />
          </span>
        </button>
        <input ref={file} type="file" accept="image/*" className="hidden" onChange={pick} />
        {view.photo && (
          <Button variant="ghost" className="mt-2" onClick={() => setDraft({ ...view, photo: null })}>
            <Trash2 size={16} /> Remove photo
          </Button>
        )}
        <label className="mt-4 block text-left">
          <span className="text-sm text-muted">Your name or business</span>
          <input value={view.name} onChange={(e) => setDraft({ ...view, name: e.target.value })} maxLength={NAME_MAX} placeholder="Anuj Studio"
            className="mt-1 w-full rounded-2xl border border-line bg-field px-4 py-3 text-fg placeholder:text-subtle focus:border-accent focus:outline-none" />
        </label>
        <Button className="mt-5 w-full" disabled={!draft} onClick={save}>Save profile</Button>
      </Card>
      <Card>
        <p className="font-semibold">Who sees what</p>
        <ul className="mt-2 space-y-1 text-sm text-muted">
          <li>Your photo stays on this phone.</li>
          <li>Your name goes with your payment links and invoices, so payers know who they are paying.</li>
          <li>Payers always see your wallet address and its picture too, so nobody can pretend to be you by using your name.</li>
        </ul>
      </Card>
      <Link href="/app" className="block text-center text-sm text-muted hover:text-fg">Back to home</Link>
    </div>
  );
}
