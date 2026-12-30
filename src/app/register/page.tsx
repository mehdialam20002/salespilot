"use client";
import Link from "next/link"; import { useRouter } from "next/navigation"; import { useState } from "react";
import { useForm } from "react-hook-form"; import { BarChart3 } from "lucide-react";
import { gql } from "@/lib/client"; import { Button, Card, Input } from "@/components/ui/primitives";
type Form = { name: string; email: string; password: string };
export default function RegisterPage() {
  const router = useRouter(); const [error, setError] = useState("");
  const { register, handleSubmit, formState: { isSubmitting } } = useForm<Form>();
  const onSubmit = async (v: Form) => { setError("");
    try { await gql(`mutation($name:String!,$email:String!,$password:String!){ register(name:$name,email:$email,password:$password){ id } }`, v); router.replace("/dashboard"); }
    catch (e) { setError((e as Error).message); } };
  return <div className="flex min-h-screen items-center justify-center p-4"><Card className="w-full max-w-sm">
    <div className="mb-6 flex items-center gap-2 text-xl font-bold"><BarChart3 className="text-primary"/> SalesPilot</div>
    <h1 className="mb-1 text-lg font-semibold">Create account</h1><p className="mb-5 text-sm text-muted-foreground">New accounts start as Viewer. An admin can change your role.</p>
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-3">
      <Input placeholder="Full name" {...register("name", { required: true, minLength: 2 })} />
      <Input type="email" placeholder="Email" {...register("email", { required: true })} />
      <Input type="password" placeholder="Password (min 8 characters)" {...register("password", { required: true, minLength: 8 })} />
      {error && <p className="text-sm text-red-600">{error}</p>}
      <Button className="w-full" disabled={isSubmitting}>{isSubmitting ? "Creating…" : "Register"}</Button>
    </form>
    <p className="mt-4 text-sm text-muted-foreground">Already have an account? <Link className="text-primary" href="/login">Sign in</Link></p>
  </Card></div>;
}
