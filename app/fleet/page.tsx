import type { Metadata } from "next";
import Link from "next/link";
import { FleetDashboard } from "@/components/fleet/fleet-dashboard";
import { requireAuth } from "@/lib/auth/server";
import { findCompanyById, findCompanyByOwner, getFleetOverview } from "@/lib/fleet/fleet-queries";
import { isAdminRoles } from "@/lib/fleet/fleet-service";

export const metadata: Metadata = {
  title: "Panel de Flota | Portal Necoclí",
};

export const dynamic = "force-dynamic";

type FleetPageProps = {
  searchParams?: Promise<{ companyId?: string }>;
};

function EmptyState({ title, text, href, cta }: { title: string; text: string; href?: string; cta?: string }) {
  return (
    <main className="min-h-screen bg-sand px-4 pb-24 pt-28">
      <div className="mx-auto max-w-xl rounded-3xl border border-ink/5 bg-white p-8 text-center shadow-sm">
        <h1 className="text-2xl font-bold text-ink">{title}</h1>
        <p className="mt-3 text-sm text-ink/60">{text}</p>
        {href && cta && (
          <Link
            href={href}
            className="mt-6 inline-block rounded-full bg-teal px-6 py-3 font-bold text-white hover:bg-teal/90"
          >
            {cta}
          </Link>
        )}
      </div>
    </main>
  );
}

export default async function FleetPage({ searchParams }: FleetPageProps) {
  const session = await requireAuth({ nextPath: "/fleet" });
  const params = searchParams ? await searchParams : undefined;
  const isAdmin = isAdminRoles(session.user.roles);

  const company =
    isAdmin && params?.companyId
      ? await findCompanyById(params.companyId)
      : await findCompanyByOwner(session.user.uid);

  if (!company) {
    return (
      <EmptyState
        title="Aún no tienes una empresa registrada"
        text="Registra tu empresa de transporte para administrar tus vehículos y conductores."
        href="/transporte/empresas/registro"
        cta="Registrar Empresa"
      />
    );
  }

  if (company.status === "pending_approval") {
    return (
      <EmptyState
        title="Tu empresa está en revisión"
        text={`Estamos verificando los documentos de ${company.legal_name}. Te avisaremos cuando puedas operar tu flota.`}
      />
    );
  }
  if (company.status === "rejected") {
    return (
      <EmptyState
        title="Solicitud rechazada"
        text={`La solicitud de ${company.legal_name} no fue aprobada${company.rejection_reason ? `: ${company.rejection_reason}` : "."} Contacta a soporte para revisarla.`}
      />
    );
  }
  if (company.status === "suspended") {
    return (
      <EmptyState
        title="Empresa suspendida"
        text="Tu empresa está suspendida temporalmente. Contacta a soporte."
      />
    );
  }

  const overview = await getFleetOverview(company);
  return <FleetDashboard overview={overview} />;
}
