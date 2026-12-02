"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { FleetDriverForm } from "@/components/fleet/fleet-driver-form";
import { FleetVehicleForm } from "@/components/fleet/fleet-vehicle-form";
import { WalletRecharge } from "@/components/driver/wallet-recharge";
import { SurfaceCard } from "@/components/ui/surface-card";
import { assignFleetDriverAction, toggleVehicleAvailabilityAction } from "@/lib/fleet/fleet-actions";
import type { FleetOverview } from "@/lib/fleet/fleet-queries";
import { VEHICLE_CATEGORIES } from "@/types/mobility";

const cop = new Intl.NumberFormat("es-CO", {
  style: "currency",
  currency: "COP",
  maximumFractionDigits: 0,
});

const VERIFICATION_LABEL = {
  pending: { text: "En verificación", className: "bg-amber-100 text-amber-800" },
  approved: { text: "Aprobado", className: "bg-green-100 text-green-800" },
  rejected: { text: "Rechazado", className: "bg-red-100 text-red-700" },
} as const;

const DRIVER_STATUS_LABEL: Record<string, string> = {
  pending_approval: "Pendiente de aprobación",
  active: "Activo",
  rejected: "Rechazado",
  suspended: "Suspendido",
  inactive: "Inactivo",
};

export function FleetDashboard({ overview }: { overview: FleetOverview }) {
  const router = useRouter();
  const { company, vehicles, drivers, transactions } = overview;
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const approvedVehicles = vehicles.filter((vehicle) => vehicle.verification_status === "approved");

  async function run(id: string, action: () => Promise<{ success: boolean; error?: string }>) {
    setBusyId(id);
    setError(null);
    const result = await action();
    setBusyId(null);
    if (!result.success) setError(result.error ?? "No se pudo completar la acción.");
    else router.refresh();
  }

  return (
    <main className="min-h-screen bg-sand px-4 pb-24 pt-24">
      <div className="mx-auto w-full max-w-5xl space-y-8">
        <header>
          <p className="text-xs font-bold uppercase tracking-widest text-green">Portal de Flotas</p>
          <h1 className="mt-1 font-tropical text-3xl font-bold text-ink">{company.legal_name}</h1>
          <p className="text-sm text-ink/55">NIT {company.nit}</p>
        </header>

        {error && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}

        <SurfaceCard className="rounded-3xl p-6">
          <h2 className="text-xl font-bold text-ink">Billetera Maestra</h2>
          <p className="mt-3 text-4xl font-extrabold text-teal">{cop.format(company.wallet_balance)}</p>
          <p className="mt-1 text-xs text-ink/55">
            Se descuenta automáticamente el 10% de comisión por cada viaje de tus vehículos.
            Recárgala con Wompi (Nequi, Bancolombia o PSE); el saldo se acredita al confirmarse el
            pago.
          </p>
          <div className="mt-5">
            <WalletRecharge
              target={{ kind: "company", id: company.id }}
              redirectUrl="/fleet"
              title="Recargar Billetera Maestra"
            />
          </div>
          <ul className="mt-5 space-y-2">
            {transactions.length === 0 && (
              <li className="text-sm text-ink/50">Aún no hay movimientos.</li>
            )}
            {transactions.map((tx) => (
              <li key={tx.id} className="flex items-center justify-between rounded-xl border border-ink/8 bg-white px-4 py-3 text-sm">
                <span className="min-w-0 truncate text-ink/70">
                  {tx.description || tx.type} ·{" "}
                  {new Date(tx.created_at).toLocaleDateString("es-CO")}
                </span>
                <span className={`font-bold ${tx.amount >= 0 ? "text-green-700" : "text-red-600"}`}>
                  {cop.format(tx.amount)}
                </span>
              </li>
            ))}
          </ul>
        </SurfaceCard>

        <SurfaceCard className="rounded-3xl p-6">
          <h2 className="mb-4 text-xl font-bold text-ink">Vehículos ({vehicles.length})</h2>
          <ul className="mb-6 space-y-3">
            {vehicles.map((vehicle) => {
              const status = VERIFICATION_LABEL[vehicle.verification_status];
              return (
                <li key={vehicle.id} className="flex flex-col gap-3 rounded-2xl border border-ink/8 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="font-bold text-ink">
                      {VEHICLE_CATEGORIES[vehicle.category].label} · {vehicle.brand_model}
                    </p>
                    <p className="text-xs text-ink/55">
                      {vehicle.plate_or_serial} · {vehicle.color} · {vehicle.capacity} pasajeros
                    </p>
                    {vehicle.verification_status === "rejected" && vehicle.rejection_reason && (
                      <p className="mt-1 text-xs text-red-600">{vehicle.rejection_reason}</p>
                    )}
                  </div>
                  <div className="flex items-center gap-3">
                    <span className={`rounded-full px-3 py-1 text-xs font-bold ${status.className}`}>
                      {status.text}
                    </span>
                    {vehicle.verification_status === "approved" && (
                      <button
                        type="button"
                        disabled={busyId === vehicle.id}
                        onClick={() =>
                          run(vehicle.id, () =>
                            toggleVehicleAvailabilityAction(vehicle.id, !vehicle.is_available),
                          )
                        }
                        className="rounded-xl border border-teal px-3 py-1.5 text-xs font-bold text-teal hover:bg-teal/5 disabled:opacity-50"
                      >
                        {vehicle.is_available ? "Desactivar" : "Activar"}
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
          <FleetVehicleForm companyId={company.id} />
        </SurfaceCard>

        <SurfaceCard className="rounded-3xl p-6">
          <h2 className="mb-4 text-xl font-bold text-ink">Conductores ({drivers.length})</h2>
          <ul className="mb-6 space-y-3">
            {drivers.map((driver) => (
              <li key={driver.id} className="flex flex-col gap-3 rounded-2xl border border-ink/8 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="font-bold text-ink">{driver.full_name}</p>
                  <p className="text-xs text-ink/55">
                    {driver.phone} · {DRIVER_STATUS_LABEL[driver.status] ?? driver.status}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <select
                    aria-label={`Vehículo asignado a ${driver.full_name}`}
                    value={driver.assigned_vehicle_id ?? ""}
                    disabled={busyId === driver.id}
                    onChange={(event) =>
                      run(driver.id, () =>
                        assignFleetDriverAction(driver.id, event.target.value || null),
                      )
                    }
                    className="rounded-xl border border-ink/15 bg-white px-3 py-2 text-sm"
                  >
                    <option value="">Sin vehículo</option>
                    {approvedVehicles.map((vehicle) => (
                      <option key={vehicle.id} value={vehicle.id}>
                        {vehicle.plate_or_serial} · {VEHICLE_CATEGORIES[vehicle.category].label}
                      </option>
                    ))}
                  </select>
                </div>
              </li>
            ))}
          </ul>
          <FleetDriverForm companyId={company.id} />
        </SurfaceCard>
      </div>
    </main>
  );
}
