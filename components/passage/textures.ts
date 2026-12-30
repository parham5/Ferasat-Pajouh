import * as THREE from "three";
import type { Language, Level } from "@/content/levels";
import { WORDS } from "@/content/levels";

const FACE: Record<Language, string> = {
  fa: "'Vazirmatn Variable', Tahoma, sans-serif",
  en: "'Inter Variable', Arial, sans-serif",
  tr: "'Inter Variable', Arial, sans-serif",
};

const canvasOf = (width: number, height: number) => {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const g = canvas.getContext("2d");
  if (!g) throw new Error("2D canvas is unavailable");
  return { canvas, g };
};

const toTexture = (canvas: HTMLCanvasElement, repeat: boolean, anisotropy: number) => {
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = anisotropy;
  if (repeat) texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  return texture;
};

/** Small deterministic noise so glaze varies tile to tile without changing between visits. */
const noise = (n: number) => {
  const s = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  return s - Math.floor(s);
};

const star = (g: CanvasRenderingContext2D, x: number, y: number, r: number, inner = 0.765, turn = 0) => {
  g.beginPath();
  for (let i = 0; i < 16; i++) {
    const a = (Math.PI * i) / 8 + turn;
    const d = i % 2 ? r * inner : r;
    g.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
  }
  g.closePath();
};

/** Khatam-o-chalipa: the classic eight-pointed star and cross tiling, 4 x 4 per texture. */
export function starTile(anisotropy: number) {
  const size = 1024;
  const cells = 4;
  const step = size / cells;
  const { canvas, g } = canvasOf(size, size);
  g.fillStyle = "#0f5551";
  g.fillRect(0, 0, size, size);
  for (let row = 0; row <= cells; row++) {
    for (let col = 0; col <= cells; col++) {
      const id = (row % cells) * 7 + (col % cells) * 13;
      const x = (col + 0.5) * step;
      const y = (row + 0.5) * step;
      star(g, x, y, step * 0.5);
      const glaze = noise(id);
      g.fillStyle = `hsl(${176 + glaze * 7} ${62 + glaze * 10}% ${25 + noise(id + 3) * 8}%)`;
      g.fill();
      g.lineWidth = 9;
      g.strokeStyle = "#cdb78f";
      g.stroke();
      star(g, x, y, step * 0.29, 0.62);
      g.fillStyle = "#e6d3a8";
      g.fill();
      star(g, x, y, step * 0.2, 0.62, Math.PI / 8);
      g.fillStyle = "#0c4543";
      g.fill();
      g.beginPath();
      g.arc(x, y, step * 0.055, 0, Math.PI * 2);
      g.fillStyle = "#c9762f";
      g.fill();
      // Centre of the cross that is left between four stars.
      const cx = col * step;
      const cy = row * step;
      g.save();
      g.translate(cx, cy);
      g.rotate(Math.PI / 4);
      g.fillStyle = "#e6d3a8";
      g.fillRect(-step * 0.085, -step * 0.085, step * 0.17, step * 0.17);
      g.fillStyle = "#167d78";
      g.fillRect(-step * 0.05, -step * 0.05, step * 0.1, step * 0.1);
      g.restore();
    }
  }
  return toTexture(canvas, true, anisotropy);
}

/** Timber girih screen with lamplight behind a few coloured panes. Returns colour and light maps. */
export function screenLattice(anisotropy: number) {
  const size = 512;
  const step = size / 4;
  const colour = canvasOf(size, size);
  const light = canvasOf(size, size);
  colour.g.fillStyle = "#6b4522";
  colour.g.fillRect(0, 0, size, size);
  light.g.fillStyle = "#c9863c";
  light.g.fillRect(0, 0, size, size);
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 4; col++) {
      const pick = noise(row * 5 + col * 11 + 2);
      star(light.g, (col + 0.5) * step, (row + 0.5) * step, step * 0.46);
      light.g.fillStyle = pick > 0.72 ? "#1f8f88" : pick > 0.45 ? "#e8a24c" : "#b9671f";
      light.g.fill();
    }
  }
  for (const { g, ink } of [{ g: colour.g, ink: "#3a2413" }, { g: light.g, ink: "#000" }]) {
    g.strokeStyle = ink;
    g.lineWidth = 11;
    for (let row = -1; row <= 4; row++) {
      for (let col = -1; col <= 4; col++) {
        star(g, (col + 0.5) * step, (row + 0.5) * step, step * 0.5);
        g.stroke();
        g.strokeRect(col * step + step * 0.36, row * step + step * 0.36, step * 0.28, step * 0.28);
      }
    }
    g.lineWidth = 16;
    g.strokeRect(0, 0, size, size);
  }
  return { colour: toTexture(colour.canvas, true, anisotropy), light: toTexture(light.canvas, true, anisotropy) };
}

/** Waits for the self-hosted faces so inscriptions never fall back mid-draw. */
export async function loadInscriptionFonts() {
  await Promise.all([
    document.fonts.load("800 80px 'Vazirmatn Variable'", "سلام"),
    document.fonts.load("600 80px 'Inter Variable'", "Hello ğışç"),
  ]);
}

function fitted(g: CanvasRenderingContext2D, text: string, language: Language, weight: number, size: number, width: number) {
  let px = size;
  do {
    g.font = `${weight} ${px}px ${FACE[language]}`;
    px -= 4;
  } while (g.measureText(text).width > width && px > 24);
}

/** Glazed inscription. Raised lettering is read back from the same image as a bump map. */
export function inscription(level: Level, language: Language, scale: number, anisotropy: number) {
  const crown = language === "fa";
  const width = (crown ? 1280 : 640) * scale;
  const height = (crown ? 406 : 906) * scale;
  const { canvas, g } = canvasOf(width, height);
  g.scale(scale, scale);
  const w = width / scale;
  const h = height / scale;
  g.fillStyle = "#0e514e";
  g.fillRect(0, 0, w, h);

  const step = crown ? 67 : 80;
  for (let row = 0; row * step < h + step; row++) {
    for (let col = 0; col * step < w + step; col++) {
      const id = row * 17 + col * 31;
      star(g, col * step, row * step, step * 0.5);
      g.fillStyle = `hsl(${175 + noise(id) * 8} 64% ${22 + noise(id + 5) * 9}%)`;
      g.fill();
      g.lineWidth = 2.6;
      g.strokeStyle = "rgba(214,190,145,.62)";
      g.stroke();
      star(g, col * step, row * step, step * 0.17, 0.6);
      g.fillStyle = "rgba(222,190,128,.8)";
      g.fill();
    }
  }

  g.direction = crown ? "rtl" : "ltr";
  g.textAlign = "center";
  g.textBaseline = "middle";
  const cartouche = (inset: number, top: number, bottom: number, bite: number) => {
    const l = inset;
    const r = w - inset;
    const mid = (top + bottom) / 2;
    g.beginPath();
    g.moveTo(l + bite, top);
    g.lineTo(r - bite, top);
    g.quadraticCurveTo(r - bite * 0.9, mid - (mid - top) * 0.35, r, mid);
    g.quadraticCurveTo(r - bite * 0.9, mid + (mid - top) * 0.35, r - bite, bottom);
    g.lineTo(l + bite, bottom);
    g.quadraticCurveTo(l + bite * 0.9, mid + (mid - top) * 0.35, l, mid);
    g.quadraticCurveTo(l + bite * 0.9, mid - (mid - top) * 0.35, l + bite, top);
    g.closePath();
  };
  const ground = (inset: number, top: number, bottom: number, bite: number) => {
    cartouche(inset, top, bottom, bite);
    g.fillStyle = "#0a3533";
    g.fill();
    g.lineWidth = 9;
    g.strokeStyle = "#dcb774";
    g.stroke();
    cartouche(inset + 17, top + 15, bottom - 15, bite);
    g.lineWidth = 2.5;
    g.strokeStyle = "rgba(233,184,114,.6)";
    g.stroke();
  };

  const word = WORDS[level][language];
  if (crown) {
    ground(70, 34, h - 34, 90);
    g.fillStyle = "#f7f0df";
    fitted(g, word, language, 800, 236, w - 420);
    g.fillText(word, w / 2, h / 2 + 4);
  } else {
    ground(18, 350, 600, 40);
    g.fillStyle = "#f7f0df";
    fitted(g, word, language, 650, 132, w - 124);
    g.fillText(word, w / 2, 480);
    // Level mark in a star above the word.
    star(g, w / 2, 205, 96);
    g.fillStyle = "#0a3533";
    g.fill();
    g.lineWidth = 7;
    g.strokeStyle = "#dcb774";
    g.stroke();
    g.fillStyle = "#e9b872";
    g.font = `650 72px ${FACE.en}`;
    g.fillText(level, w / 2, 211);
  }
  return toTexture(canvas, false, anisotropy);
}
