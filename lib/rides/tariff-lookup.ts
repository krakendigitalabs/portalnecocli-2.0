import {
  ALL_OFFICIAL_TARIFFS_2026,
  type OfficialTariffEntry,
  type OfficialTariffVehicle,
} from "@/data/tariffs-2026";

export interface TariffEntry {
  destination: string;
  route: string;
  price: number;
  aliases: string[];
  vehicle: OfficialTariffVehicle;
  isUrban: boolean;
}

export interface TariffLookupResult {
  matched: boolean;
  tariff: TariffEntry | null;
}

export function normalizeTariffText(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .replace(/^(centro\s+(a|al)|vereda|via)\s+/, "")
    .trim();
}

function toTariffEntry(entry: OfficialTariffEntry): TariffEntry {
  const normalizedZone = entry.zone
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return {
    destination: entry.destination,
    route:
      normalizedZone === "casco urbano"
        ? "urbano"
        : normalizedZone.replace(/\s+/g, "_"),
    price: entry.priceCop,
    aliases: entry.aliases ?? [],
    vehicle: entry.vehicle,
    isUrban: entry.isUrban ?? false,
  };
}

function lookupOfficialEntry(
  destination: string,
  vehicle: OfficialTariffVehicle,
): TariffLookupResult {
  const query = normalizeTariffText(destination);
  const entry = ALL_OFFICIAL_TARIFFS_2026[vehicle].find((candidate) => {
    const names = [candidate.destination, ...(candidate.aliases ?? [])];
    return names.some((name) => normalizeTariffText(name) === query);
  });

  return entry
    ? { matched: true, tariff: toTariffEntry(entry) }
    : { matched: false, tariff: null };
}

export function lookupTariff(
  destination: string,
  vehicle: OfficialTariffVehicle,
): TariffLookupResult {
  return lookupOfficialEntry(destination, vehicle);
}

/** Compatibilidad con los consumidores históricos que consultan motocarro. */
export function lookupMotocarroTariff(destination: string): TariffEntry | null {
  return lookupOfficialEntry(destination, "motocarro").tariff;
}

export function getTariffsByRoute(routeKey: string): TariffEntry[] {
  return getAllTariffs().filter((tariff) => tariff.route === routeKey);
}

export function getAvailableRoutes(): string[] {
  return [...new Set(getAllTariffs().map((tariff) => tariff.route))];
}

export function getAllTariffs(): TariffEntry[] {
  return ALL_OFFICIAL_TARIFFS_2026.motocarro.map(toTariffEntry);
}
