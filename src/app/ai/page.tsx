"use client";
import { useState } from "react"; import { Sparkles } from "lucide-react";
import { gql } from "@/lib/client"; import { Button, Card } from "@/components/ui/primitives"; import { Shell } from "@/components/shell";
type Report = { executiveSummary: string; keyFindings: string[]; recommendations: string[]; observations: string[] };
export default function AiPage() {
  const [report, setReport] = useState<Report | null>(null); const [error, setError] = useState(""); const [loading, setLoading] = useState(false);
  const generate = async () => { setLoading(true); setError("");
    try { const d = await gql<{ generateAIInsights: Report }>(`mutation{ generateAIInsights{ executiveSummary keyFindings recommendations observations } }`); setReport(d.generateAIInsights); }
    catch (e) { setError((e as Error).message); } finally { setLoading(false); } };
  const section = (title: string, items: string[]) => <Card><h2 className="mb-2 font-semibold">{title}</h2>
    <ul className="list-disc space-y-1 pl-5 text-sm">{items.map((x, i) => <li key={i}>{x}</li>)}</ul></Card>;
  return <Shell>
    <h1 className="mb-1 flex items-center gap-2 text-2xl font-bold"><Sparkles className="text-primary"/> AI Sales Intelligence</h1>
    <p className="mb-5 max-w-2xl text-sm text-muted-foreground">Generates a report from aggregated database metrics only. Raw orders are never sent to the AI, and AI recommendations are clearly separate from database facts on the dashboard.</p>
    <Button onClick={generate} disabled={loading}>{loading ? "Analysing…" : "Generate AI report"}</Button>
    {error && <Card className="mt-5 border-red-300 text-sm text-red-700">{error}</Card>}
    {report && <div className="mt-6 space-y-4">
      <Card><h2 className="mb-2 font-semibold">Executive summary</h2><p className="text-sm">{report.executiveSummary}</p></Card>
      {section("Key findings", report.keyFindings)}{section("Recommendations", report.recommendations)}{section("Observations", report.observations)}
    </div>}
  </Shell>;
}
