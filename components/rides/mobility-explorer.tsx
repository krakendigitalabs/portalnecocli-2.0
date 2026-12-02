"use client";

import { Bike, Bus, Car, CarTaxiFront, type LucideIcon, MapPin, Truck, Zap } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { estimateDestinationFare, POPULAR_DESTINATIONS } from "@/lib/rides/popular-destinations";
import {
  VEHICLE_CATEGORIES,
  VEHICLE_CATEGORY_IDS,
  VEHICLE_GROUP_LABELS,
  type VehicleCategoryId,
  type VehicleGroup,
} from "@/types/mobility";

const CATEGORY_ICONS: Record<VehicleCategoryId, LucideIcon> = {
  motocarro: Truck,
  moto: Bike,
  carro_particular: Car,
  carro_turismo: CarTaxiFront,
  bus: Bus,
  bicicleta: Bike,
  patineta_electrica: Zap,
};

const GROUPS: VehicleGroup[] = ["traslados", "micromovilidad"];

function formatCop(value: number) {
  return `$${value.toLocaleString("es-CO")}`;
}

export function MobilityExplorer() {
  const [selected, setSelected] = useState<VehicleCategoryId>("motocarro");
  const [destination, setDestination] = useState(POPULAR_DESTINATIONS[0].id);
  const category = VEHICLE_CATEGORIES[selected];
  const isRental = category.group === "micromovilidad";
  const href = isRental
    ? `/customer/pedir?vehicle=${selected}`
    : `/customer/pedir?vehicle=${selected}&dest=${encodeURIComponent(destination)}`;

  return (
    <div className="space-y-8">
      {GROUPS.map((group) => (
        <fieldset key={group} className="space-y-3">
          <legend className="mb-3 text-xs font-bold uppercase tracking-widest text-ink/50">
            {VEHICLE_GROUP_LABELS[group]}
          </legend>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {VEHICLE_CATEGORY_IDS.filter((id) => VEHICLE_CATEGORIES[id].group === group).map(
              (id) => {
                const item = VEHICLE_CATEGORIES[id];
                const Icon = CATEGORY_ICONS[id];
                const active = id === selected;
                return (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setSelected(id)}
                    className={`flex min-h-[110px] flex-col items-start gap-2 rounded-2xl border p-4 text-left transition-all ${
                      active
                        ? "border-teal bg-teal/10 shadow-md"
                        : "border-ink/10 bg-white hover:border-teal/40"
                    }`}
                  >
                    <Icon aria-hidden="true" className="h-6 w-6 text-teal" />
                    <span className="text-sm font-bold text-ink">{item.label}</span>
                    <span className="text-[11px] text-ink/50">
                      {item.group === "traslados"
                        ? `Hasta ${item.suggestedCapacity} pasajeros`
                        : `Desde ${formatCop(item.baseFare)}/hora`}
                    </span>
                  </button>
                );
              },
            )}
          </div>
        </fieldset>
      ))}

      <div className="rounded-3xl border border-ink/5 bg-white p-6 shadow-sm">
        <p className="text-sm text-ink/60">{category.description}</p>

        {!isRental && (
          <div className="mt-5">
            <p className="mb-3 text-xs font-bold uppercase tracking-widest text-ink/50">
              Destinos populares
            </p>
            <ul className="space-y-2">
              {POPULAR_DESTINATIONS.map((item) => {
                const active = item.id === destination;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      aria-pressed={active}
                      onClick={() => setDestination(item.id)}
                      className={`flex w-full items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-left transition-all ${
                        active ? "border-teal bg-teal/5" : "border-ink/10 hover:border-teal/40"
                      }`}
                    >
                      <span className="flex items-center gap-3">
                        <MapPin aria-hidden="true" className="h-4 w-4 text-green" />
                        <span>
                          <span className="block text-sm font-bold text-ink">{item.label}</span>
                          <span className="block text-[11px] text-ink/50">{item.hint}</span>
                        </span>
                      </span>
                      <span className="text-sm font-black text-ink">
                        {formatCop(estimateDestinationFare(item.id, selected))}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
            <p className="mt-3 text-[11px] text-ink/50">
              Tarifa diurna estimada. De 8 pm a 5 am aplica tarifa nocturna (x2).
            </p>
          </div>
        )}

        <Link
          href={href}
          className="mt-6 inline-flex w-full items-center justify-center rounded-full bg-green px-6 py-4 text-sm font-bold text-white transition-colors hover:bg-green/90"
        >
          Pedir {category.label}
        </Link>
      </div>
    </div>
  );
}
