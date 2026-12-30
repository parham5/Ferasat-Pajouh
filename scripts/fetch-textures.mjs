// Downloads the CC0 Poly Haven materials and writes web-sized WebP copies to public/textures.
// Usage: node scripts/fetch-textures.mjs [directory-with-already-downloaded-2k-jpgs]
import { existsSync } from "node:fs";
import { mkdir, readFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const materials = ["brick_wall_005", "red_brick_03", "stone_floor"];
const maps = { diff: 80, nor_gl: 86, arm: 74 };
// The 2K set only serves the Cinematic setting, so it leaves out the packed AO/roughness maps.
const sizes = { "1k": { px: 1024, maps: ["diff", "nor_gl", "arm"] }, "2k": { px: 2048, maps: ["diff", "nor_gl"] } };
const cacheDir = process.argv[2];

for (const material of materials) {
  for (const map of Object.keys(maps)) {
    const file = `${material}_${map}_2k.jpg`;
    const cached = cacheDir && path.join(cacheDir, file);
    let source;
    if (cached && existsSync(cached)) {
      source = await readFile(cached);
    } else {
      const response = await fetch(`https://dl.polyhaven.org/file/ph-assets/Textures/jpg/2k/${material}/${file}`, {
        headers: { "User-Agent": "asset-fetch/1.0" },
      });
      if (!response.ok) throw new Error(`${file}: HTTP ${response.status}`);
      source = Buffer.from(await response.arrayBuffer());
    }
    for (const [name, size] of Object.entries(sizes)) {
      if (!size.maps.includes(map)) continue;
      const directory = path.join("public/textures", name);
      await mkdir(directory, { recursive: true });
      const info = await sharp(source)
        .resize(size.px, size.px)
        .webp({ quality: maps[map], effort: 6 })
        .toFile(path.join(directory, `${material}_${map}.webp`));
      console.log(`${name}/${material}_${map}.webp ${(info.size / 1024).toFixed(0)} KB`);
    }
  }
}
