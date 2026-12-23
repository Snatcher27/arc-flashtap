import { describe, expect, it } from "vitest";
import ggwave from "ggwave";
import { decodeRequest, encodeRequest } from "./payload";
import { SAMPLE_RECEIPT, sampleRequest } from "./sample";
import { readChirp, renderChirp } from "./sound";

describe("sample payment", () => {
  it("is a $1 testnet request with a name, ready to chirp", () => {
    const r = decodeRequest(encodeRequest(sampleRequest()));
    expect(r.network).toBe("testnet");
    expect(r.amount).toBe(1_000_000n);
    expect(r.name).toBe("Corner Café");
    expect(r.note).toBe("Flat white");
  });
  it("points at a real FlashTap payment on Arc Testnet", () => {
    expect(SAMPLE_RECEIPT).toBe("/receipt?net=testnet&tx=0xbd37b7faba21a1a24aadf007fc2acd0e1e31fedba6429ff016bc4be2e2942139");
  });
});

describe("chirp round trip", () => {
  it("reads the request back from the very sound it plays", async () => {
    const gg = await (ggwave.default ?? ggwave)();
    const bytes = encodeRequest(sampleRequest());
    const samples = renderChirp(gg, 48000, bytes);
    expect(samples.length).toBeGreaterThan(48000); // over a second of audio
    const back = readChirp(gg, 48000, samples);
    expect(back).toEqual(bytes);
  });
});
