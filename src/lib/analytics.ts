import { Prisma } from "@prisma/client";
import { prisma } from "./db";

export type AnalyticsFilter = { dateFrom?: string | null; dateTo?: string | null; category?: string | null };
function whereOf(f: AnalyticsFilter): Prisma.OrderWhereInput {
  const where: Prisma.OrderWhereInput = {};
  if (f.category) where.category = f.category;
  if (f.dateFrom || f.dateTo) where.orderDate = { ...(f.dateFrom ? { gte: new Date(f.dateFrom) } : {}), ...(f.dateTo ? { lte: new Date(f.dateTo) } : {}) };
  return where;
}
export async function salesAnalytics(f: AnalyticsFilter = {}) {
  const where = whereOf(f);
  const [agg, customers, byCategory, byStatus, topProducts, monthly, categories] = await Promise.all([
    prisma.order.aggregate({ where, _sum: { amount: true, quantity: true }, _count: true, _avg: { amount: true } }),
    prisma.order.findMany({ where, distinct: ["customerName"], select: { customerName: true } }),
    prisma.order.groupBy({ by: ["category"], where, _sum: { amount: true }, _count: true, orderBy: { _sum: { amount: "desc" } } }),
    prisma.order.groupBy({ by: ["status"], where, _count: true }),
    prisma.order.groupBy({ by: ["product"], where, _sum: { amount: true }, _count: true, orderBy: { _sum: { amount: "desc" } }, take: 10 }),
    prisma.$queryRaw<{ month: Date; revenue: Prisma.Decimal; orders: bigint }[]>`
      SELECT date_trunc('month', "orderDate") AS month, COALESCE(SUM(amount),0) AS revenue, COUNT(*) AS orders
      FROM "Order" WHERE (${f.category ?? null}::text IS NULL OR category = ${f.category ?? null})
        AND (${f.dateFrom ? new Date(f.dateFrom) : null}::timestamp IS NULL OR "orderDate" >= ${f.dateFrom ? new Date(f.dateFrom) : null})
        AND (${f.dateTo ? new Date(f.dateTo) : null}::timestamp IS NULL OR "orderDate" <= ${f.dateTo ? new Date(f.dateTo) : null})
      GROUP BY month ORDER BY month`,
    prisma.order.findMany({ distinct: ["category"], select: { category: true }, orderBy: { category: "asc" } }),
  ]);
  const num = (d: Prisma.Decimal | null) => (d ? Number(d.toString()) : 0);
  return {
    totalRevenue: num(agg._sum.amount), totalOrders: agg._count, averageOrderValue: num(agg._avg.amount),
    totalCustomers: customers.length, totalUnitsSold: agg._sum.quantity ?? 0,
    revenueByCategory: byCategory.map((c) => ({ category: c.category, revenue: num(c._sum.amount), orders: c._count })),
    ordersByStatus: byStatus.map((s) => ({ status: s.status, orders: s._count })),
    topProducts: topProducts.map((p) => ({ product: p.product, revenue: num(p._sum.amount), orders: p._count })),
    revenueOverTime: monthly.map((m) => ({ month: new Date(m.month).toISOString().slice(0, 7), revenue: Number(m.revenue.toString()), orders: Number(m.orders) })),
    categories: categories.map((c) => c.category),
  };
}
