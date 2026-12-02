"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  manualWalletTopupAction,
  reviewCompanyAction,
  reviewVehicleAction,
} from "@/app/actions/mobility-admin";
import { SurfaceCard } from "@/components/ui/surface-card";
import { AdminDocumentViewer } from "@/components/mobility/admin-document-viewer";
import type { AdminFleetData } from "@/lib/fleet/fleet-queries";
import { toViewerDocuments } from "@/lib/mobility/document-labels";
import { VEHICLE_CATEGORIES } from "@/types/mobility";

type DriverOption = { id: string; full_name?: string };

const COMPANY_STATUS_LABEL: Record<string, string> = {
  pending_approval: "Pendiente",
  active: "Activa",
  rejected: "Rechazada",
  suspended: "Suspendida",
};

type ActionResult = { success: boolean; error?: string; message?: string };

export function FleetApprovalsPanel({
  fleet,
  drivers,
}: {
  fleet: AdminFleetData;
  drivers: DriverOption[];
}) {
  const router = useRouter();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [topup, setTopup] = useState({
    targetType: "company" as "company" | "driver",
    targetId: "",
    amount: "",
    reference: "",
  });

  async function run(id: string, action: () => Promise<ActionResult>) {
    setBusyId(id);
    setFeedback(null);
    const result = await action();
    setBusyId(null);
    setFeedback({ ok: result.success, text: result.message ?? result.error ?? "Listo." });
    if (result.success) router.refresh();
  }

  function decide(
    id: string,
    decision: "approve" | "reject",
    review: (id: string, decision: "approve" | "reject", reason?: string) => Promise<ActionResult>,
  ) {
    const reason = decision === "reject" ? window.prompt("Motivo del rechazo:") : undefined;
    if (decision === "reject" && reason === null) return;
    void run(id, () => review(id, decision, reason ?? undefined));
  }

  const targetOptions =
    topup.targetType === "company"
      ? fleet.companies
          .filter((company) => company.status === "active")
          .map((company) => ({ id: company.id, label: company.legal_name }))
      : drivers.map((driver) => ({ id: driver.id, label: driver.full_name ?? driver.id }));

  function handleTopup(event: React.FormEvent) {
    event.preventDefault();
    void run("topup", () =>
      manualWalletTopupAction({
        targetType: topup.targetType,
        targetId: topup.targetId,
        amount: Number(topup.amount),
        reference: topup.reference,
      }),
    );
  }

  const actionButtons = (
    id: string,
    review: (id: string, decision: "approve" | "reject", reason?: string) => Promise<ActionResult>,
  ) => (
    <div className="flex w-full gap-2 md:w-auto">
      <button
        type="button"
        disabled={busyId === id}
        onClick={() => decide(id, "approve", review)}
        className="flex-1 rounded-xl bg-teal px-4 py-2 text-sm font-bold text-white hover:bg-teal/90 disabled:opacity-50 md:flex-none"
      >
        Aprobar
      </button>
      <button
        type="button"
        disabled={busyId === id}
        onClick={() => decide(id, "reject", review)}
        className="flex-1 rounded-xl bg-red-100 px-4 py-2 text-sm font-bold text-red-700 hover:bg-red-200 disabled:opacity-50 md:flex-none"
      >
        Rechazar
      </button>
    </div>
  );

  return (
    <SurfaceCard className="rounded-[28px] p-8">
      <p className="text-xs font-semibold uppercase tracking-[0.26em] text-teal">
        Neco-Dispatch · Flotas
      </p>
      <h2 className="mt-2 text-2xl font-bold text-ink">Empresas de Transporte y Vehículos</h2>

      {feedback && (
        <p className={`mt-4 rounded-xl p-3 text-sm ${feedback.ok ? "bg-green-50 text-green-700" : "bg-red-50 text-red-700"}`}>
          {feedback.text}
        </p>
      )}

      <h3 className="mb-3 mt-6 text-sm font-bold uppercase tracking-wider text-ink/60">
        Empresas ({fleet.companies.length})
      </h3>
      <div className="space-y-3">
        {fleet.companies.length === 0 && <p className="text-sm text-ink/50">Sin empresas registradas.</p>}
        {fleet.companies.map((company) => (
          <div key={company.id} className="flex flex-col justify-between gap-4 rounded-[18px] border border-ink/8 bg-white px-5 py-4 md:flex-row md:items-center">
            <div className="min-w-0 space-y-2">
              <p className="text-sm font-bold text-ink">
                {company.legal_name}{" "}
                <span className="ml-1 rounded-full bg-sand px-2 py-0.5 text-[10px] font-bold uppercase text-ink/60">
                  {COMPANY_STATUS_LABEL[company.status] ?? company.status}
                </span>
              </p>
              <p className="text-xs text-ink/60">
                NIT {company.nit} · {company.representative_name} · {company.phone} · {company.email}
              </p>
              <p className="text-xs text-ink/50">Saldo: ${company.wallet_balance.toLocaleString("es-CO")} COP</p>
              <AdminDocumentViewer documents={toViewerDocuments(company.documents)} />
            </div>
            {company.status === "pending_approval" && actionButtons(company.id, reviewCompanyAction)}
          </div>
        ))}
      </div>

      <h3 className="mb-3 mt-8 text-sm font-bold uppercase tracking-wider text-ink/60">
        Vehículos pendientes ({fleet.pendingVehicles.length})
      </h3>
      <div className="space-y-3">
        {fleet.pendingVehicles.length === 0 && <p className="text-sm text-ink/50">No hay vehículos pendientes.</p>}
        {fleet.pendingVehicles.map((vehicle) => (
          <div key={vehicle.id} className="flex flex-col justify-between gap-4 rounded-[18px] border border-ink/8 bg-white px-5 py-4 md:flex-row md:items-center">
            <div className="min-w-0 space-y-2">
              <p className="text-sm font-bold text-ink">
                {VEHICLE_CATEGORIES[vehicle.category].label} · {vehicle.brand_model} · {vehicle.plate_or_serial}
              </p>
              <p className="text-xs text-ink/60">
                {vehicle.company_name} · {vehicle.color} · {vehicle.capacity} pasajeros
                {vehicle.soat_expires_at ? ` · SOAT hasta ${vehicle.soat_expires_at}` : ""}
              </p>
              <AdminDocumentViewer
                documents={toViewerDocuments({ photo: vehicle.photo, ...vehicle.documents })}
              />
            </div>
            {actionButtons(vehicle.id, reviewVehicleAction)}
          </div>
        ))}
      </div>

      <form onSubmit={handleTopup} className="mt-8 space-y-3 rounded-2xl border border-ink/10 bg-sand/30 p-4">
        <h3 className="font-bold text-ink">Acreditación manual de billetera</h3>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <select
            aria-label="Tipo de billetera"
            value={topup.targetType}
            onChange={(event) =>
              setTopup({ ...topup, targetType: event.target.value as "company" | "driver", targetId: "" })
            }
            className="rounded-xl border border-ink/15 bg-white px-3 py-2.5 text-sm"
          >
            <option value="company">Empresa de transporte</option>
            <option value="driver">Conductor</option>
          </select>
          <select
            aria-label="Destino"
            required
            value={topup.targetId}
            onChange={(event) => setTopup({ ...topup, targetId: event.target.value })}
            className="rounded-xl border border-ink/15 bg-white px-3 py-2.5 text-sm"
          >
            <option value="">Selecciona…</option>
            {targetOptions.map((option) => (
              <option key={option.id} value={option.id}>
                {option.label}
              </option>
            ))}
          </select>
          <input
            aria-label="Monto en COP"
            type="number"
            required
            min={1000}
            max={5000000}
            step={1}
            placeholder="Monto (COP)"
            value={topup.amount}
            onChange={(event) => setTopup({ ...topup, amount: event.target.value })}
            className="rounded-xl border border-ink/15 bg-white px-3 py-2.5 text-sm"
          />
          <input
            aria-label="Referencia"
            required
            minLength={3}
            maxLength={120}
            placeholder="Referencia (ej. Nequi 123456)"
            value={topup.reference}
            onChange={(event) => setTopup({ ...topup, reference: event.target.value })}
            className="rounded-xl border border-ink/15 bg-white px-3 py-2.5 text-sm"
          />
        </div>
        <button
          type="submit"
          disabled={busyId === "topup"}
          className="rounded-xl bg-ink px-5 py-2.5 text-sm font-bold text-white hover:bg-ink/90 disabled:opacity-50"
        >
          {busyId === "topup" ? "Acreditando..." : "Acreditar saldo"}
        </button>
      </form>
    </SurfaceCard>
  );
}
