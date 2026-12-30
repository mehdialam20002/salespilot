"use client";
import { useEffect, useState } from "react";
import { Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { gql, money } from "@/lib/client"; import { Card, Input, Skeleton } from "@/components/ui/primitives"; import { Shell } from "@/components/shell";
type Analytics = { totalRevenue: number; totalOrders: number; averageOrderValue: number; totalCustomers: number; totalUnitsSold: number;
  revenueByCategory: { category: string; revenue: number; orders: number }[]; ordersByStatus: { status: string; orders: number }[];
  topProducts: { product: string; revenue: number; orders: number }[]; revenueOverTime: { month: string; revenue: number; orders: number }[]; categories: string[] };
const COLORS = ["#6366f1","#10b981","#f59e0b","#ef4444","#06b6d4","#a855f7","#84cc16","#f97316"];
const QUERY = `query($input:AnalyticsInput){ salesAnalytics(input:$input){ totalRevenue totalOrders averageOrderValue totalCustomers totalUnitsSold revenueByCategory{category revenue orders} ordersByStatus{status orders} topProducts{product revenue orders} revenueOverTime{month revenue orders} categories } }`;
export default function DashboardPage() {
  const [data, setData] = useState<Analytics | null>(null); const [error, setError] = useState("");
  const [category, setCategory] = useState(""); const [from, setFrom] = useState(""); const [to, setTo] = useState("");
  useEffect(() => { setData(null);
    gql<{ salesAnalytics: Analytics }>(QUERY, { input: { category: category || null, dateFrom: from || null, dateTo: to || null } })
      .then((d) => setData(d.salesAnalytics)).catch((e) => setError((e as Error).message));
  }, [category, from, to]);
  const kpis = data ? [["Total Revenue", money(data.totalRevenue)], ["Total Orders", data.totalOrders.toLocaleString()], ["Average Order Value", money(data.averageOrderValue)], ["Total Customers", data.totalCustomers.toLocaleString()], ["Units Sold", data.totalUnitsSold.toLocaleString()]] : [];
  return <Shell>
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div><h1 className="text-2xl font-bold">Sales Dashboard</h1><p className="text-sm text-muted-foreground">Real aggregates from PostgreSQL.</p></div>
      <div className="flex flex-wrap gap-2">
        <select className="rounded-md border border-border bg-card px-3 py-2 text-sm" value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="">All categories</option>{(data?.categories ?? []).map((c) => <option key={c}>{c}</option>)}
        </select>
        <Input type="date" className="w-auto" value={from} onChange={(e) => setFrom(e.target.value)} />
        <Input type="date" className="w-auto" value={to} onChange={(e) => setTo(e.target.value)} />
      </div>
    </div>
    {error && <p className="text-red-600">{error}</p>}
    {!data && !error && <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">{Array.from({length:5}).map((_,i)=><Skeleton key={i} className="h-24"/>)}</div>}
    {data && data.totalOrders === 0 && <Card className="text-center text-muted-foreground">No sales data yet. Import a CSV to see analytics.</Card>}
    {data && data.totalOrders > 0 && <>
      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {kpis.map(([label, value]) => <Card key={label}><div className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</div><div className="mt-1 text-2xl font-bold">{value}</div></Card>)}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card><h2 className="mb-4 font-semibold">Revenue over time (monthly)</h2><ResponsiveContainer width="100%" height={280}>
          <LineChart data={data.revenueOverTime}><CartesianGrid strokeDasharray="3 3"/><XAxis dataKey="month"/><YAxis tickFormatter={(v:number)=>money(v)}/><Tooltip formatter={(v:number)=>money(v)}/><Line type="monotone" dataKey="revenue" stroke="#6366f1" strokeWidth={2}/></LineChart></ResponsiveContainer></Card>
        <Card><h2 className="mb-4 font-semibold">Revenue by category</h2><ResponsiveContainer width="100%" height={280}>
          <BarChart data={data.revenueByCategory}><CartesianGrid strokeDasharray="3 3"/><XAxis dataKey="category"/><YAxis tickFormatter={(v:number)=>money(v)}/><Tooltip formatter={(v:number)=>money(v)}/><Bar dataKey="revenue" fill="#10b981"/></BarChart></ResponsiveContainer></Card>
        <Card><h2 className="mb-4 font-semibold">Orders by category</h2><ResponsiveContainer width="100%" height={280}>
          <BarChart data={data.revenueByCategory}><CartesianGrid strokeDasharray="3 3"/><XAxis dataKey="category"/><YAxis/><Tooltip/><Bar dataKey="orders" fill="#f59e0b"/></BarChart></ResponsiveContainer></Card>
        <Card><h2 className="mb-4 font-semibold">Order status</h2><ResponsiveContainer width="100%" height={280}>
          <PieChart><Pie data={data.ordersByStatus} dataKey="orders" nameKey="status" outerRadius={95} label>
            {data.ordersByStatus.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}</Pie><Tooltip/><Legend/></PieChart></ResponsiveContainer></Card>
        <Card className="lg:col-span-2"><h2 className="mb-4 font-semibold">Top 10 products by revenue</h2><ResponsiveContainer width="100%" height={300}>
          <BarChart data={data.topProducts} layout="vertical"><CartesianGrid strokeDasharray="3 3"/><XAxis type="number" tickFormatter={(v:number)=>money(v)}/><YAxis type="category" dataKey="product" width={180}/><Tooltip formatter={(v:number)=>money(v)}/><Bar dataKey="revenue" fill="#6366f1"/></BarChart></ResponsiveContainer></Card>
      </div></>}
  </Shell>;
}
