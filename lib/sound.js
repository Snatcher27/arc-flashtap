"use client";
import { packBytes, unpackBytes } from "./chirpCodec";

const SAMPLE_RATE = 48000;
let ggPromise;
let ctx;
const instances = new Map();

function loadGgwave() {
  ggPromise ??= import("ggwave").then((m) => (m.default ?? m)());
  return ggPromise;
}

// Must first be called from a user gesture (tap) so mobile browsers allow audio.
export function audioContext() {
  ctx ??= new (window.AudioContext || window.webkitAudioContext)({ sampleRate: SAMPLE_RATE });
  if (ctx.state === "suspended") ctx.resume();
  return ctx;
}

function instance(gg, sampleRate) {
  if (!instances.has(sampleRate)) {
    const p = gg.getDefaultParameters();
    p.sampleRateInp = sampleRate;
    p.sampleRateOut = sampleRate;
    p.sampleFormatInp = gg.SampleFormat.GGWAVE_SAMPLE_FORMAT_F32;
    p.sampleFormatOut = gg.SampleFormat.GGWAVE_SAMPLE_FORMAT_F32;
    instances.set(sampleRate, gg.init(p));
  }
  return instances.get(sampleRate);
}

const protocol = (gg, ultrasonic) =>
  gg.ProtocolId[ultrasonic ? "GGWAVE_PROTOCOL_ULTRASOUND_FASTEST" : "GGWAVE_PROTOCOL_AUDIBLE_FASTEST"];

export async function chirp(bytes, { ultrasonic = false, volume = 50 } = {}) {
  const ac = audioContext();
  const gg = await loadGgwave();
  const raw = gg.encode(instance(gg, ac.sampleRate), packBytes(bytes), protocol(gg, ultrasonic), volume);
  const samples = new Float32Array(raw.buffer, raw.byteOffset, raw.length / 4);
  const buffer = ac.createBuffer(1, samples.length, ac.sampleRate);
  buffer.getChannelData(0).set(samples);
  const src = ac.createBufferSource();
  src.buffer = buffer;
  src.connect(ac.destination);
  await new Promise((done) => {
    src.onended = done;
    src.start();
  });
}

export async function startListening(onBytes) {
  const ac = audioContext();
  const gg = await loadGgwave();
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
  });
  const inst = instance(gg, ac.sampleRate);
  const source = ac.createMediaStreamSource(stream);
  // shortcut: ScriptProcessorNode is deprecated but works everywhere incl. iOS Safari; move to AudioWorklet if it is removed.
  const processor = ac.createScriptProcessor(1024, 1, 1);
  const mute = ac.createGain();
  mute.gain.value = 0;
  processor.onaudioprocess = (e) => {
    const frame = Float32Array.from(e.inputBuffer.getChannelData(0));
    const res = gg.decode(inst, new Int8Array(frame.buffer));
    if (res && res.length > 0) {
      const bytes = unpackBytes(String.fromCharCode(...new Uint8Array(res.buffer, res.byteOffset, res.length)));
      if (bytes) onBytes(bytes);
    }
  };
  source.connect(processor);
  processor.connect(mute);
  mute.connect(ac.destination);
  return () => {
    processor.disconnect();
    source.disconnect();
    mute.disconnect();
    stream.getTracks().forEach((t) => t.stop());
  };
}
