"use client";
import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Ear, QrCode } from "lucide-react";
import { usePay } from "@/hooks/usePay";
import { blockFor, payeeName, requestFromUrl } from "@/lib/payload";
import { invoiceFor } from "@/lib/invoice";
import { useNetwork } from "@/lib/network";
import HeardList from "@/components/HeardList";
import PayConfirm from "@/components/PayConfirm";
import QrScan from "@/components/QrScan";
import Receipt from "@/components/Receipt";
import Button from "@/components/ui/Button";
import Highlight from "@/components/ui/Highlight";
import { useToast } from "@/components/ui/Toast";

function PayScreen() {
  const params = useSearchParams();
  const router = useRouter();
  const toast = useToast();
  const { network } = useNetwork();
  const { state, dispatch, listen, stopListening, micOn, pay } = usePay();
  const [scanning, setScanning] = useState(false);

  useEffect(() => {
    const req = requestFromUrl(params);
    if (req) dispatch({ type: "OPEN", req, source: "link" });
  }, [params, dispatch]);

  const onConfirm = state.req && state.step !== "idle" && state.step !== "listening" && state.step !== "choosing";
  useEffect(() => {
    if (onConfirm) stopListening();
  }, [onConfirm, stopListening]);

  async function toggleMic() {
    if (micOn) return stopListening();
    setScanning(false);
    try {
      await listen();
    } catch {
      toast("Microphone blocked. Allow mic access, or scan the QR instead.", "error");
    }
  }

  function done() {
    dispatch({ type: "RESET" });
    router.replace("/pay");
  }

  if (state.step === "done")
    return <Receipt req={state.req} txHash={state.txHash} settledMs={state.settledMs} explorer={network.explorer} path={state.path} netId={network.id} invoiceParam={invoiceFor(params, state.req) ? params.get("i") : null} onDone={done} />;

  if (onConfirm)
    return <PayConfirm state={state} invoice={invoiceFor(params, state.req)} name={payeeName(params, state.req)} fromBlock={blockFor(params, state.req)} onPay={(o) => pay({ path: o.path, sourceKey: o.sourceKey })} onBack={() => dispatch({ type: "BACK" })} />;

  return (
    <div>
      <h1 className="text-3xl font-display font-extrabold"><Highlight>Pay</Highlight></h1>
      <p className="mt-1 text-muted">Hold your phone near the merchant&apos;s phone and tap listen.</p>

      <div className="my-8 flex justify-center">
        <button onClick={toggleMic} aria-pressed={micOn}
          className={`flex h-44 w-44 flex-col items-center justify-center gap-2 rounded-full border-4 font-semibold transition ${micOn ? "ft-pulse border-accent bg-accent/10 text-accent" : "border-line bg-panel text-fg hover:border-accent"}`}>
          <Ear size={44} />
          {micOn ? "Listening… tap to stop" : "Tap to listen"}
        </button>
      </div>

      <HeardList heard={state.heard} onPick={(id) => dispatch({ type: "PICK", id })} />

      <div className="mt-6">
        {scanning ? (
          <>
            <QrScan onRequest={(req) => { setScanning(false); dispatch({ type: "OPEN", req, source: "qr" }); }} />
            <Button variant="ghost" className="mt-2 w-full" onClick={() => setScanning(false)}>Close camera</Button>
          </>
        ) : (
          <Button variant="secondary" className="w-full" onClick={() => { stopListening(); setScanning(true); }}>
            <QrCode size={18} /> Scan QR instead
          </Button>
        )}
      </div>
    </div>
  );
}

export default function PayPage() {
  return (
    <Suspense>
      <PayScreen />
    </Suspense>
  );
}
