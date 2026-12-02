"use client";

import { BadgeCheck, FileText, MessageCircle, Phone, ShieldCheck, X } from "lucide-react";
import { useState } from "react";
import type { Ride } from "@/types/ride";

function buildWhatsAppUrl(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  const normalized = digits.length === 10 && !digits.startsWith("57") ? `57${digits}` : digits;
  return `https://wa.me/${normalized}`;
}

function initials(name?: string): string {
  return (
    (name ?? "")
      .split(" ")
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase())
      .join("") || "?"
  );
}

function formatDate(iso?: string): string {
  if (!iso) return "Pendiente";
  return new Date(iso).toLocaleString("es-CO", { dateStyle: "medium", timeStyle: "short" });
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4 border-b border-ink/5 py-2 text-sm">
      <dt className="text-ink/50">{label}</dt>
      <dd className="text-right font-semibold text-ink">{value}</dd>
    </div>
  );
}

function LeaseContractModal({ ride, onClose }: { ride: Ride; onClose: () => void }) {
  const isCompany = Boolean(ride.company_id);
  const contractType =
    ride.lease_contract_type === "alquiler_vehiculo"
      ? "Alquiler de vehículo"
      : "Arrendamiento con conductor";
  const fare = ride.final_price ?? ride.base_price ?? 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="lease-title"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-4 sm:items-center"
    >
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-3xl bg-white p-6 shadow-xl">
        <div className="mb-4 flex items-start justify-between">
          <h3 id="lease-title" className="text-lg font-black text-ink">
            Contrato Digital · {contractType}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar contrato"
            className="rounded-full p-1 hover:bg-ink/5"
          >
            <X aria-hidden="true" className="h-5 w-5" />
          </button>
        </div>
        <dl>
          <Row
            label="Arrendador"
            value={
              isCompany
                ? `${ride.company_name ?? "Empresa"} (empresa)`
                : `${ride.driver_name ?? "Conductor"} (independiente)`
            }
          />
          <Row label="Arrendatario" value={ride.client_name} />
          <Row label="Categoría" value={ride.vehicle_category ?? ride.vehicle_type_requested} />
          <Row label="Placa / serial" value={ride.vehicle_plate ?? "Pendiente"} />
          <Row label="Origen" value={ride.origin.split(" - GPS: ")[0]} />
          <Row label="Destino" value={ride.destination.split(" - GPS: ")[0]} />
          <Row label="Tarifa acordada" value={`$${fare.toLocaleString("es-CO")} COP`} />
          <Row label="Aceptado por el cliente" value={formatDate(ride.lease_accepted_by_client_at ?? ride.created_at)} />
          <Row label="Aceptado por el conductor" value={formatDate(ride.lease_accepted_by_driver_at)} />
        </dl>
        <p className="mt-4 rounded-2xl bg-sand/40 p-3 text-xs text-ink/60">
          Portal Necoclí actúa únicamente como intermediario tecnológico (Kraken Digital Labs). La
          prestación del servicio es responsabilidad del arrendador. Este contrato se sella de forma
          inmutable al completar la carrera.
        </p>
        <button
          type="button"
          onClick={onClose}
          className="mt-4 w-full rounded-xl bg-ink py-2 text-sm font-bold text-white"
        >
          Cerrar
        </button>
      </div>
    </div>
  );
}

export function RideDriverCard({ ride }: { ride: Ride }) {
  const [showContract, setShowContract] = useState(false);
  const vehicleLine = [ride.vehicle_model, ride.vehicle_color].filter(Boolean).join(" · ");

  return (
    <div className="rounded-2xl border border-ink/10 bg-white p-4">
      <div className="flex items-center gap-3">
        {ride.driver_photo_url ? (
          // biome-ignore lint/performance/noImgElement: foto externa de perfil
          <img
            src={ride.driver_photo_url}
            alt={`Foto de ${ride.driver_name ?? "conductor"}`}
            className="h-14 w-14 rounded-full object-cover"
          />
        ) : (
          <div
            aria-hidden="true"
            className="flex h-14 w-14 items-center justify-center rounded-full bg-teal/10 text-lg font-black text-teal"
          >
            {initials(ride.driver_name)}
          </div>
        )}
        <div>
          <p className="text-lg font-bold text-ink">{ride.driver_name ?? "Por confirmar"}</p>
          <p className="text-xs text-ink/60">
            {ride.driver_rating ? `${ride.driver_rating.toFixed(1)} ★` : "Sin calificación"} ·{" "}
            {ride.driver_total_trips ?? 0} viajes
          </p>
        </div>
      </div>

      <p className="mt-3 inline-flex items-center gap-1 rounded-full bg-teal/10 px-3 py-1 text-xs font-bold text-teal">
        {ride.company_id ? (
          <BadgeCheck aria-hidden="true" className="h-4 w-4" />
        ) : (
          <ShieldCheck aria-hidden="true" className="h-4 w-4" />
        )}
        {ride.company_id
          ? `Empresa Verificada: ${ride.company_name ?? ""}`
          : "Independiente Verificado"}
      </p>

      <dl className="mt-3 text-sm">
        <Row label="Categoría" value={ride.vehicle_category ?? ride.vehicle_type_requested} />
        {vehicleLine && <Row label="Vehículo" value={vehicleLine} />}
        <Row label="Placa" value={ride.vehicle_plate ?? "Pendiente"} />
      </dl>

      {ride.vehicle_photo_url && (
        // biome-ignore lint/performance/noImgElement: foto externa del vehículo
        <img
          src={ride.vehicle_photo_url}
          alt="Foto del vehículo"
          className="mt-3 h-32 w-full rounded-xl object-cover"
        />
      )}

      {ride.driver_phone && ride.status !== "COMPLETED" && (
        <div className="mt-4 grid gap-2">
          <a
            href={`tel:${ride.driver_phone}`}
            className="flex items-center justify-center gap-2 rounded-xl border-2 border-teal bg-white py-2 text-xs font-bold text-teal hover:bg-teal/10"
          >
            <Phone aria-hidden="true" className="h-4 w-4" /> Llamar: {ride.driver_phone}
          </a>
          <a
            href={buildWhatsAppUrl(ride.driver_phone)}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-center gap-2 rounded-xl bg-teal py-2 text-xs font-bold text-white hover:bg-teal/90"
          >
            <MessageCircle aria-hidden="true" className="h-4 w-4" /> WhatsApp
          </a>
        </div>
      )}

      <button
        type="button"
        onClick={() => setShowContract(true)}
        className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-ink/15 py-2 text-xs font-bold text-ink hover:bg-ink/5"
      >
        <FileText aria-hidden="true" className="h-4 w-4" /> Ver Contrato Digital
      </button>

      {showContract && <LeaseContractModal ride={ride} onClose={() => setShowContract(false)} />}
    </div>
  );
}
