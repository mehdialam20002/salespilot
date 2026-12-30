import { z } from "zod";
import { env } from "./env";
import { AppError } from "./errors";
import { salesAnalytics, type AnalyticsFilter } from "./analytics";

export const aiReportSchema = z.object({
  executiveSummary: z.string().min(1), keyFindings: z.array(z.string()).min(1),
  recommendations: z.array(z.string()).min(1), observations: z.array(z.string()).default([]),
});
export type AiReport = z.infer<typeof aiReportSchema>;

/** Sends only aggregated metrics (never raw rows) to Gemini; validates the JSON reply. */
export async function generateAiInsights(filter: AnalyticsFilter = {}, fetchFn: typeof fetch = fetch): Promise<AiReport & { facts: unknown }> {
  if (!env.GEMINI_API_KEY) throw new AppError("AI_NOT_CONFIGURED", "AI is not configured. Set GEMINI_API_KEY on the server to enable AI Sales Intelligence.");
  const facts = await salesAnalytics(filter);
  if (facts.totalOrders === 0) throw new AppError("NO_DATA", "No sales data yet. Import a CSV first, then generate AI insights.");
  const prompt = `You are a sales analyst. Use ONLY these aggregated facts (do not invent numbers):\n${JSON.stringify(facts)}\nReply with JSON only: {"executiveSummary":string,"keyFindings":string[],"recommendations":string[],"observations":string[]} covering revenue trends, best categories, top products, anomalies and opportunities.`;
  let res: Response;
  try {
    res = await fetchFn(`https://generativelanguage.googleapis.com/v1beta/models/${env.GEMINI_MODEL}:generateContent`, {
      method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": env.GEMINI_API_KEY },
      body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { responseMimeType: "application/json", temperature: 0.3 } }),
    });
  } catch { throw new AppError("AI_UNAVAILABLE", "The AI service could not be reached. Please try again later."); }
  if (res.status === 429) throw new AppError("AI_RATE_LIMITED", "The AI service is rate limited right now. Please try again in a few minutes.");
  if (!res.ok) throw new AppError("AI_UNAVAILABLE", `The AI service returned an error (${res.status}). Please try again later.`);
  const json = (await res.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
  const text = json.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) throw new AppError("AI_INVALID_RESPONSE", "The AI service returned an empty response.");
  let parsed: unknown; try { parsed = JSON.parse(text); } catch { throw new AppError("AI_INVALID_RESPONSE", "The AI service returned invalid JSON."); }
  const report = aiReportSchema.safeParse(parsed);
  if (!report.success) throw new AppError("AI_INVALID_RESPONSE", "The AI response did not match the expected format.");
  return { ...report.data, facts };
}
