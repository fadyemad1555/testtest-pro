import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Plus, Search, Pencil, Trash2, FileText, Phone, User } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/hooks/use-auth";

export const Route = createFileRoute("/_app/patients")({
  component: Patients,
  head: () => ({ meta: [{ title: "المرضى — عيادة د/ ابتسام قرني" }] }),
});

type Patient = {
  id: string;
  name: string;
  phone: string | null;
  age: number | null;
  gender: string | null;
  address: string | null;
  medical_history: string | null;
  allergies: string | null;
  notes: string | null;
  status: string;
  created_at: string;
};

const empty: Partial<Patient> = {
  name: "", phone: "", age: null, gender: "", address: "",
  medical_history: "", allergies: "", notes: "", status: "active",
};

function Patients() {
  const qc = useQueryClient();
  const { isAdmin } = useAuth();
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Partial<Patient> | null>(null);

  const { data: patients = [], isLoading } = useQuery({
    queryKey: ["patients"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("patients").select("*").order("created_at", { ascending: false });
      if (error) throw error;
      return data as Patient[];
    },
  });

  const save = useMutation({
    mutationFn: async (p: Partial<Patient>) => {
      if (p.id) {
        const { error } = await supabase.from("patients").update({
          name: p.name, phone: p.phone, age: p.age, gender: p.gender,
          address: p.address, medical_history: p.medical_history,
          allergies: p.allergies, notes: p.notes, status: p.status,
          updated_at: new Date().toISOString(),
        }).eq("id", p.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("patients").insert({
          name: p.name!, phone: p.phone, age: p.age, gender: p.gender,
          address: p.address, medical_history: p.medical_history,
          allergies: p.allergies, notes: p.notes, status: p.status ?? "active",
        });
        if (error) throw error;
      }
    },
    onSuccess: () => {
      toast.success("تم الحفظ");
      qc.invalidateQueries({ queryKey: ["patients"] });
      setOpen(false);
      setEditing(null);
    },
    onError: (e: any) => toast.error("فشل الحفظ: " + e.message),
  });

  const del = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("patients").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("تم الحذف");
      qc.invalidateQueries({ queryKey: ["patients"] });
    },
    onError: (e: any) => toast.error("فشل الحذف: " + e.message),
  });

  const filtered = patients.filter((p) =>
    [p.name, p.phone].filter(Boolean).some((v) => v!.toLowerCase().includes(search.toLowerCase()))
  );

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold">المرضى</h1>
          <p className="text-muted-foreground text-sm mt-1">إدارة ملفات المرضى</p>
        </div>
        <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) setEditing(null); }}>
          <DialogTrigger asChild>
            <Button onClick={() => setEditing(empty)}>
              <Plus className="h-4 w-4 ml-1" /> مريض جديد
            </Button>
          </DialogTrigger>
          <DialogContent dir="rtl" className="max-w-2xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>{editing?.id ? "تعديل بيانات المريض" : "إضافة مريض جديد"}</DialogTitle>
            </DialogHeader>
            {editing && (
              <form
                onSubmit={(e) => { e.preventDefault(); save.mutate(editing); }}
                className="grid grid-cols-1 md:grid-cols-2 gap-4"
              >
                <Field label="الاسم *"><Input required value={editing.name ?? ""} onChange={(e) => setEditing({ ...editing, name: e.target.value })} /></Field>
                <Field label="رقم الهاتف"><Input value={editing.phone ?? ""} onChange={(e) => setEditing({ ...editing, phone: e.target.value })} dir="ltr" /></Field>
                <Field label="العمر"><Input type="number" value={editing.age ?? ""} onChange={(e) => setEditing({ ...editing, age: e.target.value ? Number(e.target.value) : null })} /></Field>
                <Field label="النوع">
                  <Select value={editing.gender ?? ""} onValueChange={(v) => setEditing({ ...editing, gender: v })}>
                    <SelectTrigger><SelectValue placeholder="اختر" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ذكر">ذكر</SelectItem>
                      <SelectItem value="أنثى">أنثى</SelectItem>
                    </SelectContent>
                  </Select>
                </Field>
                <Field label="الحالة">
                  <Select value={editing.status ?? "active"} onValueChange={(v) => setEditing({ ...editing, status: v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="active">نشط</SelectItem>
                      <SelectItem value="inactive">غير نشط</SelectItem>
                    </SelectContent>
                  </Select>
                </Field>
                <Field label="العنوان" className="md:col-span-2"><Input value={editing.address ?? ""} onChange={(e) => setEditing({ ...editing, address: e.target.value })} /></Field>
                <Field label="الحالة الطبية" className="md:col-span-2"><Textarea rows={2} value={editing.medical_history ?? ""} onChange={(e) => setEditing({ ...editing, medical_history: e.target.value })} /></Field>
                <Field label="الحساسية للأدوية" className="md:col-span-2"><Textarea rows={2} value={editing.allergies ?? ""} onChange={(e) => setEditing({ ...editing, allergies: e.target.value })} /></Field>
                <Field label="ملاحظات" className="md:col-span-2"><Textarea rows={2} value={editing.notes ?? ""} onChange={(e) => setEditing({ ...editing, notes: e.target.value })} /></Field>
                <DialogFooter className="md:col-span-2">
                  <Button type="submit" disabled={save.isPending}>{save.isPending ? "جارٍ الحفظ..." : "حفظ"}</Button>
                </DialogFooter>
              </form>
            )}
          </DialogContent>
        </Dialog>
      </div>

      <Card>
        <CardContent className="p-4">
          <div className="relative mb-4">
            <Search className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input placeholder="بحث بالاسم أو الهاتف..." value={search} onChange={(e) => setSearch(e.target.value)} className="pr-9" />
          </div>

          {isLoading ? (
            <p className="text-center py-8 text-muted-foreground">جارٍ التحميل...</p>
          ) : filtered.length === 0 ? (
            <p className="text-center py-8 text-muted-foreground">لا يوجد مرضى</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {filtered.map((p) => (
                <div key={p.id} className="border rounded-lg p-3 hover:bg-muted/30 transition flex flex-col gap-2">
                  <div className="flex items-start gap-3">
                    <div className="h-11 w-11 rounded-full bg-primary/10 text-primary flex items-center justify-center flex-shrink-0">
                      <User className="h-5 w-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold truncate">{p.name}</div>
                      <div className="text-xs text-muted-foreground flex items-center gap-1 mt-0.5" dir="ltr">
                        {p.phone ? <><Phone className="h-3 w-3" />{p.phone}</> : <span dir="rtl">—</span>}
                      </div>
                      <div className="flex gap-2 mt-1 text-xs text-muted-foreground">
                        {p.age && <span>{p.age} سنة</span>}
                        {p.gender && <span>• {p.gender}</span>}
                        <span className={"inline-block rounded-full px-2 " + (p.status === "active" ? "bg-success/15 text-success" : "bg-muted")}>
                          {p.status === "active" ? "نشط" : "غير نشط"}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="flex gap-1 pt-2 border-t mt-auto">
                    <Button asChild size="sm" variant="outline" className="flex-1">
                      <Link to="/patient/$patientId" params={{ patientId: p.id }}>
                        <FileText className="h-4 w-4 ml-1" /> التقرير
                      </Link>
                    </Button>
                    <Button size="icon" variant="ghost" onClick={() => { setEditing(p); setOpen(true); }}>
                      <Pencil className="h-4 w-4" />
                    </Button>
                    {isAdmin && (
                      <Button size="icon" variant="ghost" className="text-destructive hover:text-destructive"
                        onClick={() => { if (confirm("حذف المريض؟")) del.mutate(p.id); }}>
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function Field({ label, children, className }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={"space-y-1.5 " + (className ?? "")}>
      <Label>{label}</Label>
      {children}
    </div>
  );
}
