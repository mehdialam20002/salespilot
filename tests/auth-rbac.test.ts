import { beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { gqlReq, makeUser, resetDb } from "./helpers";

describe("authentication & RBAC (direct GraphQL calls)", () => {
  let admin: Awaited<ReturnType<typeof makeUser>>, member: typeof admin, viewer: typeof admin;
  beforeAll(async () => { await resetDb();
    admin = await makeUser("admin@test.dev", "ADMIN");
    member = await makeUser("member@test.dev", "MEMBER");
    viewer = await makeUser("viewer@test.dev", "VIEWER"); });

  it("registers, logs in, and never returns password data", async () => {
    const login = await gqlReq(`mutation{ login(email:"member@test.dev",password:"Password@123"){ id email role } }`);
    expect(login.json.data.login.email).toBe("member@test.dev");
    expect(JSON.stringify(login.json)).not.toMatch(/password/i);
    const me = await gqlReq(`query{ me{ email role } }`, {}, login.cookie);
    expect(me.json.data.me.role).toBe("MEMBER");
  });
  it("rejects duplicate email and wrong password", async () => {
    const dup = await gqlReq(`mutation{ register(name:"X Y",email:"member@test.dev",password:"Password@123"){ id } }`);
    expect(dup.json.errors[0].message).toMatch(/already exists/);
    const bad = await gqlReq(`mutation{ login(email:"member@test.dev",password:"wrong-password"){ id } }`);
    expect(bad.json.errors[0].message).toMatch(/Invalid email or password/);
  });
  it("logout destroys the session", async () => {
    const login = await gqlReq(`mutation{ login(email:"viewer@test.dev",password:"Password@123"){ id } }`);
    await gqlReq(`mutation{ logout }`, {}, login.cookie);
    const me = await gqlReq(`query{ me{ id } }`, {}, login.cookie);
    expect(me.json.data.me).toBeNull();
  });
  it("only admin can list/manage users; member and viewer cannot bypass via GraphQL", async () => {
    expect((await gqlReq(`query{ users{ id } }`, {}, admin.cookie)).json.data.users).toHaveLength(3);
    for (const u of [member, viewer]) {
      const res = await gqlReq(`query{ users{ id } }`, {}, u.cookie);
      expect(res.json.errors[0].message).toMatch(/permission/);
      const mut = await gqlReq(`mutation{ updateUserRole(userId:"${viewer.id}",role:ADMIN){ id } }`, {}, u.cookie);
      expect(mut.json.errors).toBeTruthy();
    }
    const anon = await gqlReq(`query{ orders{ total } }`);
    expect(anon.json.errors[0].message).toMatch(/signed in/);
  });
  it("viewer can view orders/analytics but cannot cancel imports (upload gate is role-checked in endpoint)", async () => {
    expect((await gqlReq(`query{ orders{ total } }`, {}, viewer.cookie)).json.data.orders.total).toBe(0);
    expect((await gqlReq(`query{ salesAnalytics{ totalOrders } }`, {}, viewer.cookie)).json.data.salesAnalytics.totalOrders).toBe(0);
    const cancel = await gqlReq(`mutation{ cancelImport(id:"nope"){ id } }`, {}, viewer.cookie);
    expect(cancel.json.errors[0].message).toMatch(/permission/);
  });
  it("admin cannot deactivate or demote themselves", async () => {
    const a = await gqlReq(`mutation{ setUserActive(userId:"${admin.id}",isActive:false){ id } }`, {}, admin.cookie);
    expect(a.json.errors[0].message).toMatch(/own account/);
    const b = await gqlReq(`mutation{ updateUserRole(userId:"${admin.id}",role:VIEWER){ id } }`, {}, admin.cookie);
    expect(b.json.errors[0].message).toMatch(/own admin/);
  });
  it("deactivated user cannot log in or use an existing session", async () => {
    await gqlReq(`mutation{ setUserActive(userId:"${member.id}",isActive:false){ id } }`, {}, admin.cookie);
    const login = await gqlReq(`mutation{ login(email:"member@test.dev",password:"Password@123"){ id } }`);
    expect(login.json.errors[0].message).toMatch(/deactivated/);
    const orders = await gqlReq(`query{ orders{ total } }`, {}, member.cookie);
    expect(orders.json.errors).toBeTruthy();
    await prisma.user.update({ where: { id: member.id }, data: { isActive: true } });
  });
});
