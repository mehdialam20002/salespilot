"use client";
import Link from "next/link"; import { useRouter } from "next/navigation"; import { useState } from "react";
import { useForm } from "react-hook-form"; import { BarChart3 } from "lucide-react";
import { gql } from "@/lib/client"; import { Button, Card, Input } from "@/components/ui/primitives";
type Form = { email: string; password: string };
export default function LoginPage() {
  const router = useRouter(); const [error, setError] = useState("");
  const { register, handleSubmit, formState: { isSubmitting } } = useForm<Form>({ defaultValues: { email: "admin@salespilot.dev", password: "" } });
  const onSubmit = async (v: Form) => { setError("");
    try { await gql(`mutation($email:String!,$password:String!){ login(email:$email,password:$password){ id } }`, v); router.replace("/dashboard"); }
    catch (e) { setError((e as Error).message); } };
  return <div className="flex min-h-screen items-center justify-center p-4"><Card className="w-full max-w-sm">
    <div className="mb-6 flex items-center gap-2 text-xl font-bold"><BarChart3 className="text-primary"/> SalesPilot</div>
    <h1 className="mb-1 text-lg font-semibold">Sign in</h1><p className="mb-5 text-sm text-muted-foreground">Demo accounts are listed in the README.</p>
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-3">
      <Input type="email" placeholder="Email" {...register("email", { required: true })} />
      <Input type="password" placeholder="Password" {...register("password", { required: true })} />
      {error && <p className="text-sm text-red-600">{error}</p>}
      <Button className="w-full" disabled={isSubmitting}>{isSubmitting ? "Signing in…" : "Sign in"}</Button>
    </form>
    <p className="mt-4 text-sm text-muted-foreground">No account? <Link className="text-primary" href="/register">Register</Link></p>
  </Card></div>;
}
