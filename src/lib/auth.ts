import bcrypt from "bcryptjs";
import { createHash, randomBytes } from "crypto";
import { prisma } from "./db";
import { AppError, forbidden, unauthenticated } from "./errors";
import type { Role, User } from "@prisma/client";

export const SESSION_COOKIE = "salespilot_session";
const SESSION_DAYS = 7;
const hashToken = (t: string) => createHash("sha256").update(t).digest("hex");

export async function hashPassword(pw: string) { return bcrypt.hash(pw, 12); }
export async function verifyPassword(pw: string, hash: string) { return bcrypt.compare(pw, hash); }

export async function createSession(userId: string): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  await prisma.session.create({ data: { tokenHash: hashToken(token), userId, expiresAt: new Date(Date.now() + SESSION_DAYS * 864e5) } });
  return token;
}
export async function destroySession(token: string | null) {
  if (token) await prisma.session.deleteMany({ where: { tokenHash: hashToken(token) } });
}
export function sessionCookieHeader(token: string) {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_DAYS * 86400}${secure}`;
}
export function clearCookieHeader() { return `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`; }
export function tokenFromCookieHeader(header: string | null): string | null {
  if (!header) return null;
  for (const part of header.split(";")) { const [k, ...v] = part.trim().split("="); if (k === SESSION_COOKIE) return v.join("="); }
  return null;
}
export async function userFromToken(token: string | null): Promise<User | null> {
  if (!token) return null;
  const session = await prisma.session.findUnique({ where: { tokenHash: hashToken(token) }, include: { user: true } });
  if (!session || session.expiresAt < new Date()) return null;
  return session.user;
}
/** Server-side authorization gate used by every resolver/endpoint. */
export function requireUser(user: User | null): User {
  if (!user) throw unauthenticated();
  if (!user.isActive) throw new AppError("ACCOUNT_DEACTIVATED", "This account has been deactivated.");
  return user;
}
export function requireRole(user: User | null, roles: Role[]): User {
  const u = requireUser(user);
  if (!roles.includes(u.role)) throw forbidden();
  return u;
}
export function publicUser(u: User) {
  return { id: u.id, name: u.name, email: u.email, role: u.role, isActive: u.isActive, createdAt: u.createdAt.toISOString() };
}

// Simple in-memory rate limiter for auth endpoints (per instance; documented limitation).
const attempts = new Map<string, { count: number; resetAt: number }>();
export function rateLimit(key: string, limit = 20, windowMs = 15 * 60_000) {
  const now = Date.now(); const cur = attempts.get(key);
  if (!cur || cur.resetAt < now) { attempts.set(key, { count: 1, resetAt: now + windowMs }); return; }
  if (++cur.count > limit) throw new AppError("RATE_LIMITED", "Too many attempts. Please try again later.");
}
