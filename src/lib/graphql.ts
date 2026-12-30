import { createSchema, createYoga, type Plugin } from "graphql-yoga";
import { GraphQLError } from "graphql";
import type { User } from "@prisma/client";
import { prisma } from "./db";
import { AppError } from "./errors";
import { clearCookieHeader, createSession, destroySession, hashPassword, publicUser, rateLimit, requireRole, requireUser, sessionCookieHeader, tokenFromCookieHeader, userFromToken, verifyPassword } from "./auth";
import { loginSchema, registerSchema, roleSchema } from "./validation";
import { listOrders } from "./orders";
import { salesAnalytics } from "./analytics";
import { generateAiInsights } from "./ai";

export type Context = { user: User | null; token: string | null; responseHeaders: Headers; ip: string };

const typeDefs = /* GraphQL */ `
  enum Role { ADMIN MEMBER VIEWER }
  type User { id: ID!, name: String!, email: String!, role: Role!, isActive: Boolean!, createdAt: String! }
  type Order { id: ID!, orderId: String!, customerName: String!, product: String!, category: String!, quantity: Int!, amount: String!, orderDate: String!, status: String!, importId: ID }
  type OrdersPage { items: [Order!]!, total: Int!, page: Int!, pageSize: Int!, totalPages: Int! }
  type ImportError { id: ID!, rowNumber: Int!, rawRow: String!, errorMessage: String! }
  type Import { id: ID!, fileName: String!, totalRows: Int!, processedRows: Int!, successfulRows: Int!, failedRows: Int!, status: String!, errorSummary: String, createdAt: String!, completedAt: String, uploadedBy: User, errors: [ImportError!]! }
  type CategoryStat { category: String!, revenue: Float!, orders: Int! }
  type StatusStat { status: String!, orders: Int! }
  type ProductStat { product: String!, revenue: Float!, orders: Int! }
  type MonthStat { month: String!, revenue: Float!, orders: Int! }
  type Analytics { totalRevenue: Float!, totalOrders: Int!, averageOrderValue: Float!, totalCustomers: Int!, totalUnitsSold: Int!, revenueByCategory: [CategoryStat!]!, ordersByStatus: [StatusStat!]!, topProducts: [ProductStat!]!, revenueOverTime: [MonthStat!]!, categories: [String!]! }
  type AiReport { executiveSummary: String!, keyFindings: [String!]!, recommendations: [String!]!, observations: [String!]! }
  input OrdersInput { search: String, category: String, status: String, dateFrom: String, dateTo: String, amountMin: Float, amountMax: Float, page: Int, pageSize: Int, sortBy: String, sortDir: String }
  input AnalyticsInput { dateFrom: String, dateTo: String, category: String }
  type Query {
    me: User
    users: [User!]!
    orders(input: OrdersInput): OrdersPage!
    order(orderId: String!): Order
    imports: [Import!]!
    importDetails(id: ID!): Import
    salesAnalytics(input: AnalyticsInput): Analytics!
  }
  type Mutation {
    register(name: String!, email: String!, password: String!): User!
    login(email: String!, password: String!): User!
    logout: Boolean!
    updateUserRole(userId: ID!, role: Role!): User!
    setUserActive(userId: ID!, isActive: Boolean!): User!
    cancelImport(id: ID!): Import!
    generateAIInsights(input: AnalyticsInput): AiReport!
  }
`;

function importView(i: { id: string; fileName: string; totalRows: number; processedRows: number; successfulRows: number; failedRows: number; status: string; errorSummary: string | null; createdAt: Date; completedAt: Date | null; uploadedBy?: User; errors?: { id: string; rowNumber: number; rawRow: string; errorMessage: string }[] }) {
  return { ...i, createdAt: i.createdAt.toISOString(), completedAt: i.completedAt?.toISOString() ?? null,
    uploadedBy: i.uploadedBy ? publicUser(i.uploadedBy) : null, errors: i.errors ?? [] };
}

const resolvers = {
  Query: {
    me: (_: unknown, __: unknown, ctx: Context) => (ctx.user && ctx.user.isActive ? publicUser(ctx.user) : null),
    users: async (_: unknown, __: unknown, ctx: Context) => {
      requireRole(ctx.user, ["ADMIN"]);
      return (await prisma.user.findMany({ orderBy: { createdAt: "asc" } })).map(publicUser);
    },
    orders: (_: unknown, args: { input?: unknown }, ctx: Context) => { requireUser(ctx.user); return listOrders(args.input ?? {}); },
    order: async (_: unknown, args: { orderId: string }, ctx: Context) => {
      requireUser(ctx.user);
      const o = await prisma.order.findUnique({ where: { orderId: args.orderId } });
      return o ? { ...o, amount: o.amount.toString(), orderDate: o.orderDate.toISOString() } : null;
    },
    imports: async (_: unknown, __: unknown, ctx: Context) => {
      requireUser(ctx.user);
      const rows = await prisma.import.findMany({ orderBy: { createdAt: "desc" }, take: 50, include: { uploadedBy: true } });
      return rows.map(importView);
    },
    importDetails: async (_: unknown, args: { id: string }, ctx: Context) => {
      requireUser(ctx.user);
      const row = await prisma.import.findUnique({ where: { id: args.id }, include: { uploadedBy: true, errors: { orderBy: { rowNumber: "asc" }, take: 200 } } });
      return row ? importView(row) : null;
    },
    salesAnalytics: (_: unknown, args: { input?: { dateFrom?: string; dateTo?: string; category?: string } }, ctx: Context) => {
      requireUser(ctx.user); return salesAnalytics(args.input ?? {});
    },
  },
  Mutation: {
    register: async (_: unknown, args: unknown, ctx: Context) => {
      rateLimit(`register:${ctx.ip}`);
      const input = registerSchema.parse(args);
      if (await prisma.user.findUnique({ where: { email: input.email } })) throw new AppError("EMAIL_TAKEN", "An account with this email already exists.");
      const user = await prisma.user.create({ data: { name: input.name, email: input.email, passwordHash: await hashPassword(input.password), role: "VIEWER" } });
      ctx.responseHeaders.append("set-cookie", sessionCookieHeader(await createSession(user.id)));
      return publicUser(user);
    },
    login: async (_: unknown, args: unknown, ctx: Context) => {
      rateLimit(`login:${ctx.ip}`);
      const input = loginSchema.parse(args);
      const user = await prisma.user.findUnique({ where: { email: input.email } });
      if (!user || !(await verifyPassword(input.password, user.passwordHash))) throw new AppError("INVALID_CREDENTIALS", "Invalid email or password.");
      if (!user.isActive) throw new AppError("ACCOUNT_DEACTIVATED", "This account has been deactivated. Contact an admin.");
      ctx.responseHeaders.append("set-cookie", sessionCookieHeader(await createSession(user.id)));
      return publicUser(user);
    },
    logout: async (_: unknown, __: unknown, ctx: Context) => {
      await destroySession(ctx.token);
      ctx.responseHeaders.append("set-cookie", clearCookieHeader());
      return true;
    },
    updateUserRole: async (_: unknown, args: { userId: string; role: string }, ctx: Context) => {
      const admin = requireRole(ctx.user, ["ADMIN"]);
      const role = roleSchema.parse(args.role);
      if (args.userId === admin.id && role !== "ADMIN") throw new AppError("SELF_LOCKOUT", "You cannot remove your own admin role.");
      return publicUser(await prisma.user.update({ where: { id: args.userId }, data: { role } }));
    },
    setUserActive: async (_: unknown, args: { userId: string; isActive: boolean }, ctx: Context) => {
      const admin = requireRole(ctx.user, ["ADMIN"]);
      if (args.userId === admin.id && !args.isActive) throw new AppError("SELF_LOCKOUT", "You cannot deactivate your own account.");
      const updated = await prisma.user.update({ where: { id: args.userId }, data: { isActive: args.isActive } });
      if (!args.isActive) await prisma.session.deleteMany({ where: { userId: args.userId } });
      return publicUser(updated);
    },
    cancelImport: async (_: unknown, args: { id: string }, ctx: Context) => {
      const user = requireRole(ctx.user, ["ADMIN", "MEMBER"]);
      const row = await prisma.import.findUnique({ where: { id: args.id } });
      if (!row) throw new AppError("NOT_FOUND", "Import not found.");
      if (user.role !== "ADMIN" && row.uploadedById !== user.id) throw new AppError("FORBIDDEN", "You can only cancel your own imports.");
      if (!["PENDING", "PROCESSING"].includes(row.status)) throw new AppError("NOT_CANCELLABLE", "This import has already finished.");
      return importView(await prisma.import.update({ where: { id: args.id }, data: { status: "CANCELLED" } }));
    },
    generateAIInsights: async (_: unknown, args: { input?: { dateFrom?: string; dateTo?: string; category?: string } }, ctx: Context) => {
      requireUser(ctx.user);
      const report = await generateAiInsights(args.input ?? {});
      return report;
    },
  },
};

const cookiePlugin: Plugin<Context> = {
  onResponse({ response, serverContext }) {
    const ctx = serverContext as unknown as Context | undefined;
    ctx?.responseHeaders.forEach((value, key) => response.headers.append(key, value));
  },
};

export const yoga = createYoga<Context>({
  schema: createSchema({ typeDefs, resolvers }),
  graphqlEndpoint: "/api/graphql",
  maskedErrors: { maskError: (error) => {
    const e = error as { originalError?: unknown; message: string };
    if (e.originalError instanceof AppError) return new GraphQLError(e.originalError.message, { extensions: { code: e.originalError.code } });
    if (e.originalError && (e.originalError as { name?: string }).name === "ZodError") return new GraphQLError("Please check the values you entered.", { extensions: { code: "VALIDATION" } });
    return error as Error;
  } },
  plugins: [cookiePlugin],
  context: async ({ request }) => {
    const token = tokenFromCookieHeader(request.headers.get("cookie"));
    return { user: await userFromToken(token), token, responseHeaders: new Headers(),
      ip: request.headers.get("x-forwarded-for")?.split(",")[0] ?? "local" };
  },
});
