import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "sonner";
import { useAuth } from "@/hooks/use-auth";
import { DoctorAvatar } from "@/components/doctor-brand";

export const Route = createFileRoute("/login")({
  component: LoginPage,
  head: () => ({ meta: [{ title: "تسجيل الدخول — عيادة د/ ابتسام قرني" }] }),
});

function LoginPage() {
  const nav = useNavigate();
  const { session } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (session) nav({ to: "/dashboard" });
  }, [session, nav]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    setLoading(false);
    if (error) {
      toast.error("فشل تسجيل الدخول: " + error.message);
    } else {
      toast.success("مرحبًا بك");
      nav({ to: "/dashboard" });
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-accent/40 via-background to-secondary/40 p-4" dir="rtl">
      <div className="w-full max-w-md">
        <div className="mb-6 flex flex-col items-center text-center">
          <DoctorAvatar size={96} className="mb-3" />
          <h1 className="text-2xl font-bold">عيادة د/ ابتسام قرني</h1>
          <p className="text-sm text-muted-foreground mt-1">نظام إدارة العيادة</p>
        </div>
        <Card className="shadow-xl border-border/60">
          <CardHeader>
            <CardTitle>تسجيل الدخول</CardTitle>
            <CardDescription>أدخل بياناتك للوصول إلى لوحة التحكم</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={onSubmit} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="email">البريد الإلكتروني</Label>
                <Input id="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" dir="ltr" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="password">كلمة المرور</Label>
                <Input id="password" type="password" required value={password} onChange={(e) => setPassword(e.target.value)} dir="ltr" />
              </div>
              <Button type="submit" className="w-full" disabled={loading}>
                {loading ? "جارٍ الدخول..." : "دخول"}
              </Button>
            </form>
            <p className="text-sm text-muted-foreground mt-4 text-center">
              ليس لديك حساب؟{" "}
              <Link to="/signup" className="text-primary font-medium hover:underline">إنشاء حساب</Link>
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
