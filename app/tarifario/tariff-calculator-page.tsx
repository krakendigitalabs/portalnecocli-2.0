"use client";

import { useMemo, useState } from "react";
import { Bike, CarFront, Search, Truck } from "lucide-react";
import {
  ALL_OFFICIAL_TARIFFS_2026,
  type OfficialTariffEntry,
  type OfficialTariffVehicle,
} from "@/data/tariffs-2026";

const TABS: {
  id: OfficialTariffVehicle;
  label: string;
  icon: typeof Truck;
  description: string;
}[] = [
  {
    id: "motocarro",
    label: "Motocarro",
    icon: Truck,
    description: "Tarifa oficial diurna. De 20:00 a 05:00 aplica x2.",
  },
  {
    id: "moto",
    label: "Moto Taxi",
    icon: Bike,
    description: "Urbana diurna $3.000 y urbana nocturna fija $4.000.",
  },
  {
    id: "taxi",
    label: "Taxi Amarillo",
    icon: CarFront,
    description: "Rutas urbanas, rurales e intermunicipales.",
  },
];

function matches(entry: OfficialTariffEntry, query: string): boolean {
  const normalizedQuery = query
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
  return [entry.zone, entry.origin, entry.destination, ...(entry.aliases ?? [])].some((value) =>
    value
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .includes(normalizedQuery),
  );
}

export function TariffCalculatorPage() {
  const [activeTab, setActiveTab] = useState<OfficialTariffVehicle>("motocarro");
  const [query, setQuery] = useState("");

  const entries = useMemo(
    () =>
      ALL_OFFICIAL_TARIFFS_2026[activeTab].filter((entry) =>
        matches(entry, query.trim()),
      ),
    [activeTab, query],
  );

  return (
    <main className="min-h-screen bg-sand/20 px-4 py-10 sm:px-6">
      <div className="mx-auto max-w-6xl">
        <header className="mb-8">
          <p className="mb-2 text-sm font-semibold uppercase tracking-[0.2em] text-teal">
            Tarifario oficial 2026
          </p>
          <h1 className="text-3xl font-bold text-ink sm:text-4xl">Movilidad en Necoclí</h1>
          <p className="mt-3 max-w-2xl text-ink/65">
            Consulta en vivo las tarifas oficiales de Motocarro, Moto Taxi y Taxi Amarillo.
          </p>
        </header>

        <div className="mb-6 flex flex-wrap gap-2 rounded-2xl border border-ink/10 bg-white p-2 shadow-sm">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                type="button"
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold transition ${
                  active ? "bg-teal text-white shadow-sm" : "text-ink/65 hover:bg-sand/40"
                }`}
                aria-pressed={active}
              >
                <Icon size={18} strokeWidth={1.8} />
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="mb-6 flex items-center gap-3 rounded-2xl border border-ink/10 bg-white px-4 py-3 shadow-sm">
          <Search size={20} className="shrink-0 text-ink/45" />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Busca por destino, zona o alias"
            className="w-full bg-transparent text-ink outline-none placeholder:text-ink/40"
            aria-label="Buscar tarifa"
          />
        </div>

        <p className="mb-4 text-sm text-ink/60">
          {TABS.find((tab) => tab.id === activeTab)?.description} · {entries.length} resultados
        </p>

        <TariffTable entries={entries} />
      </div>
    </main>
  );
}

function TariffTable({ entries }: { entries: OfficialTariffEntry[] }) {
  if (entries.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-ink/20 bg-white p-10 text-center text-ink/60">
        No encontramos ese destino en el catálogo oficial. Solicita una cotización manual.
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-ink/10 bg-white shadow-sm">
      <div className="grid grid-cols-[1fr_auto] gap-4 border-b border-ink/10 bg-sand/20 px-5 py-3 text-xs font-semibold uppercase tracking-wide text-ink/55">
        <span>Destino y ruta</span>
        <span>Precio COP</span>
      </div>
      <div className="divide-y divide-ink/10">
        {entries.map((entry) => (
          <div
            key={`${entry.vehicle}-${entry.zone}-${entry.origin}-${entry.destination}`}
            className="grid grid-cols-[1fr_auto] gap-4 px-5 py-4"
          >
            <div>
              <p className="font-semibold text-ink">{entry.destination}</p>
              <p className="text-sm text-ink/55">
                {entry.origin} · {entry.zone}
              </p>
            </div>
            <p className="self-center font-bold text-teal">
              ${entry.priceCop.toLocaleString("es-CO")}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}
