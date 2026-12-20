"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { encodeRequest } from "@/lib/payload";
import { chirp } from "@/lib/sound";
import { useProfile } from "@/hooks/useProfile";

const CHIRP_PERIOD_MS = 4000;
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));

// Repeats a request's chirp every 4 s until stopped. Start it from a tap: mobile audio needs a gesture.
export function useChirpLoop({ onError } = {}) {
  const { name } = useProfile(); // carried in the chirp so the payer sees who is asking
  const [chirping, setChirping] = useState(false);
  const on = useRef(false);
  const gen = useRef(0); // a stopped loop still awaiting its chirp must not keep running after a restart

  const stop = useCallback(() => {
    on.current = false;
    setChirping(false);
  }, []);
  // halt() only drops the flag (safe inside effects); the loop clears `chirping` when it exits.
  const halt = useCallback(() => {
    on.current = false;
  }, []);
  useEffect(() => halt, [halt]);

  const start = useCallback(
    async (request) => {
      if (on.current) return;
      const mine = ++gen.current;
      on.current = true;
      setChirping(true);
      const bytes = encodeRequest({ ...request, name });
      while (on.current && gen.current === mine) {
        const t0 = Date.now();
        try {
          await chirp(bytes);
        } catch {
          onError?.();
          break;
        }
        await sleep(Math.max(500, CHIRP_PERIOD_MS - (Date.now() - t0)));
      }
      if (gen.current !== mine) return;
      on.current = false;
      setChirping(false);
    },
    [onError, name],
  );

  return { chirping, start, stop, halt, toggle: (request) => (on.current ? stop() : start(request)) };
}
