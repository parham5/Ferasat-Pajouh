import type { GraphicsSetting, ResolvedGraphics } from "./store";

const KEY = "ferasat.graphics";
const settings: readonly GraphicsSetting[] = ["auto", "light", "standard", "cinematic"];

const isSetting = (value: string | null): value is GraphicsSetting => settings.includes(value as GraphicsSetting);

/** A ?graphics= link wins over the saved choice, which wins over automatic detection. */
export function readSetting(): GraphicsSetting {
  const fromLink = new URLSearchParams(window.location.search).get("graphics");
  if (isSetting(fromLink)) return fromLink;
  try {
    const saved = window.localStorage.getItem(KEY);
    if (isSetting(saved)) return saved;
  } catch {
    // Storage can be blocked; automatic detection still works.
  }
  return "auto";
}

export function saveSetting(setting: GraphicsSetting) {
  try {
    window.localStorage.setItem(KEY, setting);
  } catch {
    // The choice simply lasts for this visit.
  }
}

type Capability = { webgl: boolean; software: boolean };

function probe(): Capability {
  try {
    const gl = document.createElement("canvas").getContext("webgl2");
    if (!gl) return { webgl: false, software: false };
    const info = gl.getExtension("WEBGL_debug_renderer_info");
    const renderer = String(info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return { webgl: true, software: /swiftshader|llvmpipe|software|basic render/i.test(renderer) };
  } catch {
    return { webgl: false, software: false };
  }
}

export function resolveGraphics(setting: GraphicsSetting): { quality: ResolvedGraphics; supported: boolean } {
  if (setting === "light") return { quality: "light", supported: true };
  const { webgl, software } = probe();
  if (!webgl) return { quality: "light", supported: false };
  if (setting !== "auto") return { quality: setting, supported: true };

  const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const constrained = (nav.deviceMemory ?? 8) < 4 || nav.hardwareConcurrency <= 2 || nav.connection?.saveData === true;
  // Cinematic costs a larger download, so it is always the visitor's own choice.
  return { quality: reduced || software || constrained ? "light" : "standard", supported: true };
}
