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
import { Plus, Trash2, FlaskConical } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/hooks/use-auth";

export const Route = createFileRoute("/_app/lab")({
  component: LabPage,
  head: () => ({ meta: [{ title: "المعامل — عيادة د/ ابتسام قرني" }] }),
});

const STATUS = [
  { v: "pending", l: "قيد التنفيذ", c: "bg-warning/15 text-warning" },
  { v: "completed", l: "مكتمل", c: "bg-success/15 text-success" },
  { v: "cancelled", l: "ملغي", c: "bg-muted text-muted-foreground" },
];

function LabPage() {
  const qc = useQueryClient();
  const { isAdmin } = useAuth();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<any>({ patient_id: "", test_name: "", test_date: new Date().toISOString().slice(0, 10), result: "", status: "pending", notes: "" });

  const { data: tests = [], isLoading } = useQuery({
    queryKey: ["lab_tests"],
    queryFn: async () => {
      const { data, error } = await supabase.from("lab_tests").select("*, patients(name)").order("test_date", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  const { data: patients = [] } = useQuery({
    queryKey: ["patients-min"],
    queryFn: async () => (await supabase.from("patients").select("id, name").order("name")).data ?? [],
  });

  const save = useMutation({
    mutationFn: async () => {
      if (!form.patient_id || !form.test_name) throw new Error("أكمل البيانات");
      const { error } = await supabase.from("lab_tests").insert(form);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("تم الحفظ");
      qc.invalidateQueries({ queryKey: ["lab_tests"] });
      setOpen(false);
      setForm({ patient_id: "", test_name: "", test_date: new Date().toISOString().slice(0, 10), result: "", status: "pending", notes: "" });
    },
    onError: (e: any) => toast.error(e.message),
  });

  const updateStatus = useMutation({
    mutationFn: async ({ id, status, result }: any) => {
      const { error } = await supabase.from("lab_tests").update({ status, result }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { toast.success("تم التحديث"); qc.invalidateQueries({ queryKey: ["lab_tests"] }); },
  });

  const del = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("lab_tests").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { toast.success("تم الحذف"); qc.invalidateQueries({ queryKey: ["lab_tests"] }); },
  });

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold flex items-center gap-2"><FlaskConical className="h-7 w-7 text-primary" /> المعامل</h1>
          <p className="text-muted-foreground text-sm mt-1">إدارة طلبات التحاليل والأشعة</p>
        </div>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild><Button><Plus className="h-4 w-4 ml-1" /> طلب جديد</Button></DialogTrigger>
          <DialogContent dir="rtl" className="max-w-lg max-h-[90vh] overflow-y-auto">
            <DialogHeader><DialogTitle>طلب تحليل / أشعة جديد</DialogTitle></DialogHeader>
            <form onSubmit={(e) => { e.preventDefault(); save.mutate(); }} className="space-y-3">
              <div className="space-y-1.5">
                <Label>المريض</Label>
                <Select value={form.patient_id} onValueChange={(v) => setForm({ ...form, patient_id: v })}>
                  <SelectTrigger><SelectValue placeholder="اختر المريض" /></SelectTrigger>
                  <SelectContent>{patients.map((p: any) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5"><Label>اسم التحليل/الأشعة *</Label><Input required value={form.test_name} onChange={(e) => setForm({ ...form, test_name: e.target.value })} /></div>
                <div className="space-y-1.5"><Label>التاريخ</Label><Input type="date" value={form.test_date} onChange={(e) => setForm({ ...form, test_date: e.target.value })} /></div>
              </div>
              <div className="space-y-1.5">
                <Label>الحالة</Label>
                <Select value={form.status} onValueChange={(v) => setForm({ ...form, status: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>{STATUS.map((s) => <SelectItem key={s.v} value={s.v}>{s.l}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5"><Label>النتيجة</Label><Textarea rows={3} value={form.result} onChange={(e) => setForm({ ...form, result: e.target.value })} /></div>
              <div className="space-y-1.5"><Label>ملاحظات</Label><Textarea rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></div>
              <DialogFooter><Button type="submit" disabled={save.isPending}>حفظ</Button></DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      <Card>
        <CardContent className="p-4">
          {isLoading ? <p className="text-center py-8 text-muted-foreground">جارٍ التحميل...</p> : tests.length === 0 ? (
            <p className="text-center py-8 text-muted-foreground">لا توجد طلبات</p>
          ) : (
            <div className="space-y-3">
              {tests.map((t: any) => {
                const st = STATUS.find((s) => s.v === t.status) ?? STATUS[0];
                return (
                  <div key={t.id} className="border rounded-lg p-4 hover:bg-muted/30 transition">
                    <div className="flex items-start justify-between gap-3 flex-wrap">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-semibold">{t.test_name}</span>
                          <span className={"inline-block rounded-full px-2 py-0.5 text-xs " + st.c}>{st.l}</span>
                        </div>
                        <div className="text-sm text-muted-foreground mt-1">
                          {t.patients?.name ?? "—"} • {new Date(t.test_date).toLocaleDateString("ar-EG")}
                        </div>
                        {t.result && <div className="text-sm mt-2 bg-muted/50 rounded p-2">{t.result}</div>}
                        {t.notes && <div className="text-xs text-muted-foreground mt-1">{t.notes}</div>}
                      </div>
                      <div className="flex items-center gap-1">
                        <Select value={t.status} onValueChange={(v) => updateStatus.mutate({ id: t.id, status: v, result: t.result })}>
                          <SelectTrigger className="h-8 w-32"><SelectValue /></SelectTrigger>
                          <SelectContent>{STATUS.map((s) => <SelectItem key={s.v} value={s.v}>{s.l}</SelectItem>)}</SelectContent>
                        </Select>
                        {isAdmin && (
                          <Button size="icon" variant="ghost" className="text-destructive" onClick={() => { if (confirm("حذف؟")) del.mutate(t.id); }}>
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
