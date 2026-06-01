import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Users, CalendarDays, Wallet, Activity } from "lucide-react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
} from "recharts";

export const Route = createFileRoute("/_app/dashboard")({
  component: Dashboard,
  head: () => ({ meta: [{ title: "لوحة التحكم — عيادة د/ ابتسام قرني" }] }),
});

function Dashboard() {
  const { data: stats } = useQuery({
    queryKey: ["dashboard-stats"],
    queryFn: async () => {
      const today = new Date().toISOString().slice(0, 10);
      const [
        { count: patientsCount },
        { count: todayAppts },
        { data: invoices },
        { data: upcoming },
        { data: latestPatients },
      ] = await Promise.all([
        supabase.from("patients").select("id", { count: "exact", head: true }),
        supabase
          .from("appointments")
          .select("id", { count: "exact", head: true })
          .eq("appointment_date", today),
        supabase.from("invoices").select("paid, total, created_at"),
        supabase
          .from("appointments")
          .select("id, appointment_date, appointment_time, type, patients(name)")
          .gte("appointment_date", today)
          .order("appointment_date", { ascending: true })
          .order("appointment_time", { ascending: true })
          .limit(5),
        supabase
          .from("patients")
          .select("id, name, phone, created_at")
          .order("created_at", { ascending: false })
          .limit(5),
      ]);

      const totalRevenue = (invoices ?? []).reduce((s, i) => s + Number(i.paid ?? 0), 0);

      // monthly buckets (last 6 months)
      const months: { key: string; label: string; revenue: number; count: number }[] = [];
      const now = new Date();
      for (let i = 5; i >= 0; i--) {
        const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
        months.push({
          key: `${d.getFullYear()}-${d.getMonth()}`,
          label: d.toLocaleDateString("ar-EG", { month: "short" }),
          revenue: 0,
          count: 0,
        });
      }
      (invoices ?? []).forEach((inv) => {
        const d = new Date(inv.created_at);
        const k = `${d.getFullYear()}-${d.getMonth()}`;
        const b = months.find((m) => m.key === k);
        if (b) {
          b.revenue += Number(inv.paid ?? 0);
          b.count += 1;
        }
      });

      return {
        patientsCount: patientsCount ?? 0,
        todayAppts: todayAppts ?? 0,
        totalRevenue,
        invoicesCount: invoices?.length ?? 0,
        upcoming: upcoming ?? [],
        latestPatients: latestPatients ?? [],
        months,
      };
    },
  });

  const cards = [
    { label: "إجمالي المرضى", value: stats?.patientsCount ?? 0, icon: Users, color: "bg-primary/10 text-primary" },
    { label: "حجوزات اليوم", value: stats?.todayAppts ?? 0, icon: CalendarDays, color: "bg-success/10 text-success" },
    { label: "إجمالي الإيرادات", value: `${(stats?.totalRevenue ?? 0).toLocaleString("ar-EG")} ج.م`, icon: Wallet, color: "bg-warning/10 text-warning" },
    { label: "عدد الفواتير", value: stats?.invoicesCount ?? 0, icon: Activity, color: "bg-chart-3/10 text-chart-3" },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl md:text-3xl font-bold">لوحة التحكم</h1>
        <p className="text-muted-foreground text-sm mt-1">نظرة عامة على نشاط العيادة</p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {cards.map((c) => (
          <Card key={c.label} className="hover:shadow-md transition-shadow">
            <CardContent className="p-5">
              <div className="flex items-start justify-between">
                <div>
                  <div className="text-sm text-muted-foreground">{c.label}</div>
                  <div className="text-2xl font-bold mt-2">{c.value}</div>
                </div>
                <div className={`h-10 w-10 rounded-lg flex items-center justify-center ${c.color}`}>
                  <c.icon className="h-5 w-5" />
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>الإيرادات الشهرية</CardTitle>
          </CardHeader>
          <CardContent className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={stats?.months ?? []}>
                <defs>
                  <linearGradient id="rev" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="oklch(0.58 0.12 195)" stopOpacity={0.4} />
                    <stop offset="100%" stopColor="oklch(0.58 0.12 195)" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
                <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} />
                <Tooltip />
                <Area type="monotone" dataKey="revenue" stroke="oklch(0.58 0.12 195)" fill="url(#rev)" strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>الحجوزات القادمة</CardTitle>
          </CardHeader>
          <CardContent>
            {stats?.upcoming.length ? (
              <ul className="space-y-3">
                {stats.upcoming.map((a: any) => (
                  <li key={a.id} className="flex items-start gap-3 border-b last:border-0 pb-3 last:pb-0">
                    <div className="h-10 w-10 rounded-lg bg-accent flex items-center justify-center text-accent-foreground shrink-0">
                      <CalendarDays className="h-5 w-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="font-medium text-sm truncate">{a.patients?.name ?? "—"}</div>
                      <div className="text-xs text-muted-foreground">
                        {a.appointment_date} • {a.appointment_time?.slice(0,5)} • {a.type ?? "كشف"}
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">لا توجد حجوزات قادمة.</p>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>آخر المرضى المضافين</CardTitle>
        </CardHeader>
        <CardContent>
          {stats?.latestPatients.length ? (
            <div className="divide-y">
              {stats.latestPatients.map((p: any) => (
                <div key={p.id} className="py-3 flex items-center justify-between">
                  <div>
                    <div className="font-medium">{p.name}</div>
                    <div className="text-xs text-muted-foreground">{p.phone ?? "—"}</div>
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {new Date(p.created_at).toLocaleDateString("ar-EG")}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">لا يوجد مرضى بعد.</p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
