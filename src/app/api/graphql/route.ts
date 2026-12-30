import { yoga } from "@/lib/graphql";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const handler = (req: Request) => yoga.fetch(req);
export { handler as GET, handler as POST };
