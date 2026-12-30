import { prisma } from "@/lib/db";
import { yoga } from "@/lib/graphql";
export async function resetDb() {
  await prisma.importError.deleteMany(); await prisma.order.deleteMany(); await prisma.import.deleteMany();
  await prisma.session.deleteMany(); await prisma.user.deleteMany();
}
export async function gqlReq(query: string, variables: Record<string, unknown> = {}, cookie?: string) {
  const res = await yoga.fetch(new Request("http://localhost/api/graphql", {
    method: "POST", headers: { "Content-Type": "application/json", ...(cookie ? { cookie } : {}) },
    body: JSON.stringify({ query, variables }),
  }));
  const setCookie = res.headers.get("set-cookie");
  const json = await res.json();
  return { json, cookie: setCookie ? setCookie.split(";")[0] : cookie, status: res.status };
}
export async function makeUser(email: string, role: "ADMIN"|"MEMBER"|"VIEWER", password = "Password@123") {
  const reg = await gqlReq(`mutation($n:String!,$e:String!,$p:String!){ register(name:$n,email:$e,password:$p){ id email role } }`, { n: email.split("@")[0], e: email, p: password });
  if (role !== "VIEWER") await prisma.user.update({ where: { email }, data: { role } });
  return { cookie: reg.cookie!, id: reg.json.data.register.id as string, password };
}
export const HEADER = "Order ID,Customer Name,Product,Category,Quantity,Amount,Order Date,Status";
