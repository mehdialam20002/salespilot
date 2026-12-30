import { prisma } from "@/lib/db";
import { requireUser, tokenFromCookieHeader, userFromToken } from "@/lib/auth";
export const runtime = "nodejs"; export const dynamic = "force-dynamic";
const esc = (s: string) => `"${s.replace(/"/g, '""')}"`;
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try { requireUser(await userFromToken(tokenFromCookieHeader(req.headers.get("cookie")))); }
  catch { return Response.json({ error: "You must be signed in." }, { status: 401 }); }
  const { id } = await params;
  const errors = await prisma.importError.findMany({ where: { importId: id }, orderBy: { rowNumber: "asc" } });
  const csv = ["Row Number,Raw Row,Error", ...errors.map((e) => `${e.rowNumber},${esc(e.rawRow)},${esc(e.errorMessage)}`)].join("\n");
  return new Response(csv, { headers: { "Content-Type": "text/csv", "Content-Disposition": `attachment; filename="import-${id}-rejected.csv"` } });
}
