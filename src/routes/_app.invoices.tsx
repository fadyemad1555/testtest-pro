import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter,
} from "@/components/ui/dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Plus, Trash2, X, Pencil } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/hooks/use-auth";

export const Route = createFileRoute("/_app/invoices")({
  component: Invoices,
  head: () => ({ meta: [{ title: "الفواتير — عيادة د/ ابتسام قرني" }] }),
});

type Item = { service_id?: string | null; service_name: string; price: number; quantity: number };

const PAYMENTS = [
  { v: "cash", l: "كاش" },
  { v: "vodafone_cash", l: "فودافون كاش" },
  { v: "bank_transfer", l: "تحويل بنكي" },
  { v: "instapay", l: "إنستاباي" },
];

function Invoices() {
  const qc = useQueryClient();
  const { isAdmin } = useAuth();
  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [patientId, setPatientId] = useState("");
  const [items, setItems] = useState<Item[]>([]);
  const [discount, setDiscount] = useState(0);
  const [paid, setPaid] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState("cash");

  const { data: invoices = [], isLoading } = useQuery({
    queryKey: ["invoices"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("invoices")
        .select("*, patients(name), invoice_items(*)")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  const { data: patients = [] } = useQuery({
    queryKey: ["patients-min"],
    queryFn: async () => (await supabase.from("patients").select("id, name").order("name")).data ?? [],
  });
  const { data: services = [] } = useQuery({
    queryKey: ["services-active"],
    queryFn: async () => (await supabase.from("services").select("id, name, price").eq("active", true).order("name")).data ?? [],
  });

  const subtotal = items.reduce((s, i) => s + i.price * i.quantity, 0);
  const total = Math.max(0, subtotal - discount);
  const remaining = Math.max(0, total - paid);

  function reset() {
    setEditingId(null);
    setPatientId(""); setItems([]); setDiscount(0); setPaid(0); setPaymentMethod("cash");
  }

  function startEdit(inv: any) {
    setEditingId(inv.id);
    setPatientId(inv.patient_id);
    setItems((inv.invoice_items ?? []).map((i: any) => ({
      service_id: i.service_id, service_name: i.service_name, price: Number(i.price), quantity: i.quantity,
    })));
    setDiscount(Number(inv.discount));
    setPaid(Number(inv.paid));
    setPaymentMethod(inv.payment_method);
    setOpen(true);
  }

  const save = useMutation({
    mutationFn: async () => {
      if (!patientId) throw new Error("اختر المريض");
      if (items.length === 0) throw new Error("أضف خدمة على الأقل");
      const status = paid >= total ? "paid" : paid > 0 ? "partial" : "unpaid";
      let invoiceId = editingId;
      if (editingId) {
        const { error } = await supabase.from("invoices").update({
          patient_id: patientId, total, discount, paid, payment_method: paymentMethod, status,
        }).eq("id", editingId);
        if (error) throw error;
        const { error: edel } = await supabase.from("invoice_items").delete().eq("invoice_id", editingId);
        if (edel) throw edel;
      } else {
        const { data: inv, error } = await supabase.from("invoices").insert({
          patient_id: patientId, total, discount, paid, payment_method: paymentMethod, status,
        }).select().single();
        if (error) throw error;
        invoiceId = inv.id;
      }
      const { error: e2 } = await supabase.from("invoice_items").insert(
        items.map((i) => ({ invoice_id: invoiceId!, service_id: i.service_id ?? null, service_name: i.service_name, price: i.price, quantity: i.quantity }))
      );
      if (e2) throw e2;
    },
    onSuccess: () => {
      toast.success(editingId ? "تم تحديث الفاتورة" : "تم إنشاء الفاتورة");
      qc.invalidateQueries({ queryKey: ["invoices"] });
      setOpen(false); reset();
    },
    onError: (e: any) => toast.error(e.message),
  });

  const del = useMutation({
    mutationFn: async (id: string) => {
      await supabase.from("invoice_items").delete().eq("invoice_id", id);
      await supabase.from("payments").delete().eq("invoice_id", id);
      const { error } = await supabase.from("invoices").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { toast.success("تم الحذف"); qc.invalidateQueries({ queryKey: ["invoices"] }); },
    onError: (e: any) => toast.error(e.message),
  });

  function addService(id: string) {
    const s: any = services.find((x: any) => x.id === id);
    if (!s) return;
    setItems((prev) => [...prev, { service_id: s.id, service_name: s.name, price: Number(s.price), quantity: 1 }]);
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold">الفواتير</h1>
          <p className="text-muted-foreground text-sm mt-1">إصدار وإدارة فواتير المرضى</p>
        </div>
        <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) reset(); }}>
          <DialogTrigger asChild><Button onClick={() => reset()}><Plus className="h-4 w-4 ml-1" /> فاتورة جديدة</Button></DialogTrigger>
          <DialogContent dir="rtl" className="max-w-2xl max-h-[90vh] overflow-y-auto">
            <DialogHeader><DialogTitle>{editingId ? "تعديل الفاتورة" : "إنشاء فاتورة جديدة"}</DialogTitle></DialogHeader>
            <form onSubmit={(e) => { e.preventDefault(); save.mutate(); }} className="space-y-4">
              <div className="space-y-1.5">
                <Label>المريض</Label>
                <Select value={patientId} onValueChange={setPatientId}>
                  <SelectTrigger><SelectValue placeholder="اختر المريض" /></SelectTrigger>
                  <SelectContent>
                    {patients.map((p: any) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label>إضافة خدمة</Label>
                <Select value="" onValueChange={addService}>
                  <SelectTrigger><SelectValue placeholder="اختر خدمة لإضافتها" /></SelectTrigger>
                  <SelectContent>
                    {services.map((s: any) => <SelectItem key={s.id} value={s.id}>{s.name} — {Number(s.price).toLocaleString("ar-EG")} ج.م</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>

              {items.length > 0 && (
                <div className="border rounded-lg overflow-hidden">
                  <table className="w-full text-sm">
                    <thead className="bg-muted/50">
                      <tr className="text-right text-muted-foreground">
                        <th className="py-2 px-3 font-medium">الخدمة</th>
                        <th className="py-2 px-3 font-medium w-24">السعر</th>
                        <th className="py-2 px-3 font-medium w-20">العدد</th>
                        <th className="py-2 px-3 font-medium w-12"></th>
                      </tr>
                    </thead>
                    <tbody>
                      {items.map((it, idx) => (
                        <tr key={idx} className="border-t">
                          <td className="py-2 px-3">{it.service_name}</td>
                          <td className="py-2 px-3"><Input className="h-8" type="number" value={it.price} onChange={(e) => setItems(items.map((x, i) => i === idx ? { ...x, price: Number(e.target.value) } : x))} /></td>
                          <td className="py-2 px-3"><Input className="h-8" type="number" min={1} value={it.quantity} onChange={(e) => setItems(items.map((x, i) => i === idx ? { ...x, quantity: Number(e.target.value) } : x))} /></td>
                          <td className="py-2 px-3"><Button size="icon" variant="ghost" type="button" onClick={() => setItems(items.filter((_, i) => i !== idx))}><X className="h-4 w-4" /></Button></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5"><Label>الخصم</Label><Input type="number" min={0} value={discount} onChange={(e) => setDiscount(Number(e.target.value))} /></div>
                <div className="space-y-1.5"><Label>المدفوع</Label><Input type="number" min={0} value={paid} onChange={(e) => setPaid(Number(e.target.value))} /></div>
              </div>

              <div className="space-y-1.5">
                <Label>طريقة الدفع</Label>
                <Select value={paymentMethod} onValueChange={setPaymentMethod}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>{PAYMENTS.map((p) => <SelectItem key={p.v} value={p.v}>{p.l}</SelectItem>)}</SelectContent>
                </Select>
              </div>

              <div className="bg-muted/50 rounded-lg p-4 space-y-1 text-sm">
                <div className="flex justify-between"><span className="text-muted-foreground">المجموع</span><span>{subtotal.toLocaleString("ar-EG")} ج.م</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">الخصم</span><span>{discount.toLocaleString("ar-EG")} ج.م</span></div>
                <div className="flex justify-between font-bold text-base pt-1 border-t"><span>الإجمالي</span><span>{total.toLocaleString("ar-EG")} ج.م</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">المتبقي</span><span className={remaining > 0 ? "text-destructive font-medium" : "text-success font-medium"}>{remaining.toLocaleString("ar-EG")} ج.م</span></div>
              </div>

              <DialogFooter><Button type="submit" disabled={save.isPending}>{editingId ? "حفظ التعديلات" : "حفظ الفاتورة"}</Button></DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      <Card>
        <CardContent className="p-4">
          {isLoading ? <p className="text-center py-8 text-muted-foreground">جارٍ التحميل...</p> : invoices.length === 0 ? (
            <p className="text-center py-8 text-muted-foreground">لا توجد فواتير</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-right text-muted-foreground">
                    <th className="py-3 px-2 font-medium">المريض</th>
                    <th className="py-3 px-2 font-medium">التاريخ</th>
                    <th className="py-3 px-2 font-medium">الإجمالي</th>
                    <th className="py-3 px-2 font-medium">المدفوع</th>
                    <th className="py-3 px-2 font-medium">المتبقي</th>
                    <th className="py-3 px-2 font-medium">الحالة</th>
                    <th className="py-3 px-2 font-medium"></th>
                  </tr>
                </thead>
                <tbody>
                  {invoices.map((inv: any) => {
                    const rem = Number(inv.total) - Number(inv.paid);
                    const sc = inv.status === "paid" ? "bg-success/15 text-success" : inv.status === "partial" ? "bg-warning/15 text-warning" : "bg-destructive/15 text-destructive";
                    const sl = inv.status === "paid" ? "مدفوعة" : inv.status === "partial" ? "جزئية" : "غير مدفوعة";
                    return (
                      <tr key={inv.id} className="border-b hover:bg-muted/40">
                        <td className="py-3 px-2 font-medium">{inv.patients?.name ?? "—"}</td>
                        <td className="py-3 px-2">{new Date(inv.created_at).toLocaleDateString("ar-EG")}</td>
                        <td className="py-3 px-2">{Number(inv.total).toLocaleString("ar-EG")} ج.م</td>
                        <td className="py-3 px-2">{Number(inv.paid).toLocaleString("ar-EG")} ج.م</td>
                        <td className="py-3 px-2">{rem.toLocaleString("ar-EG")} ج.م</td>
                        <td className="py-3 px-2"><span className={"inline-block rounded-full px-2 py-0.5 text-xs " + sc}>{sl}</span></td>
                        <td className="py-3 px-2 text-left">
                          <div className="flex gap-1 justify-end">
                            <Button size="icon" variant="ghost" onClick={() => startEdit(inv)}>
                              <Pencil className="h-4 w-4" />
                            </Button>
                            {isAdmin && (
                              <Button size="icon" variant="ghost" className="text-destructive hover:text-destructive"
                                onClick={() => { if (confirm("حذف الفاتورة نهائيًا؟")) del.mutate(inv.id); }}>
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
