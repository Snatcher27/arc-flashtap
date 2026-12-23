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

// The chirp for `bytes` as audio samples.
export function renderChirp(gg, sampleRate, bytes, { ultrasonic = false, volume = 50 } = {}) {
  const raw = gg.encode(instance(gg, sampleRate), packBytes(bytes), protocol(gg, ultrasonic), volume);
  return new Float32Array(raw.buffer, raw.byteOffset, raw.length / 4).slice();
}

// Read a chirp back out of audio samples, the way a listening phone does, frame by frame. null if none is found.
export function readChirp(gg, sampleRate, samples) {
  const inst = instance(gg, sampleRate);
  const padded = new Float32Array(samples.length + sampleRate); // trailing quiet lets the decoder finish
  padded.set(samples);
  for (let at = 0; at < padded.length; at += 1024) {
    const frame = padded.slice(at, at + 1024);
    const res = gg.decode(inst, new Int8Array(frame.buffer));
    if (res && res.length > 0) return unpackBytes(String.fromCharCode(...new Uint8Array(res.buffer, res.byteOffset, res.length)));
  }
  return null;
}

// Play a request's chirp and also read it back from the same samples, so one phone can show what a payer would see.
export async function chirpAndRead(bytes) {
  const ac = audioContext();
  const gg = await loadGgwave();
  const samples = renderChirp(gg, ac.sampleRate, bytes);
  const played = playSamples(ac, samples);
  const read = readChirp(gg, ac.sampleRate, samples);
  await played;
  return read;
}

async function playSamples(ac, samples) {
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

export async function chirp(bytes, { ultrasonic = false, volume = 50 } = {}) {
  const ac = audioContext();
  const gg = await loadGgwave();
  await playSamples(ac, renderChirp(gg, ac.sampleRate, bytes, { ultrasonic, volume }));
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
