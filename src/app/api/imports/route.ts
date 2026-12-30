import { createHash } from "crypto";
import { createWriteStream } from "fs";
import { mkdir, unlink } from "fs/promises";
import { tmpdir } from "os";
import path from "path";
import { Readable } from "stream";
import { pipeline } from "stream/promises";
import { prisma } from "@/lib/db";
import { env } from "@/lib/env";
import { requireRole, tokenFromCookieHeader, userFromToken } from "@/lib/auth";
import { processImportFile } from "@/lib/csv-import";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Secure multipart-free upload: the browser POSTs the raw CSV body with an
 * x-file-name header. We stream it to a temp file (never fully in memory),
 * hash it to reject exact duplicate imports, return 202 with the import id,
 * and process in the background while the UI polls GraphQL for progress.
 * NOTE: background processing assumes a long-running Node server; on pure
 * serverless platforms move processImportFile to a queue/worker (see README).
 */
export async function POST(req: Request) {
  try {
    const origin = req.headers.get("origin"); const host = req.headers.get("host");
    if (origin && host && new URL(origin).host !== host) return Response.json({ error: "Cross-origin upload blocked." }, { status: 403 });
    const user = requireRole(await userFromToken(tokenFromCookieHeader(req.headers.get("cookie"))), ["ADMIN", "MEMBER"]);
    const fileName = req.headers.get("x-file-name") ?? "";
    if (!fileName.toLowerCase().endsWith(".csv")) return Response.json({ error: "Only .csv files are allowed." }, { status: 400 });
    if (!req.body) return Response.json({ error: "No file received." }, { status: 400 });

    const dir = path.join(tmpdir(), "salespilot-imports"); await mkdir(dir, { recursive: true });
    const tempPath = path.join(dir, `${Date.now()}-${Math.random().toString(36).slice(2)}.csv`);
    const hash = createHash("sha256"); let bytes = 0; const maxBytes = env.MAX_UPLOAD_MB * 1024 * 1024;
    const source = Readable.fromWeb(req.body as never);
    source.on("data", (chunk: Buffer) => { bytes += chunk.length; hash.update(chunk); if (bytes > maxBytes) source.destroy(new Error("FILE_TOO_LARGE")); });
    try { await pipeline(source, createWriteStream(tempPath)); }
    catch (e) { await unlink(tempPath).catch(() => {});
      return Response.json({ error: (e as Error).message === "FILE_TOO_LARGE" ? `File is larger than ${env.MAX_UPLOAD_MB} MB.` : "Upload failed." }, { status: 400 }); }
    if (bytes === 0) { await unlink(tempPath).catch(() => {}); return Response.json({ error: "File is empty." }, { status: 400 }); }

    const fileHash = hash.digest("hex");
    const duplicate = await prisma.import.findFirst({ where: { fileHash, status: { in: ["PROCESSING", "COMPLETED"] } } });
    if (duplicate) { await unlink(tempPath).catch(() => {});
      return Response.json({ error: "This exact file was already imported. Duplicate import blocked.", importId: duplicate.id }, { status: 409 }); }

    const record = await prisma.import.create({ data: { uploadedById: user.id, fileName: path.basename(fileName), fileHash } });
    void processImportFile(record.id, tempPath).catch(() => {}).finally(() => unlink(tempPath).catch(() => {}));
    return Response.json({ importId: record.id }, { status: 202 });
  } catch (e) {
    const code = (e as { code?: string }).code;
    const status = code === "UNAUTHENTICATED" || code === "ACCOUNT_DEACTIVATED" ? 401 : code === "FORBIDDEN" ? 403 : 500;
    return Response.json({ error: status === 500 ? "Upload failed." : (e as Error).message }, { status });
  }
}
