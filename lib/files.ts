import path from "node:path";

/** Absolute directory where uploaded files are stored. Kept outside public/ so nothing is served implicitly. */
export function uploadsDir() {
  return process.env.UPLOAD_DIR ? path.resolve(process.env.UPLOAD_DIR) : path.join(process.cwd(), "storage", "uploads");
}
