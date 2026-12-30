import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { env } from "./env";
const g = globalThis as unknown as { prisma?: PrismaClient };
// Driver adapter (node-postgres) - no native query-engine binary needed, works well on serverless too.
export const prisma = g.prisma ?? new PrismaClient({ adapter: new PrismaPg({ connectionString: env.DATABASE_URL }) });
if (process.env.NODE_ENV !== "production") g.prisma = prisma;
