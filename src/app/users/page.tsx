"use client";
import { useCallback, useEffect, useState } from "react";
import { gql, type Me } from "@/lib/client"; import { Badge, Button, Card } from "@/components/ui/primitives"; import { Shell, Toast } from "@/components/shell";
export default function UsersPage() {
  const [users, setUsers] = useState<Me[]>([]); const [error, setError] = useState(""); const [toast, setToast] = useState<string | null>(null);
  const load = useCallback(() => gql<{ users: Me[] }>(`query{ users{ id name email role isActive } }`).then((d) => setUsers(d.users)).catch((e) => setError((e as Error).message)), []);
  useEffect(() => { load(); }, [load]);
  const act = async (fn: () => Promise<unknown>, msg: string) => { try { await fn(); setToast(msg); load(); } catch (e) { setToast((e as Error).message); } setTimeout(() => setToast(null), 4000); };
  return <Shell>
    <h1 className="mb-5 text-2xl font-bold">User Management</h1>
    {error && <Card className="text-muted-foreground">{error} Only admins can manage users.</Card>}
    <div className="space-y-3">{users.map((u) => <Card key={u.id} className="flex flex-wrap items-center justify-between gap-3">
      <div><div className="font-medium">{u.name} <Badge>{u.role}</Badge> {!u.isActive && <Badge>deactivated</Badge>}</div>
      <div className="text-sm text-muted-foreground">{u.email}</div></div>
      <div className="flex items-center gap-2">
        <select className="rounded-md border border-border bg-card px-2 py-2 text-sm" value={u.role}
          onChange={(e) => act(() => gql(`mutation($id:ID!,$role:Role!){ updateUserRole(userId:$id,role:$role){ id } }`, { id: u.id, role: e.target.value }), "Role updated")}>
          <option>ADMIN</option><option>MEMBER</option><option>VIEWER</option></select>
        <Button variant={u.isActive ? "destructive" : "outline"}
          onClick={() => { if (confirm(u.isActive ? `Deactivate ${u.email}?` : `Activate ${u.email}?`))
            act(() => gql(`mutation($id:ID!,$a:Boolean!){ setUserActive(userId:$id,isActive:$a){ id } }`, { id: u.id, a: !u.isActive }), u.isActive ? "User deactivated" : "User activated"); }}>
          {u.isActive ? "Deactivate" : "Activate"}</Button>
      </div></Card>)}
    </div><Toast message={toast} />
  </Shell>;
}
