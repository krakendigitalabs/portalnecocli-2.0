import type { Metadata } from "next";
import { MerchantDashboard } from "@/components/dashboards/merchant-dashboard";
import { SurfaceCard } from "@/components/ui/surface-card";
import { requireRole } from "@/lib/auth/server";
import { getMerchantDashboardData } from "@/lib/dashboards/data";
import { EscrowRepo } from "@/lib/data/repositories/escrow-repo";
import { getMerchantPlan } from "@/lib/plans";
import type { EscrowTransaction } from "@/lib/validations/schemas";

export const metadata: Metadata = {
  title: "Dashboard Comercio | Portal Necoclí",
  description: "Gestiona tus reservas, saldos Escrow y operaciones desde el Merchant Hub.",
  robots: { index: false, follow: false },
};

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return "¡Buenos días";
  if (hour < 18) return "¡Buenas tardes";
  return "¡Buenas noches";
}

function formatCOP(amount: number): string {
  return new Intl.NumberFormat("es-CO", {
    style: "currency",
    currency: "COP",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount);
}

const STATUS_LABELS: Record<EscrowTransaction["status"], { label: string; badge: string }> = {
  held: {
    label: "Retenido (held)",
    badge: "bg-[#ddb84a]/20 text-[#8a6a12] border-[#ddb84a]/40",
  },
  released: {
    label: "Liberado (released)",
    badge: "bg-[#109600]/10 text-[#109600] border-[#109600]/30",
  },
  refunded: {
    label: "Reembolsado",
    badge: "bg-slate-100 text-slate-700 border-slate-200",
  },
  disputed: {
    label: "En disputa",
    badge: "bg-rose-50 text-rose-700 border-rose-200",
  },
};

export default async function MerchantPage() {
  const session = await requireRole(["business"], {
    nextPath: "/merchant",
  });

  const merchantId = session.user.scope.tenantId ?? "unknown";
  const [data, directEscrowTransactions] = await Promise.all([
    getMerchantDashboardData(session.user.scope),
    EscrowRepo.getTransactionsByBusiness(merchantId).catch(() => []),
  ]);

  const transactions =
    directEscrowTransactions.length > 0 ? directEscrowTransactions : data.escrowTransactions;

  const heldTotal = transactions
    .filter((tx) => tx.status === "held")
    .reduce((acc, tx) => acc + tx.netAmountToBusiness, 0);

  const releasedTotal = transactions
    .filter((tx) => tx.status === "released")
    .reduce((acc, tx) => acc + tx.netAmountToBusiness, 0);

  const activePlan = getMerchantPlan(transactions.length > 0 ? "premium" : "basic");

  return (
    <div className="space-y-8 font-lato">
      {/* ── Encabezado de bienvenida ── */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs font-semibold uppercase tracking-[0.26em] text-[#5d891a]">
            Merchant Hub · Portal Necoclí
          </p>
          <h1 className="text-3xl md:text-4xl font-bold tracking-tight text-ink">
            {getGreeting()}, {session.user.displayName?.split(" ")[0] ?? "Aliado"}!
          </h1>
          <p className="text-sm text-ink/55 max-w-xl">
            Resumen operativo de tus transacciones en `escrow_transactions`, saldos retenidos y
            reservas activas.
          </p>
        </div>

        <span className="inline-flex items-center gap-2 rounded-full border border-[#ddb84a]/50 bg-[#ddb84a]/15 px-4 py-1.5 text-xs font-bold text-ink">
          Plan: {activePlan.name}
          {activePlan.hasVerifiedBadge ? " · Aliado Verificado" : ""}
        </span>
      </div>

      {/* ── Tarjetas Escrow Directas (held / released) ── */}
      <div className="grid gap-4 sm:grid-cols-2">
        <SurfaceCard className="rounded-[24px] p-6 border border-[#ddb84a]/30">
          <p className="text-xs font-bold uppercase tracking-widest text-[#8a6a12]">
            Saldo Retenido (`held`)
          </p>
          <p className="mt-2 text-3xl font-black text-ink">{formatCOP(heldTotal)}</p>
          <p className="mt-1 text-xs text-ink/55">
            Custodiado en Escrow hasta confirmación de servicio
          </p>
        </SurfaceCard>

        <SurfaceCard className="rounded-[24px] p-6 border border-[#109600]/25">
          <p className="text-xs font-bold uppercase tracking-widest text-[#109600]">
            Saldo Liberado (`released`)
          </p>
          <p className="mt-2 text-3xl font-black text-[#109600]">{formatCOP(releasedTotal)}</p>
          <p className="mt-1 text-xs text-ink/55">
            Disponible / liquidado desde `escrow_transactions`
          </p>
        </SurfaceCard>
      </div>

      {/* ── Tabla de Reservas y Transacciones Escrow ── */}
      <SurfaceCard className="rounded-[28px] p-6 overflow-hidden">
        <div className="mb-4 flex items-center justify-between gap-2">
          <h2 className="text-lg font-bold text-ink">Tabla de Reservas Escrow</h2>
          <span className="text-xs font-semibold text-ink/55">
            {transactions.length} registro(s)
          </span>
        </div>

        {transactions.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-ink/10 text-xs uppercase tracking-wider text-ink/55">
                  <th className="py-3 pr-4">Reserva</th>
                  <th className="py-3 pr-4">Método</th>
                  <th className="py-3 pr-4">Bruto</th>
                  <th className="py-3 pr-4">Neto Comercio</th>
                  <th className="py-3 pr-4">Estado</th>
                  <th className="py-3">Fecha</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ink/5">
                {transactions.map((tx) => {
                  const statusInfo = STATUS_LABELS[tx.status];
                  return (
                    <tr key={tx.id ?? tx.reservationId} className="hover:bg-sand/50">
                      <td className="py-3 pr-4 font-bold text-ink">#{tx.reservationId}</td>
                      <td className="py-3 pr-4 capitalize text-ink/75">
                        {tx.paymentMethod ?? "N/A"}
                      </td>
                      <td className="py-3 pr-4 text-ink/75">{formatCOP(tx.amountCollected)}</td>
                      <td className="py-3 pr-4 font-bold text-[#109600]">
                        {formatCOP(tx.netAmountToBusiness)}
                      </td>
                      <td className="py-3 pr-4">
                        <span
                          className={`inline-block rounded-full border px-2.5 py-0.5 text-xs font-bold ${statusInfo.badge}`}
                        >
                          {statusInfo.label}
                        </span>
                      </td>
                      <td className="py-3 text-xs text-ink/60">
                        {tx.createdAt.toLocaleDateString("es-CO")}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-sm text-ink/60">
            No hay transacciones registradas en `escrow_transactions` para este comercio aún.
          </p>
        )}
      </SurfaceCard>

      <MerchantDashboard data={data} />
    </div>
  );
}
