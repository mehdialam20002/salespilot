import { forwardRef, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from "react";
import { clsx } from "clsx";
// shadcn/ui-style primitives (same API/design tokens as shadcn) kept in-repo.
export const Button = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "default"|"outline"|"ghost"|"destructive" }>(
  ({ className, variant = "default", ...p }, ref) => (
    <button ref={ref} className={clsx("inline-flex items-center justify-center gap-2 rounded-md px-4 py-2 text-sm font-medium transition disabled:opacity-50",
      variant === "default" && "bg-primary text-primary-foreground hover:opacity-90",
      variant === "outline" && "border border-border bg-card hover:bg-muted",
      variant === "ghost" && "hover:bg-muted",
      variant === "destructive" && "bg-red-600 text-white hover:bg-red-700", className)} {...p} />));
Button.displayName = "Button";
export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(({ className, ...p }, ref) => (
  <input ref={ref} className={clsx("w-full rounded-md border border-border bg-card px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-primary/40", className)} {...p} />));
Input.displayName = "Input";
export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={clsx("rounded-xl border border-border bg-card p-5 shadow-sm", className)}>{children}</div>;
}
export function Skeleton({ className }: { className?: string }) { return <div className={clsx("animate-pulse rounded-md bg-muted", className)} />; }
export function Badge({ children }: { children: ReactNode }) {
  return <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium">{children}</span>;
}
