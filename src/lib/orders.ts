import { Prisma } from "@prisma/client";
import { prisma } from "./db";
import { ordersFilterSchema } from "./validation";

export async function listOrders(input: unknown) {
  const f = ordersFilterSchema.parse(input ?? {});
  const where: Prisma.OrderWhereInput = {};
  if (f.search) where.OR = [{ customerName: { contains: f.search, mode: "insensitive" } }, { orderId: { contains: f.search, mode: "insensitive" } }];
  if (f.category) where.category = f.category;
  if (f.status) where.status = f.status;
  if (f.dateFrom || f.dateTo) where.orderDate = { ...(f.dateFrom ? { gte: new Date(f.dateFrom) } : {}), ...(f.dateTo ? { lte: new Date(f.dateTo) } : {}) };
  if (f.amountMin != null || f.amountMax != null) where.amount = { ...(f.amountMin != null ? { gte: f.amountMin } : {}), ...(f.amountMax != null ? { lte: f.amountMax } : {}) };
  const [total, rows] = await Promise.all([
    prisma.order.count({ where }),
    prisma.order.findMany({ where, orderBy: [{ [f.sortBy]: f.sortDir }, { id: "asc" }], skip: (f.page - 1) * f.pageSize, take: f.pageSize }),
  ]);
  return { total, page: f.page, pageSize: f.pageSize, totalPages: Math.max(1, Math.ceil(total / f.pageSize)),
    items: rows.map((o) => ({ ...o, amount: o.amount.toString(), orderDate: o.orderDate.toISOString(), createdAt: o.createdAt.toISOString() })) };
}
