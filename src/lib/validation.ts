import { z } from "zod";
export const registerSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(8).max(128),
});
export const loginSchema = z.object({ email: z.string().trim().toLowerCase().email(), password: z.string().min(1).max(128) });
export const roleSchema = z.enum(["ADMIN", "MEMBER", "VIEWER"]);

export const EXPECTED_HEADERS = ["Order ID", "Customer Name", "Product", "Category", "Quantity", "Amount", "Order Date", "Status"] as const;
const STATUSES = ["Completed", "Pending", "Cancelled", "Returned", "Shipped", "Delivered", "Processing", "Refunded"] as const;
export const orderRowSchema = z.object({
  orderId: z.string().trim().min(1, "Order ID is required").max(100),
  customerName: z.string().trim().min(1, "Customer Name is required").max(200),
  product: z.string().trim().min(1, "Product is required").max(200),
  category: z.string().trim().min(1, "Category is required").max(100),
  quantity: z.coerce.number().int("Quantity must be a whole number").positive("Quantity must be greater than 0").max(1_000_000),
  amount: z.coerce.number().nonnegative("Amount cannot be negative").max(999_999_999),
  orderDate: z.string().trim().min(1, "Order Date is required").transform((s, ctx) => {
    const d = new Date(s); if (Number.isNaN(d.getTime())) { ctx.addIssue({ code: z.ZodIssueCode.custom, message: `Invalid Order Date: ${s}` }); return z.NEVER; } return d;
  }),
  status: z.string().trim().min(1, "Status is required").transform((s) => STATUSES.find((x) => x.toLowerCase() === s.toLowerCase()) ?? s)
    .refine((s) => (STATUSES as readonly string[]).includes(s), { message: "Unknown Status value" }),
});
export type OrderRow = z.infer<typeof orderRowSchema>;
export function parseRow(record: Record<string, string>) {
  return orderRowSchema.safeParse({
    orderId: record["Order ID"] ?? "", customerName: record["Customer Name"] ?? "", product: record["Product"] ?? "",
    category: record["Category"] ?? "", quantity: record["Quantity"] ?? "", amount: (record["Amount"] ?? "").replace(/[$,]/g, ""),
    orderDate: record["Order Date"] ?? "", status: record["Status"] ?? "",
  });
}
export const ordersFilterSchema = z.object({
  search: z.string().trim().max(200).optional().nullable(),
  category: z.string().trim().max(100).optional().nullable(),
  status: z.string().trim().max(50).optional().nullable(),
  dateFrom: z.string().optional().nullable(), dateTo: z.string().optional().nullable(),
  amountMin: z.number().nonnegative().optional().nullable(), amountMax: z.number().nonnegative().optional().nullable(),
  page: z.number().int().min(1).default(1), pageSize: z.number().int().min(1).max(100).default(25),
  sortBy: z.enum(["orderDate", "amount", "quantity", "customerName", "orderId"]).default("orderDate"),
  sortDir: z.enum(["asc", "desc"]).default("desc"),
});
