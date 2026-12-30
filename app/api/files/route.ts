import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireApiUser, AuthError } from "@/lib/auth/session";
import { audit, verifySameOrigin, rateLimit, ApiError, errorResponse } from "@/lib/api/core";
import { uploadsDir } from "@/lib/files";

export const runtime = "nodejs";

const ALLOWED: Record<string, { mime: string; ext: string }> = {
  "audio/mpeg": { mime: "audio/mpeg", ext: "mp3" },
  "audio/mp3": { mime: "audio/mpeg", ext: "mp3" },
  "audio/wav": { mime: "audio/wav", ext: "wav" },
  "audio/x-wav": { mime: "audio/wav", ext: "wav" },
  "audio/wave": { mime: "audio/wav", ext: "wav" },
  "audio/ogg": { mime: "audio/ogg", ext: "ogg" },
  "audio/webm": { mime: "audio/webm", ext: "webm" },
  "audio/mp4": { mime: "audio/mp4", ext: "m4a" },
  "video/mp4": { mime: "video/mp4", ext: "mp4" },
  "video/webm": { mime: "video/webm", ext: "webm" },
  "application/pdf": { mime: "application/pdf", ext: "pdf" },
  "text/plain": { mime: "text/plain", ext: "txt" },
  "image/png": { mime: "image/png", ext: "png" },
  "image/jpeg": { mime: "image/jpeg", ext: "jpg" },
  "image/webp": { mime: "image/webp", ext: "webp" },
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": { mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", ext: "docx" },
};

const MAX_BYTES = Number(process.env.UPLOAD_MAX_MB ?? 8) * 1024 * 1024;

/** Magic-byte check so a mislabelled HTML or script file can never be stored as an allowed type. */
function sniff(buffer: Buffer, ext:string):boolean {
  const magic = (hex:string) => buffer.subarray(0,hex.length/2).equals(Buffer.from(hex,"hex"));
  const at = (offset:number, text:string)=>buffer.toString("latin1",offset,offset+text.length)===text;
  switch(ext) {
    case "pdf": return at(0,"%PDF-");
    case "wav": return at(0,"RIFF") && at(8,"WAVE");
    case "webp": return at(0,"RIFF") && at(8,"WEBP");
    case "jpg": return magic("ffd8ff");
    case "png": return magic("89504e470d0a1a0a");
    case "mp3": return at(0,"ID3") || (buffer[0]===255 && (buffer[1]&224)===224);
    case "ogg": return at(0,"OggS");
    case "mp4": case "m4a": return at(4,"ftyp");
    case "webm": return magic("1a45dfa3");
    case "docx": return magic("504b0304") && buffer.includes("word/document.xml") && buffer.includes("[Content_Types].xml");
    case "txt":
      try { new TextDecoder("utf-8",{fatal:true}).decode(buffer); return !buffer.includes(0); }
      catch { return false; }
    default: return false;
  }
}

export async function POST(request: Request) {
  try {
    verifySameOrigin(request);
    const { user } = await requireApiUser();
    await rateLimit(`upload:${user.id}`, 40, 3600);
    const length = Number(request.headers.get("content-length"));
    if (!Number.isSafeInteger(length) || length <= 0) throw new ApiError(411,"LENGTH_REQUIRED");
    if (length > MAX_BYTES+65536) throw new ApiError(413,"FILE_TOO_LARGE");
    const form = await request.formData();
    const file = form.get("file");
    const purpose = String(form.get("purpose") ?? "general").slice(0, 40);
    if (!(file instanceof File)) throw new ApiError(400, "FILE_REQUIRED");
    if (file.size <= 0) throw new ApiError(400, "FILE_EMPTY");
    if (file.size > MAX_BYTES) throw new ApiError(413, "FILE_TOO_LARGE", { maxBytes: MAX_BYTES });
    const type = ALLOWED[file.type.toLowerCase()];
    if (!type || !Object.hasOwn(ALLOWED,file.type.toLowerCase())) throw new ApiError(415, "FILE_TYPE_NOT_ALLOWED", { allowed: Object.keys(ALLOWED) });
    if (user.role === "STUDENT" && !(purpose === "assignment" || purpose === "message" || (purpose === "speaking" && type.mime.startsWith("audio/")))) throw new ApiError(403, "UPLOAD_NOT_ALLOWED");
    const buffer = Buffer.from(await file.arrayBuffer());
    if (!sniff(buffer,type.ext)) throw new ApiError(415, "FILE_CONTENT_MISMATCH");
    const dir = uploadsDir();
    await mkdir(dir, { recursive: true });
    const storedName = `${randomBytes(16).toString("hex")}.${type.ext}`;
    // Private uploads are runtime data outside the server bundle.
    await writeFile(path.join(/* turbopackIgnore: true */ dir, storedName), buffer, {flag:"wx",mode:0o600});
    const originalName = (file.name || `upload.${type.ext}`).replace(/[\p{Cc}\\/:*?"<>|]/gu, "_").slice(0, 180);
    const asset = await prisma.fileAsset.create({
      data: { ownerId: user.id, originalName, storedName, mime: type.mime, size: buffer.length, purpose, visibility: "PRIVATE" },
      select: { id: true, originalName: true, mime: true, size: true, purpose: true, createdAt: true },
    });
    await audit({ actorId: user.id, actorRole: user.role, action: "FILE_UPLOADED", entityType: "FileAsset", entityId: asset.id, metadata: { purpose, mime: type.mime, size: buffer.length } });
    return NextResponse.json({ file: asset }, { status: 201, headers: { "Cache-Control":"private, no-store" } });
  } catch (error) {
    if (error instanceof ApiError) return errorResponse(error.status, error.code, error.details);
    if (error instanceof AuthError) return errorResponse(error.status, error.code);
    console.error("upload failed");
    return errorResponse(500, "INTERNAL_ERROR");
  }
}
