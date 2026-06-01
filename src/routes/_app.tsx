import { createFileRoute, Link, Outlet, useNavigate, useRouterState } from "@tanstack/react-router";
import { useEffect } from "react";
import { useAuth } from "@/hooks/use-auth";
import { LayoutDashboard, Users, CalendarDays, Receipt, Wrench, LogOut, Menu, FlaskConical, Wallet, FileSpreadsheet } from "lucide-react";
import { DoctorAvatar } from "@/components/doctor-brand";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetTrigger,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";

export const Route = createFileRoute("/_app")({
  component: AppLayout,
});

const NAV = [
  { to: "/dashboard", label: "لوحة التحكم", icon: LayoutDashboard },
  { to: "/patients", label: "المرضى", icon: Users },
  { to: "/appointments", label: "الحجوزات", icon: CalendarDays },
  { to: "/invoices", label: "الفواتير", icon: Receipt },
  { to: "/statements", label: "كشف الحساب", icon: FileSpreadsheet },
  { to: "/expenses", label: "المصروفات", icon: Wallet },
  { to: "/lab", label: "المعامل", icon: FlaskConical },
  { to: "/services", label: "الخدمات", icon: Wrench },
] as const;

function AppLayout() {
  const { session, loading, profile, signOut, roles } = useAuth();
  const nav = useNavigate();

  useEffect(() => {
    if (!loading && !session) nav({ to: "/login" });
  }, [loading, session, nav]);

  if (loading || !session) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background" dir="rtl">
        <div className="text-muted-foreground">جارٍ التحميل...</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background flex" dir="rtl">
      {/* Desktop sidebar */}
      <aside className="hidden md:flex w-64 shrink-0 flex-col bg-sidebar text-sidebar-foreground border-l border-sidebar-border">
        <SidebarContent profile={profile} roles={roles} signOut={signOut} />
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        {/* Mobile header */}
        <header className="md:hidden sticky top-0 z-30 bg-card border-b flex items-center justify-between px-4 h-14">
          <div className="flex items-center gap-2">
            <DoctorAvatar size={36} />
            <span className="font-semibold text-sm">د/ ابتسام قرني</span>
          </div>
          <Sheet>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon"><Menu className="h-5 w-5" /></Button>
            </SheetTrigger>
            <SheetContent side="right" className="w-64 p-0 bg-sidebar text-sidebar-foreground">
              <SheetHeader className="sr-only"><SheetTitle>القائمة</SheetTitle></SheetHeader>
              <SidebarContent profile={profile} roles={roles} signOut={signOut} />
            </SheetContent>
          </Sheet>
        </header>

        <main className="flex-1 p-4 md:p-8 max-w-7xl w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

function SidebarContent({
  profile,
  roles,
  signOut,
}: {
  profile: { full_name: string } | null;
  roles: string[];
  signOut: () => Promise<void>;
}) {
  const nav = useNavigate();
  const path = useRouterState({ select: (s) => s.location.pathname });

  return (
    <div className="flex flex-col h-full">
      <div className="p-5 border-b border-sidebar-border">
        <div className="flex items-center gap-3">
          <DoctorAvatar size={48} />
          <div className="min-w-0">
            <div className="font-bold text-sm">د/ ابتسام قرني</div>
            <div className="text-xs text-muted-foreground">عيادة الأسنان</div>
          </div>
        </div>
      </div>

      <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
        {NAV.map((item) => {
          const active = path.startsWith(item.to);
          const Icon = item.icon;
          return (
            <Link
              key={item.to}
              to={item.to}
              className={
                "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors " +
                (active
                  ? "bg-sidebar-primary text-sidebar-primary-foreground shadow-sm shadow-primary/20"
                  : "text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground")
              }
            >
              <Icon className="h-5 w-5" />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>

      <div className="p-3 border-t border-sidebar-border">
        <div className="px-3 py-2 mb-2">
          <div className="text-sm font-medium truncate">{profile?.full_name || "مستخدم"}</div>
          <div className="text-xs text-muted-foreground">
            {roles.length ? translateRoles(roles) : "بدون صلاحية"}
          </div>
        </div>
        <Button
          variant="ghost"
          className="w-full justify-start gap-3 text-destructive hover:text-destructive hover:bg-destructive/10"
          onClick={async () => {
            await signOut();
            nav({ to: "/login" });
          }}
        >
          <LogOut className="h-4 w-4" />
          تسجيل الخروج
        </Button>
      </div>
    </div>
  );
}

function translateRoles(roles: string[]) {
  const map: Record<string, string> = { admin: "مسؤول", doctor: "طبيب", reception: "استقبال" };
  return roles.map((r) => map[r] ?? r).join("، ");
}
