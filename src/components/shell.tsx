"use client";
import Link from "next/link"; import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { BarChart3, LayoutDashboard, LogOut, Moon, ShoppingCart, Sparkles, Sun, Upload, Users } from "lucide-react";
import { gql, ME_QUERY, type Me } from "@/lib/client";
import { Button, Skeleton } from "@/components/ui/primitives";

const NAV = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/orders", label: "Orders", icon: ShoppingCart },
  { href: "/import", label: "Import CSV", icon: Upload },
  { href: "/ai", label: "AI Insights", icon: Sparkles },
  { href: "/users", label: "Users", icon: Users, adminOnly: true },
];
export function Shell({ children }: { children: ReactNode }) {
  const router = useRouter(); const pathname = usePathname();
  const [me, setMe] = useState<Me | null>(null); const [dark, setDark] = useState(false);
  useEffect(() => { gql<{ me: Me | null }>(ME_QUERY).then((d) => { if (!d.me) router.replace("/login"); else setMe(d.me); }).catch(() => router.replace("/login")); }, [router]);
  useEffect(() => { document.documentElement.classList.toggle("dark", dark); }, [dark]);
  if (!me) return <div className="mx-auto max-w-6xl space-y-4 p-8"><Skeleton className="h-10 w-56" /><Skeleton className="h-64 w-full" /></div>;
  return (
    <div className="flex min-h-screen">
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col border-r border-border p-4 md:flex">
        <div className="mb-8 flex items-center gap-2 px-2 text-lg font-bold"><BarChart3 className="text-primary" /> SalesPilot</div>
        <nav className="flex-1 space-y-1">
          {NAV.filter((n) => !n.adminOnly || me.role === "ADMIN").map((n) => (
            <Link key={n.href} href={n.href} className={`flex items-center gap-3 rounded-md px-3 py-2 text-sm ${pathname === n.href ? "bg-muted font-semibold" : "text-muted-foreground hover:bg-muted"}`}>
              <n.icon size={17} /> {n.label}</Link>))}
        </nav>
        <div className="space-y-2 border-t border-border pt-4 text-sm">
          <div className="px-2"><div className="font-medium">{me.name}</div><div className="text-xs text-muted-foreground">{me.email} · {me.role}</div></div>
          <Button variant="ghost" className="w-full justify-start" onClick={() => setDark(!dark)}>{dark ? <Sun size={16}/> : <Moon size={16}/>} {dark ? "Light mode" : "Dark mode"}</Button>
          <Button variant="ghost" className="w-full justify-start" onClick={async () => { await gql(`mutation { logout }`); router.replace("/login"); }}><LogOut size={16}/> Sign out</Button>
        </div>
      </aside>
      <main className="min-w-0 flex-1 p-4 sm:p-8">{children}</main>
    </div>);
}
export function Toast({ message }: { message: string | null }) {
  if (!message) return null;
  return <div className="fixed bottom-5 right-5 z-50 rounded-lg bg-foreground px-4 py-3 text-sm text-background shadow-lg">{message}</div>;
}
