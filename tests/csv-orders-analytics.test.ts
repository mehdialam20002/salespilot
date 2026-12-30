import { writeFileSync, mkdtempSync } from "fs"; import { tmpdir } from "os"; import path from "path";
import { beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { processImportFile } from "@/lib/csv-import";
import { listOrders } from "@/lib/orders";
import { salesAnalytics } from "@/lib/analytics";
import { HEADER, makeUser, resetDb } from "./helpers";

const dir = mkdtempSync(path.join(tmpdir(), "sp-test-"));
async function importCsv(name: string, content: string, userId: string) {
  const file = path.join(dir, name); writeFileSync(file, content);
  const record = await prisma.import.create({ data: { uploadedById: userId, fileName: name } });
  await processImportFile(record.id, file).catch(() => {});
  return prisma.import.findUniqueOrThrow({ where: { id: record.id }, include: { errors: { orderBy: { rowNumber: "asc" } } } });
}
let userId = "";
beforeAll(async () => { await resetDb(); userId = (await makeUser("importer@test.dev", "MEMBER")).id; });

describe("CSV import", () => {
  it("imports valid rows and reports mixed invalid/duplicate rows with row numbers", async () => {
    const csv = [HEADER,
      "A1,Alice,Laptop,Electronics,2,1000.50,2026-01-05,Completed",
      "A2,Bob,Chair,Furniture,1,200,2026-01-06,Pending",
      "A1,Alice Again,Laptop,Electronics,1,500,2026-01-07,Completed", // duplicate in file
      "A3,,Shoes,Fashion,1,100,2026-01-08,Completed",                    // missing customer
      "A4,Dan,Shoes,Fashion,-1,100,2026-01-08,Completed",                // bad quantity
      "A5,Eve,Shoes,Fashion,1,-10,2026-01-08,Completed",                 // negative amount
      "A6,Fay,Shoes,Fashion,1,100,not-a-date,Completed",                 // bad date
      "A7,Gus,Shoes,Fashion,1,100,2026-01-09,Whatever",                  // bad status
    ].join("\n");
    const result = await importCsv("mixed.csv", csv, userId);
    expect(result.status).toBe("COMPLETED");
    expect(result.successfulRows).toBe(2); expect(result.failedRows).toBe(6); expect(result.processedRows).toBe(8);
    expect(result.errors.map((e) => e.rowNumber)).toEqual([4, 5, 6, 7, 8, 9]);
    expect(result.errors[0].errorMessage).toMatch(/Duplicate/);
  });
  it("rejects invalid headers and empty files", async () => {
    const bad = await importCsv("bad.csv", "Foo,Bar\n1,2", userId);
    expect(bad.status).toBe("FAILED"); expect(bad.errorSummary).toMatch(/Invalid CSV headers/);
    const empty = await importCsv("empty.csv", "", userId);
    expect(empty.status).toBe("FAILED");
  });
  it("second import of same order IDs counts them as duplicates, not double revenue", async () => {
    const csv = [HEADER, "A1,Alice,Laptop,Electronics,2,1000.50,2026-01-05,Completed"].join("\n");
    const result = await importCsv("again.csv", csv, userId);
    expect(result.successfulRows).toBe(0); expect(result.failedRows).toBe(1);
    expect(await prisma.order.count()).toBe(2);
  });
  it("processes a large CSV (20k rows) in batches with accurate progress", async () => {
    const lines = [HEADER];
    for (let i = 1; i <= 20000; i++) lines.push(`L${i},Cust ${i % 500},Widget,Gadgets,1,10.00,2026-02-01,Completed`);
    const result = await importCsv("large.csv", lines.join("\n"), userId);
    expect(result.status).toBe("COMPLETED"); expect(result.successfulRows).toBe(20000); expect(result.processedRows).toBe(20000);
  }, 120000);
});

describe("orders explorer + analytics", () => {
  it("paginates, searches, filters and sorts server-side", async () => {
    const page1 = await listOrders({ page: 1, pageSize: 10, sortBy: "orderId", sortDir: "asc" });
    expect(page1.total).toBe(20002); expect(page1.items).toHaveLength(10);
    const search = await listOrders({ search: "alice" });
    expect(search.total).toBe(1); expect(search.items[0].orderId).toBe("A1");
    const filtered = await listOrders({ category: "Furniture", status: "Pending", amountMin: 100, amountMax: 300 });
    expect(filtered.total).toBe(1);
    const none = await listOrders({ search: "no-such-customer-xyz" });
    expect(none.total).toBe(0); expect(none.items).toEqual([]);
    const dated = await listOrders({ dateFrom: "2026-01-06", dateTo: "2026-01-06T23:59:59Z" });
    expect(dated.items.map((o) => o.orderId)).toContain("A2");
  });
  it("analytics aggregates are correct, including date filter", async () => {
    const all = await salesAnalytics({});
    expect(all.totalOrders).toBe(20002);
    expect(all.totalRevenue).toBeCloseTo(20000 * 10 + 1000.5 + 200, 2);
    expect(all.revenueByCategory.find((c) => c.category === "Gadgets")?.orders).toBe(20000);
    const jan = await salesAnalytics({ dateFrom: "2026-01-01", dateTo: "2026-01-31" });
    expect(jan.totalOrders).toBe(2); expect(jan.totalRevenue).toBeCloseTo(1200.5, 2);
    expect(jan.averageOrderValue).toBeCloseTo(600.25, 2);
  });
});
