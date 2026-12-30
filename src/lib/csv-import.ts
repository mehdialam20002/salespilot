import { createReadStream } from "fs";
import { parse } from "csv-parse";
import { Prisma } from "@prisma/client";
import { prisma } from "./db";
import { EXPECTED_HEADERS, parseRow, type OrderRow } from "./validation";

const BATCH = 1000;
type Pending = { rowNumber: number; raw: string; data: OrderRow };
type Failure = { rowNumber: number; raw: string; message: string };

async function flushBatch(importId: string, batch: Pending[], failures: Failure[], seen: Set<string>) {
  // Duplicate detection: within file (seen) and against DB.
  const ids = batch.map((b) => b.data.orderId);
  const existing = await prisma.order.findMany({ where: { orderId: { in: ids } }, select: { orderId: true } });
  const existingSet = new Set(existing.map((e) => e.orderId));
  const toInsert: Pending[] = [];
  for (const b of batch) {
    if (seen.has(b.data.orderId) || existingSet.has(b.data.orderId)) {
      failures.push({ rowNumber: b.rowNumber, raw: b.raw, message: `Duplicate Order ID: ${b.data.orderId}` });
    } else { seen.add(b.data.orderId); toInsert.push(b); }
  }
  let inserted = 0;
  if (toInsert.length) {
    // One transaction per batch (not one for all 50k): a failed batch does not lose prior batches.
    const res = await prisma.$transaction(async (tx) =>
      tx.order.createMany({
        data: toInsert.map((b) => ({ ...b.data, amount: new Prisma.Decimal(b.data.amount.toFixed(2)), importId })),
        skipDuplicates: true,
      }));
    inserted = res.count;
    if (inserted < toInsert.length) { // concurrent import inserted some first
      for (const b of toInsert.slice(inserted)) failures.push({ rowNumber: b.rowNumber, raw: b.raw, message: `Duplicate Order ID: ${b.data.orderId}` });
    }
  }
  if (failures.length) {
    await prisma.importError.createMany({ data: failures.map((f) => ({ importId, rowNumber: f.rowNumber, rawRow: f.raw.slice(0, 2000), errorMessage: f.message })) });
  }
  return { inserted, failed: failures.length };
}

/**
 * Streams a CSV file from disk, validates every row, inserts in batches of 1000,
 * and keeps the Import row updated so the UI can poll real progress.
 * Duplicate policy: first occurrence wins; later duplicates (in-file, in-DB, or
 * from a concurrent import) are recorded as rejected rows, never silently merged.
 */
export async function processImportFile(importId: string, filePath: string): Promise<void> {
  await prisma.import.update({ where: { id: importId }, data: { status: "PROCESSING", startedAt: new Date() } });
  let processed = 0, succeeded = 0, failed = 0, rowNumber = 1; // header is row 1
  const seen = new Set<string>();
  let batch: Pending[] = []; let failures: Failure[] = [];
  const parser = createReadStream(filePath).pipe(parse({ columns: true, skip_empty_lines: true, trim: true, bom: true, relax_column_count: true }));
  try {
    let headersChecked = false;
    for await (const record of parser as AsyncIterable<Record<string, string>>) {
      if (!headersChecked) {
        headersChecked = true;
        const headers = Object.keys(record).map((h) => h.trim());
        const missing = EXPECTED_HEADERS.filter((h) => !headers.includes(h));
        if (missing.length) throw new Error(`Invalid CSV headers. Missing: ${missing.join(", ")}. Expected: ${EXPECTED_HEADERS.join(", ")}`);
      }
      rowNumber++; processed++;
      const raw = EXPECTED_HEADERS.map((h) => record[h] ?? "").join(",");
      const parsed = parseRow(record);
      if (!parsed.success) failures.push({ rowNumber, raw, message: parsed.error.issues.map((i) => i.message).join("; ") });
      else batch.push({ rowNumber, raw, data: parsed.data });

      if (batch.length + failures.length >= BATCH) {
        const r = await flushBatch(importId, batch, failures, seen);
        succeeded += r.inserted; failed += r.failed; batch = []; failures = [];
        const current = await prisma.import.findUnique({ where: { id: importId }, select: { status: true } });
        if (current?.status === "CANCELLED") {
          await prisma.import.update({ where: { id: importId }, data: { totalRows: processed, processedRows: processed, successfulRows: succeeded, failedRows: failed, completedAt: new Date(), errorSummary: "Cancelled by user" } });
          parser.destroy(); return;
        }
        await prisma.import.update({ where: { id: importId }, data: { totalRows: processed, processedRows: processed, successfulRows: succeeded, failedRows: failed } });
      }
    }
    if (!headersChecked) throw new Error("CSV file is empty or has no header row.");
    if (batch.length || failures.length) { const r = await flushBatch(importId, batch, failures, seen); succeeded += r.inserted; failed += r.failed; }
    await prisma.import.update({ where: { id: importId }, data: { status: "COMPLETED", totalRows: processed, processedRows: processed, successfulRows: succeeded, failedRows: failed, completedAt: new Date(), errorSummary: failed ? `${failed} row(s) rejected; see error report.` : null } });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Import failed";
    await prisma.import.update({ where: { id: importId }, data: { status: "FAILED", totalRows: processed, processedRows: processed, successfulRows: succeeded, failedRows: failed, completedAt: new Date(), errorSummary: message } }).catch(() => {});
    throw err;
  }
}
