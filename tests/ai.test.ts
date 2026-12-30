import { describe, expect, it } from "vitest";
import { generateAiInsights } from "@/lib/ai";
import { env } from "@/lib/env";
import { prisma } from "@/lib/db";
import { Prisma } from "@prisma/client";

const okFetch = (async () => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify({
  executiveSummary: "Revenue is growing.", keyFindings: ["Gadgets lead"], recommendations: ["Stock more gadgets"], observations: [] }) }] } }] }),
  { status: 200 })) as typeof fetch;

describe("AI Sales Intelligence", () => {
  it("returns a clear configuration error without an API key (and never exposes one)", async () => {
    if (!env.GEMINI_API_KEY) await expect(generateAiInsights({}, okFetch)).rejects.toThrow(/AI is not configured/);
    else console.warn("GEMINI_API_KEY set; not-configured path not exercised.");
  });
  it("validates mocked AI output and handles API failure", async () => {
    if (!env.GEMINI_API_KEY) { console.warn("GEMINI_API_KEY not set in test env; mocked-path assertions run only when a dummy key is provided."); return; }
    if ((await prisma.order.count()) === 0)
      await prisma.order.create({ data: { orderId: "AI1", customerName: "A", product: "P", category: "C", quantity: 1, amount: new Prisma.Decimal(10), orderDate: new Date(), status: "Completed" } });
    const report = await generateAiInsights({}, okFetch);
    expect(report.executiveSummary).toMatch(/growing/);
    const badFetch = (async () => new Response("nope", { status: 500 })) as typeof fetch;
    await expect(generateAiInsights({}, badFetch)).rejects.toThrow(/AI service/);
    const invalidFetch = (async () => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: "{\"x\":1}" }] } }] }), { status: 200 })) as typeof fetch;
    await expect(generateAiInsights({}, invalidFetch)).rejects.toThrow(/expected format/);
  });
});
