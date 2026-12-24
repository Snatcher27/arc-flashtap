// Whether this device should get real-time 3D, or keep the still render.
// cores/memory may be undefined (Safari reports neither memory nor, sometimes, cores): unknown is not low-end.
export function canRender3D({ reducedMotion, webgl, saveData, cores, memory }) {
  if (reducedMotion || !webgl || saveData) return false;
  if (cores !== undefined && cores <= 4) return false;
  if (memory !== undefined && memory <= 2) return false;
  return true;
}

// Browser-only: reads the inputs for canRender3D. Call from an effect or event, never during render.
export function readDevice() {
  let webgl = false;
  try {
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl2") || canvas.getContext("webgl");
    webgl = !!gl;
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
  } catch {
    webgl = false;
  }
  return {
    reducedMotion: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    webgl,
    saveData: !!navigator.connection?.saveData,
    cores: navigator.hardwareConcurrency || undefined,
    memory: navigator.deviceMemory,
  };
}
