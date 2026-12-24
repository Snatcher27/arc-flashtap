// Reads the header and JSON chunk of a binary glTF (.glb) file.
const MAGIC = 0x46546c67; // "glTF"
const CHUNK_JSON = 0x4e4f534a; // "JSON"
const CHUNK_BIN = 0x004e4942; // "BIN\0"

export function readGlb(buffer) {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.byteLength < 20 || view.getUint32(0, true) !== MAGIC) throw new Error("Not a GLB file");
  if (view.getUint32(4, true) !== 2) throw new Error("Unsupported GLB version");
  const total = Math.min(view.getUint32(8, true), bytes.byteLength);
  const jsonLength = view.getUint32(12, true);
  if (view.getUint32(16, true) !== CHUNK_JSON || 20 + jsonLength > total) throw new Error("GLB has no JSON chunk");
  const json = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + jsonLength)));
  let binLength = 0;
  const at = 20 + jsonLength;
  if (at + 8 <= total && view.getUint32(at + 4, true) === CHUNK_BIN) {
    binLength = view.getUint32(at, true);
    if (at + 8 + binLength > total) throw new Error("GLB is truncated: BIN chunk runs past the end");
  }
  return { json, binLength };
}
