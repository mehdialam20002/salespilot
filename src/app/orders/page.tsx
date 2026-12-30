"use client";
import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { gql, money } from "@/lib/client"; import { Button, Card, Input, Skeleton } from "@/components/ui/primitives"; import { Shell } from "@/components/shell";
type Order = { id: string; orderId: string; customerName: string; product: string; category: string; quantity: number; amount: string; orderDate: string; status: string };
type Page = { items: Order[]; total: number; page: number; totalPages: number };
const QUERY = `query($input:OrdersInput){ orders(input:$input){ total page totalPages items{ id orderId customerName product category quantity amount orderDate status } } }`;
const STATUSES = ["Completed","Pending","Cancelled","Returned","Shipped","Delivered","Processing","Refunded"];
function OrdersInner() {
  const params = useSearchParams(); const router = useRouter();
  const [data, setData] = useState<Page | null>(null); const [error, setError] = useState("");
  const get = (k: string, d = "") => params.get(k) ?? d;
  const set = (patch: Record<string, string>) => {
    const next = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(patch)) { if (v) next.set(k, v); else next.delete(k); }
    if (!("page" in patch)) next.delete("page");
    router.replace(`/orders?${next.toString()}`);
  };
  useEffect(() => { setData(null);
    const num = (k: string) => { const v = params.get(k); return v ? Number(v) : null; };
    gql<{ orders: Page }>(QUERY, { input: { search: get("search") || null, category: get("category") || null, status: get("status") || null,
      dateFrom: get("from") || null, dateTo: get("to") || null, amountMin: num("min"), amountMax: num("max"),
      page: Number(get("page", "1")), pageSize: 25, sortBy: get("sort", "orderDate"), sortDir: get("dir", "desc") } })
      .then((d) => setData(d.orders)).catch((e) => setError((e as Error).message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.toString()]);
  const th = (label: string, key: string) => (
    <th className="cursor-pointer px-3 py-2 text-left font-medium hover:text-primary" onClick={() => set({ sort: key, dir: get("sort") === key && get("dir", "desc") === "desc" ? "asc" : "desc" })}>
      {label}{get("sort", "orderDate") === key ? (get("dir", "desc") === "desc" ? " ↓" : " ↑") : ""}</th>);
  return <Shell>
    <h1 className="mb-1 text-2xl font-bold">Sales Orders</h1>
    <p className="mb-5 text-sm text-muted-foreground">Server-side pagination and filters. The URL holds the full view, so it can be copied and shared.</p>
    <Card className="mb-4"><div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
      <Input placeholder="Search customer or Order ID" defaultValue={get("search")} onKeyDown={(e) => e.key === "Enter" && set({ search: (e.target as HTMLInputElement).value })} />
      <Input placeholder="Category" defaultValue={get("category")} onKeyDown={(e) => e.key === "Enter" && set({ category: (e.target as HTMLInputElement).value })} />
      <select className="rounded-md border border-border bg-card px-3 py-2 text-sm" value={get("status")} onChange={(e) => set({ status: e.target.value })}>
        <option value="">All statuses</option>{STATUSES.map((s) => <option key={s}>{s}</option>)}</select>
      <div className="flex gap-2"><Input type="number" placeholder="Min ₹" defaultValue={get("min")} onBlur={(e) => set({ min: e.target.value })} />
      <Input type="number" placeholder="Max ₹" defaultValue={get("max")} onBlur={(e) => set({ max: e.target.value })} /></div>
      <Input type="date" defaultValue={get("from")} onChange={(e) => set({ from: e.target.value })} />
      <Input type="date" defaultValue={get("to")} onChange={(e) => set({ to: e.target.value })} />
      <Button variant="outline" onClick={() => router.replace("/orders")}>Clear all filters</Button>
    </div></Card>
    {error && <p className="text-red-600">{error}</p>}
    {!data && !error && <Skeleton className="h-96 w-full" />}
    {data && <>
      <p className="mb-2 text-sm text-muted-foreground">{data.total.toLocaleString()} matching records · page {data.page} of {data.totalPages}</p>
      <Card className="overflow-x-auto p-0"><table className="w-full text-sm">
        <thead className="border-b border-border bg-muted/50"><tr>{th("Order ID","orderId")}{th("Customer","customerName")}<th className="px-3 py-2 text-left font-medium">Product</th><th className="px-3 py-2 text-left font-medium">Category</th>{th("Qty","quantity")}{th("Amount","amount")}{th("Date","orderDate")}<th className="px-3 py-2 text-left font-medium">Status</th></tr></thead>
        <tbody>{data.items.map((o) => <tr key={o.id} className="border-b border-border/60">
          <td className="px-3 py-2 font-mono text-xs">{o.orderId}</td><td className="px-3 py-2">{o.customerName}</td><td className="px-3 py-2">{o.product}</td>
          <td className="px-3 py-2">{o.category}</td><td className="px-3 py-2">{o.quantity}</td><td className="px-3 py-2">{money(Number(o.amount))}</td>
          <td className="px-3 py-2">{o.orderDate.slice(0, 10)}</td><td className="px-3 py-2">{o.status}</td></tr>)}
          {data.items.length === 0 && <tr><td colSpan={8} className="px-3 py-10 text-center text-muted-foreground">No orders match these filters.</td></tr>}
        </tbody></table></Card>
      <div className="mt-4 flex gap-2">
        <Button variant="outline" disabled={data.page <= 1} onClick={() => set({ page: String(data.page - 1) })}>Previous</Button>
        <Button variant="outline" disabled={data.page >= data.totalPages} onClick={() => set({ page: String(data.page + 1) })}>Next</Button>
      </div></>}
  </Shell>;
}
export default function OrdersPage() { return <Suspense><OrdersInner /></Suspense>; }
