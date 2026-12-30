import { PrismaClient, Prisma } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import bcrypt from "bcryptjs";
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });
// Development-only demo password, documented in README. Never use in production.
export const DEMO_PASSWORD = "SalesPilot@123";
const PRODUCTS: [string, string, number][] = [
  ["Aurora Laptop 14", "Electronics", 899], ["Pulse Wireless Headphones", "Electronics", 149],
  ["Ergo Office Chair", "Furniture", 329], ["Standing Desk Pro", "Furniture", 549],
  ["Trail Running Shoes", "Fashion", 129], ["Classic Denim Jacket", "Fashion", 89],
  ["Smart Air Fryer", "Home & Kitchen", 119], ["Ceramic Dinner Set", "Home & Kitchen", 79],
  ["Yoga Mat Deluxe", "Sports", 49], ["Adjustable Dumbbell", "Sports", 199],
];
const FIRST = ["Aarav","Priya","Rohan","Sneha","Vikram","Ananya","Kabir","Meera","Arjun","Divya","Rahul","Isha"];
const LAST = ["Sharma","Patel","Khan","Reddy","Iyer","Singh","Nair","Gupta","Mehta","Rao"];
const STATUSES = ["Completed","Completed","Completed","Shipped","Delivered","Pending","Cancelled","Returned"];
let seed = 42; const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };

async function main() {
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 12);
  for (const [name, email, role] of [["Demo Admin","admin@salespilot.dev","ADMIN"],["Demo Member","member@salespilot.dev","MEMBER"],["Demo Viewer","viewer@salespilot.dev","VIEWER"]] as const) {
    await prisma.user.upsert({ where: { email }, update: { role, isActive: true }, create: { name, email, passwordHash, role } });
  }
  if ((await prisma.order.count()) === 0) {
    const rows = Array.from({ length: 2000 }, (_, i) => {
      const [product, category, price] = PRODUCTS[Math.floor(rnd() * PRODUCTS.length)];
      const quantity = 1 + Math.floor(rnd() * 5);
      const date = new Date(Date.now() - Math.floor(rnd() * 365) * 864e5);
      return { orderId: `SEED-${100001 + i}`, customerName: `${FIRST[Math.floor(rnd()*FIRST.length)]} ${LAST[Math.floor(rnd()*LAST.length)]}`,
        product, category, quantity, amount: new Prisma.Decimal((price * quantity * (0.9 + rnd() * 0.2)).toFixed(2)),
        orderDate: date, status: STATUSES[Math.floor(rnd() * STATUSES.length)] };
    });
    await prisma.order.createMany({ data: rows, skipDuplicates: true });
  }
  console.log("Seeded demo users (admin/member/viewer@salespilot.dev) and sample orders.");
}
main().finally(() => prisma.$disconnect());
