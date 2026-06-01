import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Search, FileText, TrendingUp, TrendingDown, Wallet } from "lucide-react";

export const Route = createFileRoute("/_app/statements")({
  component: Statements,
  head: () => ({ meta: [{ title: "كشف الحساب — عيادة د/ ابتسام قرني" }] }),
});

function Statements() {
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"all" | "owing" | "paid">("all");

  const { data: rows = [], isLoading } = useQuery({
    queryKey: ["statements"],
    queryFn: async () => {
      const { data: patients } = await supabase.from("patients").select("id, name, phone");
      const { data: invoices } = await supabase.from("invoices").select("patient_id, total, paid");
      const map = new Map<string, { total: number; paid: number; count: number }>();
      (invoices ?? []).forEach((i: any) => {
        const cur = map.get(i.patient_id) ?? { total: 0, paid: 0, count: 0 };
        cur.total += Number(i.total);
        cur.paid += Number(i.paid);
        cur.count += 1;
        map.set(i.patient_id, cur);
      });
      return (patients ?? []).map((p: any) => {
        const m = map.get(p.id) ?? { total: 0, paid: 0, count: 0 };
        return { ...p, total: m.total, paid: m.paid, remaining: m.total - m.paid, count: m.count };
      });
    },
  });

  const { data: totals } = useQuery({
    queryKey: ["statements-totals"],
    queryFn: async () => {
      const { data: inv } = await supabase.from("invoices").select("total, paid");
      const { data: exp } = await supabase.from("expenses").select("amount");
      const totalRevenue = (inv ?? []).reduce((s, i: any) => s + Number(i.paid), 0);
      const totalDue = (inv ?? []).reduce((s, i: any) => s + (Number(i.total) - Number(i.paid)), 0);
      const totalExpenses = (exp ?? []).reduce((s, e: any) => s + Number(e.amount), 0);
      return { totalRevenue, totalDue, totalExpenses, net: totalRevenue - totalExpenses };
    },
  });

  const filtered = rows.filter((r: any) => {
    const matchSearch = !search || (r.name + (r.phone ?? "")).toLowerCase().includes(search.toLowerCase());
    const matchFilter = filter === "all" ? true : filter === "owing" ? r.remaining > 0 : r.remaining === 0 && r.count > 0;
    return matchSearch && matchFilter;
  }).sort((a: any, b: any) => b.remaining - a.remaining);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl md:text-3xl font-bold">كشف الحساب</h1>
        <p className="text-muted-foreground text-sm mt-1">ملخص مالي شامل لكل المرضى</p>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Card><CardContent className="p-4"><div className="flex items-center gap-3"><div className="h-10 w-10 rounded-lg bg-success/15 text-success flex items-center justify-center"><TrendingUp className="h-5 w-5" /></div><div><div className="text-xs text-muted-foreground">إيرادات محصلة</div><div className="text-lg font-bold">{(totals?.totalRevenue ?? 0).toLocaleString("ar-EG")}</div></div></div></CardContent></Card>
        <Card><CardContent className="p-4"><div className="flex items-center gap-3"><div className="h-10 w-10 rounded-lg bg-destructive/15 text-destructive flex items-center justify-center"><Wallet className="h-5 w-5" /></div><div><div className="text-xs text-muted-foreground">متبقي على المرضى</div><div className="text-lg font-bold">{(totals?.totalDue ?? 0).toLocaleString("ar-EG")}</div></div></div></CardContent></Card>
        <Card><CardContent className="p-4"><div className="flex items-center gap-3"><div className="h-10 w-10 rounded-lg bg-warning/15 text-warning flex items-center justify-center"><TrendingDown className="h-5 w-5" /></div><div><div className="text-xs text-muted-foreground">إجمالي مصروفات</div><div className="text-lg font-bold">{(totals?.totalExpenses ?? 0).toLocaleString("ar-EG")}</div></div></div></CardContent></Card>
        <Card><CardContent className="p-4"><div className="flex items-center gap-3"><div className="h-10 w-10 rounded-lg bg-primary/15 text-primary flex items-center justify-center"><TrendingUp className="h-5 w-5" /></div><div><div className="text-xs text-muted-foreground">صافي الربح</div><div className={"text-lg font-bold " + ((totals?.net ?? 0) >= 0 ? "text-success" : "text-destructive")}>{(totals?.net ?? 0).toLocaleString("ar-EG")}</div></div></div></CardContent></Card>
      </div>

      <Card>
        <CardContent className="p-4 space-y-3">
          <div className="flex gap-2 flex-wrap">
            <div className="relative flex-1 min-w-48">
              <Search className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input placeholder="بحث بالاسم أو الهاتف..." value={search} onChange={(e) => setSearch(e.target.value)} className="pr-9" />
            </div>
            <div className="flex gap-1">
              <Button size="sm" variant={filter === "all" ? "default" : "outline"} onClick={() => setFilter("all")}>الكل</Button>
              <Button size="sm" variant={filter === "owing" ? "default" : "outline"} onClick={() => setFilter("owing")}>عليه مديونية</Button>
              <Button size="sm" variant={filter === "paid" ? "default" : "outline"} onClick={() => setFilter("paid")}>سداد كامل</Button>
            </div>
          </div>

          {isLoading ? <p className="text-center py-8 text-muted-foreground">جارٍ التحميل...</p> : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-right text-muted-foreground">
                    <th className="py-3 px-2 font-medium">المريض</th>
                    <th className="py-3 px-2 font-medium">عدد الفواتير</th>
                    <th className="py-3 px-2 font-medium">الإجمالي</th>
                    <th className="py-3 px-2 font-medium">المدفوع</th>
                    <th className="py-3 px-2 font-medium">المتبقي</th>
                    <th className="py-3 px-2 font-medium"></th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((r: any) => (
                    <tr key={r.id} className="border-b hover:bg-muted/40">
                      <td className="py-3 px-2">
                        <div className="font-medium">{r.name}</div>
                        {r.phone && <div className="text-xs text-muted-foreground" dir="ltr">{r.phone}</div>}
                      </td>
                      <td className="py-3 px-2">{r.count}</td>
                      <td className="py-3 px-2">{r.total.toLocaleString("ar-EG")}</td>
                      <td className="py-3 px-2 text-success">{r.paid.toLocaleString("ar-EG")}</td>
                      <td className="py-3 px-2">
                        <span className={"font-bold " + (r.remaining > 0 ? "text-destructive" : "text-success")}>
                          {r.remaining.toLocaleString("ar-EG")}
                        </span>
                      </td>
                      <td className="py-3 px-2 text-left">
                        <Button asChild size="sm" variant="outline">
                          <Link to="/patient/$patientId" params={{ patientId: r.id }}>
                            <FileText className="h-4 w-4 ml-1" /> التفاصيل
                          </Link>
                        </Button>
                      </td>
                    </tr>
                  ))}
                  {filtered.length === 0 && (
                    <tr><td colSpan={6} className="text-center py-8 text-muted-foreground">لا توجد نتائج</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
