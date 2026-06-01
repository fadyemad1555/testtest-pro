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
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/hooks/use-auth";

export const Route = createFileRoute("/_app/appointments")({
  component: Appointments,
  head: () => ({ meta: [{ title: "الحجوزات — عيادة د/ ابتسام قرني" }] }),
});

const STATUS = [
  { v: "confirmed", l: "مؤكد", c: "bg-primary/15 text-primary" },
  { v: "completed", l: "مكتمل", c: "bg-success/15 text-success" },
  { v: "cancelled", l: "ملغي", c: "bg-destructive/15 text-destructive" },
  { v: "postponed", l: "مؤجل", c: "bg-warning/15 text-warning" },
];

function Appointments() {
  const qc = useQueryClient();
  const { isAdmin } = useAuth();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<any>({
    patient_id: "",
    appointment_date: new Date().toISOString().slice(0, 10),
    appointment_time: "10:00",
    type: "كشف",
    doctor_name: "د/ ابتسام قرني",
    status: "confirmed",
    notes: "",
  });

  const { data: appts = [], isLoading } = useQuery({
    queryKey: ["appointments"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("appointments")
        .select("*, patients(name, phone)")
        .order("appointment_date", { ascending: false })
        .order("appointment_time", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  const { data: patients = [] } = useQuery({
    queryKey: ["patients-min"],
    queryFn: async () => {
      const { data, error } = await supabase.from("patients").select("id, name").order("name");
      if (error) throw error;
      return data;
    },
  });

  const create = useMutation({
    mutationFn: async () => {
      if (!form.patient_id) throw new Error("اختر المريض");
      const { error } = await supabase.from("appointments").insert(form);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("تم إنشاء الحجز");
      qc.invalidateQueries({ queryKey: ["appointments"] });
      setOpen(false);
    },
    onError: (e: any) => toast.error(e.message),
  });

  const updateStatus = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) => {
      const { error } = await supabase.from("appointments").update({ status }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["appointments"] }),
  });

  const del = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("appointments").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { toast.success("تم الحذف"); qc.invalidateQueries({ queryKey: ["appointments"] }); },
  });

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold">الحجوزات</h1>
          <p className="text-muted-foreground text-sm mt-1">جدولة وإدارة مواعيد المرضى</p>
        </div>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button><Plus className="h-4 w-4 ml-1" /> حجز جديد</Button>
          </DialogTrigger>
          <DialogContent dir="rtl">
            <DialogHeader><DialogTitle>حجز موعد جديد</DialogTitle></DialogHeader>
            <form onSubmit={(e) => { e.preventDefault(); create.mutate(); }} className="space-y-4">
              <div className="space-y-1.5">
                <Label>المريض</Label>
                <Select value={form.patient_id} onValueChange={(v) => setForm({ ...form, patient_id: v })}>
                  <SelectTrigger><SelectValue placeholder="اختر المريض" /></SelectTrigger>
                  <SelectContent>
                    {patients.map((p: any) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5"><Label>التاريخ</Label><Input type="date" value={form.appointment_date} onChange={(e) => setForm({ ...form, appointment_date: e.target.value })} required /></div>
                <div className="space-y-1.5"><Label>الوقت</Label><Input type="time" value={form.appointment_time} onChange={(e) => setForm({ ...form, appointment_time: e.target.value })} required /></div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5"><Label>نوع الكشف</Label><Input value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })} /></div>
                <div className="space-y-1.5"><Label>الطبيب</Label><Input value={form.doctor_name} onChange={(e) => setForm({ ...form, doctor_name: e.target.value })} /></div>
              </div>
              <div className="space-y-1.5"><Label>ملاحظات</Label><Textarea rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></div>
              <DialogFooter>
                <Button type="submit" disabled={create.isPending}>حفظ الحجز</Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      <Card>
        <CardContent className="p-4">
          {isLoading ? (
            <p className="text-center py-8 text-muted-foreground">جارٍ التحميل...</p>
          ) : appts.length === 0 ? (
            <p className="text-center py-8 text-muted-foreground">لا توجد حجوزات</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-right text-muted-foreground">
                    <th className="py-3 px-2 font-medium">المريض</th>
                    <th className="py-3 px-2 font-medium">التاريخ</th>
                    <th className="py-3 px-2 font-medium">الوقت</th>
                    <th className="py-3 px-2 font-medium">النوع</th>
                    <th className="py-3 px-2 font-medium">الطبيب</th>
                    <th className="py-3 px-2 font-medium">الحالة</th>
                    <th className="py-3 px-2 font-medium"></th>
                  </tr>
                </thead>
                <tbody>
                  {appts.map((a: any) => (
                    <tr key={a.id} className="border-b hover:bg-muted/40">
                      <td className="py-3 px-2 font-medium">{a.patients?.name ?? "—"}</td>
                      <td className="py-3 px-2">{a.appointment_date}</td>
                      <td className="py-3 px-2">{a.appointment_time?.slice(0, 5)}</td>
                      <td className="py-3 px-2">{a.type ?? "—"}</td>
                      <td className="py-3 px-2">{a.doctor_name ?? "—"}</td>
                      <td className="py-3 px-2">
                        <Select value={a.status} onValueChange={(v) => updateStatus.mutate({ id: a.id, status: v })}>
                          <SelectTrigger className="h-8 w-32">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {STATUS.map((s) => <SelectItem key={s.v} value={s.v}>{s.l}</SelectItem>)}
                          </SelectContent>
                        </Select>
                      </td>
                      <td className="py-3 px-2 text-left">
                        {isAdmin && (
                          <Button size="icon" variant="ghost" className="text-destructive hover:text-destructive"
                            onClick={() => { if (confirm("حذف الحجز؟")) del.mutate(a.id); }}>
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        )}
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
