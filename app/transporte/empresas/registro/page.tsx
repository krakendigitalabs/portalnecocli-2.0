import type { Metadata } from "next";
import { CompanyRegisterForm } from "@/components/fleet/company-register-form";
import { requireAuth } from "@/lib/auth/server";

export const metadata: Metadata = {
  title: "Registrar empresa de transporte | Portal Necoclí",
};

export const dynamic = "force-dynamic";

export default async function CompanyRegistrationPage() {
  const session = await requireAuth({ nextPath: "/transporte/empresas/registro" });

  return (
    <main className="min-h-screen bg-gradient-to-b from-sand/30 to-white px-4 pb-24 pt-24">
      <div className="mx-auto max-w-xl rounded-3xl border border-ink/5 bg-white p-6 shadow-xl shadow-ink/5 sm:p-10">
        <h1 className="mb-1 text-center text-xl font-bold text-ink">
          Registro de Empresa de Transporte
        </h1>
        <p className="mb-8 text-center text-sm text-ink/50">
          Administra una o varias unidades y a sus conductores desde un solo panel.
        </p>
        <p className="mb-6 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-center text-sm text-amber-800">
          La activación requiere aprobación de Portal Necoclí / Kraken Digital.
        </p>
        <CompanyRegisterForm defaultEmail={session.user.email ?? ""} />
      </div>
    </main>
  );
}
