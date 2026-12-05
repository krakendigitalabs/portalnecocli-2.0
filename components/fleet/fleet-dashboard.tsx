"use client";

import { AdminDocumentViewer } from "@/components/mobility/admin-document-viewer";
import { toViewerDocuments } from "@/lib/mobility/document-labels";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { FleetDriverForm } from "@/components/fleet/fleet-driver-form";
import { FleetVehicleForm } from "@/components/fleet/fleet-vehicle-form";
import { WalletRecharge } from "@/components/driver/wallet-recharge";
import { SurfaceCard } from "@/components/ui/surface-card";
import {
  assignFleetDriverAction,
  deleteFleetDriverAction,
  deleteFleetVehicleAction,
  reviewFleetDriverFromPanelAction,
  reviewFleetVehicleFromPanelAction,
  toggleFleetDriverStatusAction,
  toggleVehicleAvailabilityAction,
  updateFleetDriverAction,
  updateFleetVehicleAction,
} from "@/lib/fleet/fleet-actions";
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

const COMPANY_STATUS_LABEL: Record<string, string> = {
  pending_approval: "Pendiente de aprobación",
  active: "Activa",
  approved: "Activa",
  rejected: "Rechazada",
  suspended: "Suspendida",
};

const DRIVER_STATUS_LABEL: Record<string, string> = {
  pending_approval: "Pendiente de aprobación",
  active: "Activo",
  rejected: "Rechazado",
  suspended: "Suspendido",
  inactive: "Inactivo",
};

export function FleetDashboard({ overview, canApproveLegal = false }: { overview: FleetOverview; canApproveLegal?: boolean }) {
  const router = useRouter();
  const { company, vehicles, drivers, transactions, todayRides } = overview;
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [editingVehicleId, setEditingVehicleId] = useState<string | null>(null);
  const [vehicleDraft, setVehicleDraft] = useState({ brand_model: "", color: "", capacity: 1 });

  const [editingDriverId, setEditingDriverId] = useState<string | null>(null);
  const [driverDraft, setDriverDraft] = useState({ full_name: "", phone: "", address: "" });

  const approvedVehicles = vehicles.filter((vehicle) => vehicle.verification_status === "approved");

  async function run(id: string, action: () => Promise<{ success: boolean; error?: string }>) {
    setBusyId(id);
    setError(null);
    const result = await action();
    setBusyId(null);
    if (!result.success) {
      setError(result.error ?? "No se pudo completar la acción.");
      return false;
    }
    router.refresh();
    return true;
  }

  return (
    <main className="min-h-screen bg-sand px-4 pb-24 pt-24">
      <div className="mx-auto w-full max-w-5xl space-y-8">
        <header className="space-y-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-green">
              Panel de Empresa de Transporte
            </p>
            <h1 className="mt-1 font-tropical text-3xl font-bold text-ink">
              Panel de {company.legal_name}
            </h1>
          </div>

          <SurfaceCard className="rounded-3xl p-5">
            <div className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-ink/50">NIT</p>
                <p className="font-bold text-ink">{company.nit}</p>
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-ink/50">
                  Representante legal
                </p>
                <p className="font-bold text-ink">{company.representative_name || "No registrado"}</p>
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-ink/50">Correo</p>
                <p className="truncate font-bold text-ink">{company.email || "No registrado"}</p>
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-ink/50">
                  Teléfono · Estado
                </p>
                <p className="font-bold text-ink">
                  {company.phone || "Sin teléfono"} ·{" "}
                  <span className="text-teal">
                    {COMPANY_STATUS_LABEL[company.status] ?? company.status}
                  </span>
                </p>
              </div>
            </div>
          </SurfaceCard>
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
              const isEditing = editingVehicleId === vehicle.id;
              const maxCap = VEHICLE_CATEGORIES[vehicle.category].suggestedCapacity;
              return (
                <li key={vehicle.id} className="rounded-2xl border border-ink/8 bg-white p-4">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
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
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`rounded-full px-3 py-1 text-xs font-bold ${status.className}`}>
                        {status.text}
                      </span>
                      {canApproveLegal && vehicle.verification_status === "pending" && (
                        <>
                          <button
                            type="button"
                            disabled={busyId === vehicle.id}
                            onClick={() =>
                              run(vehicle.id, () =>
                                reviewFleetVehicleFromPanelAction(vehicle.id, "approve"),
                              )
                            }
                            className="rounded-xl bg-teal px-3 py-1.5 text-xs font-bold text-white hover:opacity-90 disabled:opacity-50"
                          >
                            Aprobar
                          </button>
                          <button
                            type="button"
                            disabled={busyId === vehicle.id}
                            onClick={() => {
                              const reason = window.prompt(
                                `Motivo de rechazo para ${vehicle.plate_or_serial}:`,
                                "Documentación incompleta o ilegible",
                              );
                              if (reason !== null) {
                                void run(vehicle.id, () =>
                                  reviewFleetVehicleFromPanelAction(vehicle.id, "reject", reason),
                                );
                              }
                            }}
                            className="rounded-xl bg-red-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-red-700 disabled:opacity-50"
                          >
                            Rechazar
                          </button>
                        </>
                      )}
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
                          {vehicle.is_available ? "Suspender" : "Activar"}
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={busyId === vehicle.id}
                        onClick={() => {
                          if (isEditing) {
                            setEditingVehicleId(null);
                          } else {
                            setEditingVehicleId(vehicle.id);
                            setVehicleDraft({
                              brand_model: vehicle.brand_model,
                              color: vehicle.color,
                              capacity: vehicle.capacity,
                            });
                          }
                        }}
                        className="rounded-xl border border-ink/15 px-3 py-1.5 text-xs font-bold text-ink hover:bg-ink/5 disabled:opacity-50"
                      >
                        {isEditing ? "Cancelar" : "Editar"}
                      </button>
                      <button
                        type="button"
                        disabled={busyId === vehicle.id}
                        onClick={() => {
                          if (window.confirm(`¿Eliminar el vehículo ${vehicle.plate_or_serial}?`)) {
                            void run(vehicle.id, () => deleteFleetVehicleAction(vehicle.id));
                          }
                        }}
                        className="rounded-xl border border-red-200 px-3 py-1.5 text-xs font-bold text-red-600 hover:bg-red-50 disabled:opacity-50"
                      >
                        Eliminar
                      </button>
                    </div>
                  </div>

                  {isEditing && (
                    <div className="mt-4 grid gap-3 border-t border-ink/10 pt-4 sm:grid-cols-4">
                      <input
                        type="text"
                        value={vehicleDraft.brand_model}
                        onChange={(e) => setVehicleDraft((d) => ({ ...d, brand_model: e.target.value }))}
                        placeholder="Marca / modelo"
                        className="rounded-xl border border-ink/15 px-3 py-2 text-sm"
                      />
                      <input
                        type="text"
                        value={vehicleDraft.color}
                        onChange={(e) => setVehicleDraft((d) => ({ ...d, color: e.target.value }))}
                        placeholder="Color"
                        className="rounded-xl border border-ink/15 px-3 py-2 text-sm"
                      />
                      <input
                        type="number"
                        min={1}
                        max={maxCap}
                        value={vehicleDraft.capacity}
                        onChange={(e) =>
                          setVehicleDraft((d) => ({ ...d, capacity: Number(e.target.value) || 1 }))
                        }
                        className="rounded-xl border border-ink/15 px-3 py-2 text-sm"
                      />
                      <button
                        type="button"
                        disabled={busyId === vehicle.id}
                        onClick={async () => {
                          const ok = await run(vehicle.id, () =>
                            updateFleetVehicleAction(vehicle.id, vehicleDraft),
                          );
                          if (ok) setEditingVehicleId(null);
                        }}
                        className="rounded-xl bg-teal px-4 py-2 text-xs font-bold text-white hover:opacity-90 disabled:opacity-50"
                      >
                        Guardar cambios
                      </button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
          <FleetVehicleForm companyId={company.id} />
        </SurfaceCard>

        <SurfaceCard className="rounded-3xl p-6">
          <h2 className="mb-4 text-xl font-bold text-ink">Conductores ({drivers.length})</h2>
          <ul className="mb-6 space-y-3">
            {drivers.map((driver) => {
              const isEditing = editingDriverId === driver.id;
              const isSuspended = driver.status === "suspended" || driver.status === "inactive";
              const canToggleStatus = driver.status === "active" || isSuspended;
              return (
                <li key={driver.id} className="rounded-2xl border border-ink/8 bg-white p-4">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <p className="font-bold text-ink">{driver.full_name}{driver.document_id ? ` · CC ${driver.document_id}` : ""}</p>
                      <p className="text-xs text-ink/55">
                        {driver.phone} · {driver.email}{driver.address ? ` · ${driver.address}` : ""} · {DRIVER_STATUS_LABEL[driver.status] ?? driver.status}
                      </p>
                      {driver.document_keys.length > 0 && (
              <div className="mt-2 space-y-1.5">
                <p className="text-[11px] font-medium text-teal">
                  Docs ({driver.document_keys.length}/5): {driver.document_keys.join(", ")}
                </p>
                <AdminDocumentViewer documents={toViewerDocuments(driver.documents)} />
              </div>
            )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {canApproveLegal && driver.status === "pending_approval" && (
                        <>
                          <button
                            type="button"
                            disabled={busyId === driver.id}
                            onClick={() =>
                              run(driver.id, () =>
                                reviewFleetDriverFromPanelAction(driver.id, "approve"),
                              )
                            }
                            className="rounded-xl bg-teal px-3 py-1.5 text-xs font-bold text-white hover:opacity-90 disabled:opacity-50"
                          >
                            Aprobar
                          </button>
                          <button
                            type="button"
                            disabled={busyId === driver.id}
                            onClick={() => {
                              const reason = window.prompt(
                                `Motivo de rechazo para ${driver.full_name}:`,
                                "Documentación incompleta o vencida",
                              );
                              if (reason !== null) {
                                void run(driver.id, () =>
                                  reviewFleetDriverFromPanelAction(driver.id, "reject", reason),
                                );
                              }
                            }}
                            className="rounded-xl bg-red-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-red-700 disabled:opacity-50"
                          >
                            Rechazar
                          </button>
                        </>
                      )}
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
                      {canToggleStatus && (
                        <button
                          type="button"
                          disabled={busyId === driver.id}
                          onClick={() =>
                            run(driver.id, () =>
                              toggleFleetDriverStatusAction(driver.id, !isSuspended),
                            )
                          }
                          className="rounded-xl border border-amber-500 px-3 py-1.5 text-xs font-bold text-amber-700 hover:bg-amber-50 disabled:opacity-50"
                        >
                          {isSuspended ? "Reactivar" : "Suspender"}
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={busyId === driver.id}
                        onClick={() => {
                          if (isEditing) {
                            setEditingDriverId(null);
                          } else {
                            setEditingDriverId(driver.id);
                            setDriverDraft({ full_name: driver.full_name, phone: driver.phone, address: driver.address ?? "" });
                          }
                        }}
                        className="rounded-xl border border-ink/15 px-3 py-1.5 text-xs font-bold text-ink hover:bg-ink/5 disabled:opacity-50"
                      >
                        {isEditing ? "Cancelar" : "Editar"}
                      </button>
                      <button
                        type="button"
                        disabled={busyId === driver.id}
                        onClick={() => {
                          if (window.confirm(`¿Eliminar a ${driver.full_name} de tu flota?`)) {
                            void run(driver.id, () => deleteFleetDriverAction(driver.id));
                          }
                        }}
                        className="rounded-xl border border-red-200 px-3 py-1.5 text-xs font-bold text-red-600 hover:bg-red-50 disabled:opacity-50"
                      >
                        Eliminar
                      </button>
                    </div>
                  </div>

                  {isEditing && (
                    <div className="mt-4 grid gap-3 border-t border-ink/10 pt-4 sm:grid-cols-4">
                      <input
                        type="text"
                        value={driverDraft.full_name}
                        onChange={(e) => setDriverDraft((d) => ({ ...d, full_name: e.target.value }))}
                        placeholder="Nombre completo"
                        className="rounded-xl border border-ink/15 px-3 py-2 text-sm"
                      />
                      <input
                        type="text"
                        value={driverDraft.phone}
                        onChange={(e) => setDriverDraft((d) => ({ ...d, phone: e.target.value }))}
                        placeholder="Teléfono"
                        className="rounded-xl border border-ink/15 px-3 py-2 text-sm"
                      />
                      <input
                        type="text"
                        value={driverDraft.address}
                        onChange={(e) => setDriverDraft((d) => ({ ...d, address: e.target.value }))}
                        placeholder="Dirección"
                        className="rounded-xl border border-ink/15 px-3 py-2 text-sm"
                      />
                      <button
                        type="button"
                        disabled={busyId === driver.id}
                        onClick={async () => {
                          const ok = await run(driver.id, () =>
                            updateFleetDriverAction(driver.id, driverDraft),
                          );
                          if (ok) setEditingDriverId(null);
                        }}
                        className="rounded-xl bg-teal px-4 py-2 text-xs font-bold text-white hover:opacity-90 disabled:opacity-50"
                      >
                        Guardar cambios
                      </button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
          <FleetDriverForm companyId={company.id} />
        </SurfaceCard>

        <SurfaceCard className="rounded-3xl p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-xl font-bold text-ink">
                Carreras y recorridos de hoy ({todayRides.length})
              </h2>
              <p className="text-xs text-ink/55">
                Actividad diaria de los conductores y vehículos vinculados a tu empresa.
              </p>
            </div>
            <p className="text-sm font-extrabold text-teal">
              Total hoy: {cop.format(todayRides.reduce((sum, r) => sum + r.final_price, 0))}
            </p>
          </div>
          {todayRides.length === 0 ? (
            <p className="text-sm text-ink/50">
              Aún no hay carreras registradas hoy para tus vehículos.
            </p>
          ) : (
            <ul className="space-y-3">
              {todayRides.map((ride) => (
                <li
                  key={ride.id}
                  className="flex flex-col gap-2 rounded-2xl border border-ink/8 bg-white p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <p className="font-bold text-ink">
                      {ride.origin} → {ride.destination}
                    </p>
                    <p className="text-xs text-ink/55">
                      {ride.driver_name} · {ride.vehicle_label} ·{" "}
                      {new Date(ride.created_at).toLocaleTimeString("es-CO", {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="rounded-full bg-sand px-3 py-1 text-xs font-bold text-ink">
                      {ride.status}
                    </span>
                    <span className="font-extrabold text-teal">{cop.format(ride.final_price)}</span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </SurfaceCard>
      </div>
    </main>
  );
}
