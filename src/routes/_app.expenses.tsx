import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter,
} from "@/components/ui/dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Plus, Pencil, Trash2, Wallet } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/hooks/use-auth";

export const Route = createFileRoute("/_app/expenses")({
  component: Expenses,
  head: () => ({ meta: [{ title: "المصروفات — عيادة د/ ابتسام قرني" }] }),
});

const CATEGORIES = ["إيجار", "رواتب", "خامات", "كهرباء ومياه", "صيانة", "نظافة", "تسويق", "أخرى"];
const METHODS = [
  { v: "cash", l: "كاش" },
  { v: "vodafone_cash", l: "فودافون كاش" },
  { v: "bank_transfer", l: "تحويل بنكي" },
  { v: "instapay", l: "إنستاباي" },
];

const empty = { title: "", category: "أخرى", amount: 0, method: "cash", expense_date: new Date().toISOString().slice(0, 10), notes: "" };

function Expenses() {
  const qc = useQueryClient();
  const { isAdmin } = useAuth();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<any>(null);

  const { data: expenses = [], isLoading } = useQuery({
    queryKey: ["expenses"],
    queryFn: async () => (await supabase.from("expenses").select("*").order("expense_date", { ascending: false })).data ?? [],
  });

  const save = useMutation({
    mutationFn: async (e: any) => {
      if (e.id) {
        const { error } = await supabase.from("expenses").update({
          title: e.title, category: e.category, amount: e.amount, method: e.method, expense_date: e.expense_date, notes: e.notes,
        }).eq("id", e.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("expenses").insert({
          title: e.title, category: e.category, amount: e.amount, method: e.method, expense_date: e.expense_date, notes: e.notes,
        });
        if (error) throw error;
      }
    },
    onSuccess: () => {
      toast.success("تم الحفظ");
      qc.invalidateQueries({ queryKey: ["expenses"] });
      setOpen(false); setEditing(null);
    },
    onError: (e: any) => toast.error(e.message),
  });

  const del = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("expenses").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { toast.success("تم الحذف"); qc.invalidateQueries({ queryKey: ["expenses"] }); },
    onError: (e: any) => toast.error(e.message),
  });

  const total = expenses.reduce((s: number, e: any) => s + Number(e.amount), 0);
  const thisMonth = expenses.filter((e: any) => e.expense_date.startsWith(new Date().toISOString().slice(0, 7))).reduce((s: number, e: any) => s + Number(e.amount), 0);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold">المصروفات</h1>
          <p className="text-muted-foreground text-sm mt-1">تسجيل ومتابعة مصروفات العيادة</p>
        </div>
        <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) setEditing(null); }}>
          <DialogTrigger asChild><Button onClick={() => setEditing(empty)}><Plus className="h-4 w-4 ml-1" /> مصروف جديد</Button></DialogTrigger>
          <DialogContent dir="rtl" className="max-w-lg">
            <DialogHeader><DialogTitle>{editing?.id ? "تعديل مصروف" : "مصروف جديد"}</DialogTitle></DialogHeader>
            {editing && (
              <form onSubmit={(e) => { e.preventDefault(); save.mutate(editing); }} className="space-y-3">
                <div className="space-y-1.5"><Label>الوصف *</Label><Input required value={editing.title} onChange={(e) => setEditing({ ...editing, title: e.target.value })} /></div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label>الفئة</Label>
                    <Select value={editing.category} onValueChange={(v) => setEditing({ ...editing, category: v })}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>{CATEGORIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5"><Label>المبلغ *</Label><Input type="number" required min={0} value={editing.amount} onChange={(e) => setEditing({ ...editing, amount: Number(e.target.value) })} /></div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5"><Label>التاريخ</Label><Input type="date" value={editing.expense_date} onChange={(e) => setEditing({ ...editing, expense_date: e.target.value })} /></div>
                  <div className="space-y-1.5">
                    <Label>طريقة الدفع</Label>
                    <Select value={editing.method} onValueChange={(v) => setEditing({ ...editing, method: v })}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>{METHODS.map((m) => <SelectItem key={m.v} value={m.v}>{m.l}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                </div>
                <div className="space-y-1.5"><Label>ملاحظات</Label><Textarea rows={2} value={editing.notes ?? ""} onChange={(e) => setEditing({ ...editing, notes: e.target.value })} /></div>
                <DialogFooter><Button type="submit" disabled={save.isPending}>حفظ</Button></DialogFooter>
              </form>
            )}
          </DialogContent>
        </Dialog>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <Card><CardContent className="p-4"><div className="flex items-center gap-3"><div className="h-10 w-10 rounded-lg bg-destructive/10 text-destructive flex items-center justify-center"><Wallet className="h-5 w-5" /></div><div><div className="text-xs text-muted-foreground">إجمالي المصروفات</div><div className="text-xl font-bold">{total.toLocaleString("ar-EG")} ج.م</div></div></div></CardContent></Card>
        <Card><CardContent className="p-4"><div className="flex items-center gap-3"><div className="h-10 w-10 rounded-lg bg-warning/10 text-warning flex items-center justify-center"><Wallet className="h-5 w-5" /></div><div><div className="text-xs text-muted-foreground">مصروفات الشهر</div><div className="text-xl font-bold">{thisMonth.toLocaleString("ar-EG")} ج.م</div></div></div></CardContent></Card>
      </div>

      <Card>
        <CardContent className="p-4">
          {isLoading ? <p className="text-center py-8 text-muted-foreground">جارٍ التحميل...</p> : expenses.length === 0 ? (
            <p className="text-center py-8 text-muted-foreground">لا توجد مصروفات</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-right text-muted-foreground">
                    <th className="py-3 px-2 font-medium">التاريخ</th>
                    <th className="py-3 px-2 font-medium">الوصف</th>
                    <th className="py-3 px-2 font-medium">الفئة</th>
                    <th className="py-3 px-2 font-medium">المبلغ</th>
                    <th className="py-3 px-2 font-medium"></th>
                  </tr>
                </thead>
                <tbody>
                  {expenses.map((e: any) => (
                    <tr key={e.id} className="border-b hover:bg-muted/40">
                      <td className="py-3 px-2">{new Date(e.expense_date).toLocaleDateString("ar-EG")}</td>
                      <td className="py-3 px-2 font-medium">{e.title}</td>
                      <td className="py-3 px-2"><span className="text-xs bg-muted rounded-full px-2 py-0.5">{e.category}</span></td>
                      <td className="py-3 px-2 font-semibold text-destructive">{Number(e.amount).toLocaleString("ar-EG")} ج.م</td>
                      <td className="py-3 px-2 text-left">
                        <div className="flex gap-1 justify-end">
                          <Button size="icon" variant="ghost" onClick={() => { setEditing(e); setOpen(true); }}><Pencil className="h-4 w-4" /></Button>
                          {isAdmin && <Button size="icon" variant="ghost" className="text-destructive" onClick={() => { if (confirm("حذف المصروف؟")) del.mutate(e.id); }}><Trash2 className="h-4 w-4" /></Button>}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
