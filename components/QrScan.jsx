"use client";
import { useEffect, useId, useRef, useState } from "react";
import { requestFromUrl } from "@/lib/payload";

export default function QrScan({ onRequest }) {
  const id = useId().replace(/:/g, "");
  const [error, setError] = useState("");
  const onRequestRef = useRef(onRequest);
  useEffect(() => {
    onRequestRef.current = onRequest;
  }, [onRequest]);

  useEffect(() => {
    let scanner;
    let stopped = false;
    (async () => {
      const { Html5Qrcode } = await import("html5-qrcode");
      if (stopped) return;
      scanner = new Html5Qrcode(id);
      try {
        await scanner.start({ facingMode: "environment" }, { fps: 10, qrbox: 220 }, (text) => {
          let req = null;
          try {
            req = requestFromUrl(new URL(text).searchParams);
          } catch {}
          if (req) onRequestRef.current(req);
          else setError("That QR is not a FlashTap request");
        });
      } catch {
        setError("Camera not available. Allow camera access and try again.");
      }
    })();
    return () => {
      stopped = true;
      if (scanner?.isScanning) scanner.stop().catch(() => {});
    };
  }, [id]);

  return (
    <div>
      <div id={id} className="overflow-hidden rounded-2xl border border-line bg-black" />
      {error && <p className="mt-2 text-sm text-red-400" role="alert">{error}</p>}
    </div>
  );
}
