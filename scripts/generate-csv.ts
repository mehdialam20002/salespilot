import { writeFileSync } from "fs";
// Generates a realistic 50,000-row sales CSV (with ~1% intentionally invalid rows) for import testing.
const rows = Number(process.argv[2] ?? 50000); const out = process.argv[3] ?? "sales_orders_50k.csv";
const cats: [string, string][] = [["Aurora Laptop 14","Electronics"],["Ergo Office Chair","Furniture"],["Trail Running Shoes","Fashion"],["Smart Air Fryer","Home & Kitchen"],["Yoga Mat Deluxe","Sports"]];
const lines = ["Order ID,Customer Name,Product,Category,Quantity,Amount,Order Date,Status"];
for (let i = 1; i <= rows; i++) {
  const [p, c] = cats[i % cats.length]; const qty = (i % 5) + 1;
  const date = new Date(Date.now() - (i % 365) * 864e5).toISOString().slice(0, 10);
  if (i % 100 === 0) lines.push(`ORD-${100000 + i},Bad Row ${i},${p},${c},-2,-50,not-a-date,Completed`); // invalid on purpose
  else lines.push(`ORD-${100000 + i},Customer ${i % 5000},${p},${c},${qty},${(qty * 99.99).toFixed(2)},${date},Completed`);
}
writeFileSync(out, lines.join("\n")); console.log(`Wrote ${rows} rows to ${out}`);
