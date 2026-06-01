import { createFileRoute, Link } from "@tanstack/react-router";
import { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toPng } from "html-to-image";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
import { Plus, ArrowRight, Printer, Pill, Receipt, CreditCard, User, Phone, Calendar, MessageCircle, Download } from "lucide-react";
import { toast } from "sonner";
import drEbtsam from "@/assets/dr-ebtsam.jpeg";

export const Route = createFileRoute("/_app/patient/$patientId")({
  component: PatientReport,
  head: () => ({ meta: [{ title: "تقرير المريض — عيادة د/ ابتسام قرني" }] }),
});

const PAY_METHODS = [
  { v: "cash", l: "كاش" },
  { v: "vodafone_cash", l: "فودافون كاش" },
  { v: "bank_transfer", l: "تحويل بنكي" },
  { v: "instapay", l: "إنستاباي" },
];

function PatientReport() {
  const { patientId } = Route.useParams();
  const qc = useQueryClient();
  const [rxOpen, setRxOpen] = useState(false);
  const [payOpen, setPayOpen] = useState(false);
  const [payInvoice, setPayInvoice] = useState<any>(null);
  const [payAmount, setPayAmount] = useState(0);
  const [payMethod, setPayMethod] = useState("cash");
  const [rx, setRx] = useState<any>({ medication: "", dosage: "", duration: "", notes: "" });

  // WhatsApp share state
  const [waOpen, setWaOpen] = useState(false);
  const [waPhone, setWaPhone] = useState("");
  const [waRx, setWaRx] = useState<any>(null);
  const rxImgRef = useRef<HTMLDivElement>(null);

  const { data: patient, isLoading: loadingPatient, error: patientError } = useQuery({
    queryKey: ["patient", patientId],
    queryFn: async () => {
      const { data, error } = await supabase.from("patients").select("*").eq("id", patientId).maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  const { data: prescriptions = [] } = useQuery({
    queryKey: ["rx", patientId],
    queryFn: async () => (await supabase.from("prescriptions").select("*").eq("patient_id", patientId).order("prescribed_at", { ascending: false })).data ?? [],
  });

  const { data: appointments = [] } = useQuery({
    queryKey: ["appts", patientId],
    queryFn: async () => (await supabase.from("appointments").select("*").eq("patient_id", patientId).order("appointment_date", { ascending: false })).data ?? [],
  });

  const { data: invoices = [] } = useQuery({
    queryKey: ["invoices", patientId],
    queryFn: async () => (await supabase.from("invoices").select("*, invoice_items(*)").eq("patient_id", patientId).order("created_at", { ascending: false })).data ?? [],
  });

  const { data: labs = [] } = useQuery({
    queryKey: ["labs", patientId],
    queryFn: async () => (await supabase.from("lab_tests").select("*").eq("patient_id", patientId).order("test_date", { ascending: false })).data ?? [],
  });

  const saveRx = useMutation({
    mutationFn: async () => {
      if (!rx.medication) throw new Error("اكتب اسم الدواء");
      const { error } = await supabase.from("prescriptions").insert({ ...rx, patient_id: patientId });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("تمت إضافة الروشتة");
      qc.invalidateQueries({ queryKey: ["rx", patientId] });
      setRxOpen(false);
      setRx({ medication: "", dosage: "", duration: "", notes: "" });
    },
    onError: (e: any) => toast.error(e.message),
  });

  const payInvoiceMut = useMutation({
    mutationFn: async () => {
      if (!payInvoice || payAmount <= 0) throw new Error("أدخل مبلغًا صحيحًا");
      const newPaid = Number(payInvoice.paid) + payAmount;
      const status = newPaid >= Number(payInvoice.total) ? "paid" : "partial";
      const [{ error: e1 }, { error: e2 }] = await Promise.all([
        supabase.from("payments").insert({ invoice_id: payInvoice.id, amount: payAmount, method: payMethod }),
        supabase.from("invoices").update({ paid: newPaid, status, payment_method: payMethod }).eq("id", payInvoice.id),
      ]);
      if (e1) throw e1;
      if (e2) throw e2;
    },
    onSuccess: () => {
      toast.success("تم تسجيل الدفعة");
      qc.invalidateQueries({ queryKey: ["invoices", patientId] });
      qc.invalidateQueries({ queryKey: ["invoices"] });
      setPayOpen(false);
      setPayAmount(0);
    },
    onError: (e: any) => toast.error(e.message),
  });

  function openWhatsapp(p: any) {
    setWaRx(p);
    setWaPhone(patient?.phone ?? "");
    setWaOpen(true);
  }

  async function generateAndSend(action: "share" | "download") {
    if (!rxImgRef.current) return;
    try {
      const dataUrl = await toPng(rxImgRef.current, { pixelRatio: 2, backgroundColor: "#ffffff" });
      const blob = await (await fetch(dataUrl)).blob();
      const file = new File([blob], `روشتة-${patient?.name ?? ""}.png`, { type: "image/png" });

      if (action === "download") {
        const a = document.createElement("a");
        a.href = dataUrl;
        a.download = file.name;
        a.click();
        toast.success("تم تحميل الصورة");
        return;
      }

      // share via WhatsApp
      const phone = waPhone.replace(/\D/g, "");
      if (!phone) {
        toast.error("أدخل رقم المحمول");
        return;
      }
      const text = `روشتة من عيادة د/ ابتسام قرني للمريض: ${patient?.name ?? ""}`;
      // Try native share with file (mobile WhatsApp)
      const nav: any = navigator;
      if (nav.canShare && nav.canShare({ files: [file] })) {
        try {
          await nav.share({ files: [file], text, title: "روشتة طبية" });
          return;
        } catch {
          /* fall through to wa.me */
        }
      }
      // Fallback: download image + open WhatsApp with text instructing to attach
      const a = document.createElement("a");
      a.href = dataUrl;
      a.download = file.name;
      a.click();
      const intlPhone = phone.startsWith("0") ? "2" + phone : phone;
      window.open(`https://wa.me/${intlPhone}?text=${encodeURIComponent(text + "\n(أرفق الصورة المحفوظة على جهازك)")}`, "_blank");
    } catch (e: any) {
      toast.error("فشل إنشاء الصورة: " + e.message);
    }
  }

  if (loadingPatient) return <div className="text-center py-12 text-muted-foreground">جارٍ تحميل بيانات المريض...</div>;
  if (patientError || !patient) {
    return (
      <div className="text-center py-12 space-y-3">
        <p className="text-destructive">تعذّر تحميل بيانات المريض</p>
        <Link to="/patients" className="text-primary underline text-sm">رجوع للمرضى</Link>
      </div>
    );
  }

  const totalInvoiced = invoices.reduce((s: number, i: any) => s + Number(i.total), 0);
  const totalPaid = invoices.reduce((s: number, i: any) => s + Number(i.paid), 0);
  const totalOwed = totalInvoiced - totalPaid;

  return (
    <div className="space-y-6 print:space-y-4">
      <div className="flex items-center justify-between gap-3 flex-wrap print:hidden">
        <Link to="/patients" className="text-sm text-muted-foreground hover:text-foreground flex items-center gap-1">
          <ArrowRight className="h-4 w-4" /> رجوع للمرضى
        </Link>
        <Button variant="outline" onClick={() => window.print()}>
          <Printer className="h-4 w-4 ml-1" /> طباعة التقرير
        </Button>
      </div>

      {/* Patient header */}
      <Card>
        <CardContent className="p-5">
          <div className="flex items-start gap-4 flex-wrap">
            <div className="h-16 w-16 rounded-full bg-primary/10 text-primary flex items-center justify-center flex-shrink-0">
              <User className="h-8 w-8" />
            </div>
            <div className="flex-1 min-w-0">
              <h1 className="text-xl md:text-2xl font-bold">{patient.name}</h1>
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground mt-2">
                {patient.phone && <span className="flex items-center gap-1" dir="ltr"><Phone className="h-3.5 w-3.5" />{patient.phone}</span>}
                {patient.age && <span>{patient.age} سنة</span>}
                {patient.gender && <span>{patient.gender}</span>}
                {patient.address && <span>{patient.address}</span>}
              </div>
              {patient.medical_history && <div className="mt-3 text-sm"><strong>الحالة الطبية: </strong>{patient.medical_history}</div>}
              {patient.allergies && <div className="mt-1 text-sm text-destructive"><strong>حساسية: </strong>{patient.allergies}</div>}
            </div>
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="bg-muted/50 rounded-lg px-3 py-2 min-w-20">
                <div className="text-xs text-muted-foreground">إجمالي</div>
                <div className="font-bold text-sm">{totalInvoiced.toLocaleString("ar-EG")}</div>
              </div>
              <div className="bg-success/10 text-success rounded-lg px-3 py-2 min-w-20">
                <div className="text-xs">مدفوع</div>
                <div className="font-bold text-sm">{totalPaid.toLocaleString("ar-EG")}</div>
              </div>
              <div className={(totalOwed > 0 ? "bg-destructive/10 text-destructive" : "bg-muted/50") + " rounded-lg px-3 py-2 min-w-20"}>
                <div className="text-xs">متبقي</div>
                <div className="font-bold text-sm">{totalOwed.toLocaleString("ar-EG")}</div>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Prescriptions */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between pb-3">
          <CardTitle className="flex items-center gap-2 text-lg"><Pill className="h-5 w-5 text-primary" /> الروشتات ({prescriptions.length})</CardTitle>
          <Dialog open={rxOpen} onOpenChange={setRxOpen}>
            <DialogTrigger asChild><Button size="sm" className="print:hidden"><Plus className="h-4 w-4 ml-1" /> روشتة</Button></DialogTrigger>
            <DialogContent dir="rtl">
              <DialogHeader><DialogTitle>روشتة جديدة</DialogTitle></DialogHeader>
              <form onSubmit={(e) => { e.preventDefault(); saveRx.mutate(); }} className="space-y-3">
                <div className="space-y-1.5"><Label>اسم الدواء *</Label><Input required value={rx.medication} onChange={(e) => setRx({ ...rx, medication: e.target.value })} /></div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5"><Label>الجرعة</Label><Input value={rx.dosage} onChange={(e) => setRx({ ...rx, dosage: e.target.value })} placeholder="قرص × 3 يوميًا" /></div>
                  <div className="space-y-1.5"><Label>المدة</Label><Input value={rx.duration} onChange={(e) => setRx({ ...rx, duration: e.target.value })} placeholder="5 أيام" /></div>
                </div>
                <div className="space-y-1.5"><Label>ملاحظات</Label><Textarea rows={2} value={rx.notes} onChange={(e) => setRx({ ...rx, notes: e.target.value })} /></div>
                <DialogFooter><Button type="submit" disabled={saveRx.isPending}>حفظ</Button></DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        </CardHeader>
        <CardContent>
          {prescriptions.length === 0 ? <p className="text-sm text-muted-foreground text-center py-4">لا توجد روشتات</p> : (
            <div className="space-y-2">
              {prescriptions.map((p: any) => (
                <div key={p.id} className="border rounded-lg p-3">
                  <div className="flex justify-between items-start gap-2 flex-wrap">
                    <div className="font-medium">{p.medication}</div>
                    <div className="text-xs text-muted-foreground">{new Date(p.prescribed_at).toLocaleDateString("ar-EG")}</div>
                  </div>
                  <div className="text-sm text-muted-foreground mt-1 flex flex-wrap gap-x-4">
                    {p.dosage && <span>الجرعة: {p.dosage}</span>}
                    {p.duration && <span>المدة: {p.duration}</span>}
                  </div>
                  {p.notes && <div className="text-sm mt-1">{p.notes}</div>}
                  <Button size="sm" variant="outline" className="mt-2 print:hidden" onClick={() => openWhatsapp(p)}>
                    <MessageCircle className="h-4 w-4 ml-1 text-success" /> إرسال واتساب
                  </Button>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Invoices */}
      <Card>
        <CardHeader className="pb-3"><CardTitle className="flex items-center gap-2 text-lg"><Receipt className="h-5 w-5 text-primary" /> الفواتير ({invoices.length})</CardTitle></CardHeader>
        <CardContent>
          {invoices.length === 0 ? <p className="text-sm text-muted-foreground text-center py-4">لا توجد فواتير</p> : (
            <div className="space-y-2">
              {invoices.map((inv: any) => {
                const rem = Number(inv.total) - Number(inv.paid);
                return (
                  <div key={inv.id} className="border rounded-lg p-3">
                    <div className="flex justify-between items-start gap-2 flex-wrap">
                      <div className="text-sm text-muted-foreground">{new Date(inv.created_at).toLocaleDateString("ar-EG")}</div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm">إجمالي: <strong>{Number(inv.total).toLocaleString("ar-EG")}</strong></span>
                        <span className="text-sm">مدفوع: <strong className="text-success">{Number(inv.paid).toLocaleString("ar-EG")}</strong></span>
                        {rem > 0 && <span className="text-sm">متبقي: <strong className="text-destructive">{rem.toLocaleString("ar-EG")}</strong></span>}
                      </div>
                    </div>
                    <div className="text-xs text-muted-foreground mt-1">
                      {inv.invoice_items?.map((it: any) => it.service_name).join(" • ")}
                    </div>
                    {rem > 0 && (
                      <Button size="sm" className="mt-2 print:hidden" onClick={() => { setPayInvoice(inv); setPayAmount(rem); setPayOpen(true); }}>
                        <CreditCard className="h-4 w-4 ml-1" /> تسجيل دفعة
                      </Button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Appointments */}
      {appointments.length > 0 && (
        <Card>
          <CardHeader className="pb-3"><CardTitle className="flex items-center gap-2 text-lg"><Calendar className="h-5 w-5 text-primary" /> الزيارات ({appointments.length})</CardTitle></CardHeader>
          <CardContent>
            <div className="space-y-2">
              {appointments.map((a: any) => (
                <div key={a.id} className="border rounded-lg p-3 text-sm">
                  <div className="flex justify-between gap-2 flex-wrap">
                    <span className="font-medium">{a.type ?? "زيارة"}</span>
                    <span className="text-muted-foreground">{new Date(a.appointment_date).toLocaleDateString("ar-EG")} — {a.appointment_time}</span>
                  </div>
                  {a.notes && <div className="text-muted-foreground mt-1">{a.notes}</div>}
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Labs */}
      {labs.length > 0 && (
        <Card>
          <CardHeader className="pb-3"><CardTitle className="text-lg">التحاليل والأشعة ({labs.length})</CardTitle></CardHeader>
          <CardContent>
            <div className="space-y-2">
              {labs.map((l: any) => (
                <div key={l.id} className="border rounded-lg p-3 text-sm">
                  <div className="flex justify-between gap-2 flex-wrap">
                    <span className="font-medium">{l.test_name}</span>
                    <span className="text-muted-foreground">{new Date(l.test_date).toLocaleDateString("ar-EG")}</span>
                  </div>
                  {l.result && <div className="mt-1">{l.result}</div>}
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Payment dialog */}
      <Dialog open={payOpen} onOpenChange={setPayOpen}>
        <DialogContent dir="rtl">
          <DialogHeader><DialogTitle>تسجيل دفعة</DialogTitle></DialogHeader>
          <form onSubmit={(e) => { e.preventDefault(); payInvoiceMut.mutate(); }} className="space-y-3">
            <div className="space-y-1.5"><Label>المبلغ</Label><Input type="number" min={1} value={payAmount} onChange={(e) => setPayAmount(Number(e.target.value))} /></div>
            <div className="space-y-1.5">
              <Label>طريقة الدفع</Label>
              <Select value={payMethod} onValueChange={setPayMethod}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{PAY_METHODS.map((m) => <SelectItem key={m.v} value={m.v}>{m.l}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <DialogFooter><Button type="submit" disabled={payInvoiceMut.isPending}>تأكيد الدفع</Button></DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* WhatsApp prescription dialog */}
      <Dialog open={waOpen} onOpenChange={setWaOpen}>
        <DialogContent dir="rtl" className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle>إرسال الروشتة عبر واتساب</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label>رقم المحمول (بدون +)</Label>
              <Input dir="ltr" value={waPhone} onChange={(e) => setWaPhone(e.target.value)} placeholder="201001234567" />
              <p className="text-xs text-muted-foreground">على الموبايل: سيفتح واتساب مع إمكانية مشاركة الصورة مباشرة. على الكمبيوتر: ستُحمَّل الصورة ثم يفتح واتساب لإرفاقها.</p>
            </div>

            {/* Prescription image template */}
            {waRx && (
              <div className="border rounded-lg overflow-hidden bg-white" style={{ direction: "rtl" }}>
                <div ref={rxImgRef} className="bg-white text-gray-900 p-6 w-full" style={{ fontFamily: "Cairo, Tajawal, sans-serif" }}>
                  <div className="flex items-center gap-3 border-b border-teal-600 pb-3">
                    <img src={drEbtsam} alt="" className="h-14 w-14 rounded-full object-cover border-2 border-teal-600" />
                    <div className="flex-1">
                      <div className="text-lg font-bold text-teal-700">د/ ابتسام قرني</div>
                      <div className="text-xs text-gray-500">عيادة الأسنان</div>
                    </div>
                    <div className="text-xs text-gray-500">
                      {new Date(waRx.prescribed_at).toLocaleDateString("ar-EG")}
                    </div>
                  </div>
                  <div className="mt-4 space-y-1">
                    <div className="text-sm text-gray-600">المريض</div>
                    <div className="font-bold">{patient.name}</div>
                  </div>
                  <div className="mt-4 bg-teal-50 rounded p-3">
                    <div className="text-xs text-teal-700 mb-1">℞ الدواء</div>
                    <div className="font-bold text-lg">{waRx.medication}</div>
                    {waRx.dosage && <div className="text-sm mt-1">الجرعة: {waRx.dosage}</div>}
                    {waRx.duration && <div className="text-sm">المدة: {waRx.duration}</div>}
                    {waRx.notes && <div className="text-sm mt-2 text-gray-600">{waRx.notes}</div>}
                  </div>
                  <div className="mt-4 pt-3 border-t text-xs text-gray-500 text-center">
                    عيادة د/ ابتسام قرني — لطب وتجميل الأسنان
                  </div>
                </div>
              </div>
            )}

            <div className="flex gap-2">
              <Button className="flex-1 bg-success hover:bg-success/90" onClick={() => generateAndSend("share")}>
                <MessageCircle className="h-4 w-4 ml-1" /> إرسال واتساب
              </Button>
              <Button variant="outline" onClick={() => generateAndSend("download")}>
                <Download className="h-4 w-4 ml-1" /> تحميل
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
