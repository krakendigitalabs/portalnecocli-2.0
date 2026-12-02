import Link from "next/link";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { requireRole } from "@/lib/auth/server";

type AdminLayoutProps = Readonly<{
  children: React.ReactNode;
}>;

export default async function AdminLayout({ children }: AdminLayoutProps) {
  await requireRole(["super_admin", "admin"], { nextPath: "/admin" });

  return (
    <DashboardShell
      eyebrow="Backoffice"
      title="Administración central"
      description="Supervisión global de comercios, moderación, usuarios y control operativo del ecosistema."
    >
      <nav aria-label="Secciones del admin" className="flex gap-2 text-sm font-semibold">
        <Link href="/admin" className="rounded-xl bg-white px-4 py-2 text-ink shadow-soft">
          Panel
        </Link>
        <Link href="/admin/nfc" className="rounded-xl bg-white px-4 py-2 text-ink shadow-soft">
          Tarjetas NFC / QR
        </Link>
      </nav>
      {children}
    </DashboardShell>
  );
}
