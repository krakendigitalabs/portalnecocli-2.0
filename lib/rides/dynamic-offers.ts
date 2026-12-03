import { TARIFF_RULES_2026 } from "@/data/tariffs-2026";
import { lookupTariff } from "@/lib/rides/tariff-lookup";
import { estimateFareByDistance } from "@/lib/rides/ride-service";
import { toCategoryId } from "@/types/mobility";
import type { VehicleType } from "@/types/driver";

export type RideCoords = { lat: number; lng: number };
export type DemandLevel = "low" | "normal" | "high";
export type FareBand = "Diurna" | "Nocturna" | "Hora pico";

export type CoverageMunicipality = {
  name: "Necoclí" | "Arboletes" | "Turbo" | "Apartadó";
  center: RideCoords;
  radiusKm: number;
  color: string;
};

export const URABA_COVERAGE: CoverageMunicipality[] = [
  { name: "Necoclí", center: { lat: 8.4239, lng: -76.7828 }, radiusKm: 18, color: "#0f766e" },
  { name: "Arboletes", center: { lat: 8.8493, lng: -76.4287 }, radiusKm: 15, color: "#2563eb" },
  { name: "Turbo", center: { lat: 8.0926, lng: -76.7282 }, radiusKm: 20, color: "#d97706" },
  { name: "Apartadó", center: { lat: 7.8829, lng: -76.6254 }, radiusKm: 18, color: "#9333ea" },
];

export function distanceBetweenCoords(a: RideCoords, b: RideCoords): number {
  const radius = 6371;
  const lat = ((b.lat - a.lat) * Math.PI) / 180;
  const lng = ((b.lng - a.lng) * Math.PI) / 180;
  const value =
    Math.sin(lat / 2) ** 2 +
    Math.cos((a.lat * Math.PI) / 180) *
      Math.cos((b.lat * Math.PI) / 180) *
      Math.sin(lng / 2) ** 2;
  return radius * 2 * Math.atan2(Math.sqrt(value), Math.sqrt(1 - value));
}

export function getNearestMunicipality(coords: RideCoords): CoverageMunicipality {
  return URABA_COVERAGE.reduce((nearest, area) =>
    distanceBetweenCoords(coords, area.center) < distanceBetweenCoords(coords, nearest.center)
      ? area
      : nearest,
  );
}

export function isWithinCoverage(lat: number, lng: number): boolean {
  return URABA_COVERAGE.some(
    (area) => distanceBetweenCoords({ lat, lng }, area.center) <= area.radiusKm,
  );
}

export function getFareBand(now = new Date()): FareBand {
  const hour = Number(
    new Intl.DateTimeFormat("es-CO", {
      timeZone: "America/Bogota",
      hour: "2-digit",
      hourCycle: "h23",
    }).format(now),
  );
  const minutes = hour * 60 + now.getMinutes();
  if (
    (minutes >= 7 * 60 && minutes < 9 * 60) ||
    (minutes >= 12 * 60 && minutes < 14 * 60) ||
    (minutes >= 17 * 60 + 30 && minutes < 20 * 60)
  ) {
    return "Hora pico";
  }
  return hour >= 6 && hour < 20 ? "Diurna" : "Nocturna";
}

export type DynamicOffer = {
  id: string;
  label: string;
  vehicleType: VehicleType;
  etaMinutes: number;
  suggestedFare: number;
  minOffer: number;
  maxOffer: number;
  fareBand: FareBand;
  demandLevel: DemandLevel;
  municipality: string;
  intermunicipal: boolean;
};

function roundToHundred(value: number): number {
  return Math.max(100, Math.round(value / 100) * 100);
}

function demandMultiplier(level: DemandLevel): number {
  return level === "high" ? 1.2 : level === "low" ? 0.92 : 1;
}

function baseForOffer(
  vehicleType: VehicleType,
  destination: string,
  distanceKm: number,
  intermunicipal: boolean,
): number {
  const category = toCategoryId(vehicleType);
  const officialVehicle = category === "moto" ? "moto" : category === "motocarro" ? "motocarro" : "taxi";
  const official = intermunicipal ? lookupTariff(destination, officialVehicle) : null;
  return official?.tariff?.price ?? estimateFareByDistance(distanceKm, vehicleType);
}

function isNecocliUrbanRoute(origin: RideCoords, destination: RideCoords, distanceKm: number): boolean {
  const necocli = URABA_COVERAGE[0];
  return (
    distanceKm <= 8 &&
    distanceBetweenCoords(origin, necocli.center) <= 8 &&
    distanceBetweenCoords(destination, necocli.center) <= 8
  );
}

function getNecocliUrbanFare(vehicleType: VehicleType, fareBand: FareBand): number {
  switch (toCategoryId(vehicleType)) {
    case "moto":
      return fareBand === "Nocturna"
        ? TARIFF_RULES_2026.moto.urbanNightCop
        : TARIFF_RULES_2026.moto.urbanBaseCop;
    case "motocarro":
      return TARIFF_RULES_2026.motocarro.urbanBaseCop;
    default:
      return TARIFF_RULES_2026.taxi.urbanBaseCop;
  }
}

export function calculateDynamicOffers(input: {
  origin: RideCoords;
  destination: RideCoords;
  distanceKm: number;
  now?: Date;
  demandLevel?: DemandLevel;
  destinationName?: string;
}): DynamicOffer[] {
  const fareBand = getFareBand(input.now);
  const demandLevel = input.demandLevel ?? "normal";
  const intermunicipal = input.distanceKm >= 18;
  const timeMultiplier = fareBand === "Nocturna" ? 1.25 : fareBand === "Hora pico" ? 1.12 : 1;
  const demand = demandMultiplier(demandLevel);
  const municipality = getNearestMunicipality(input.destination).name;
  const destinationName = input.destinationName ?? municipality;
  const urbanNecocli = isNecocliUrbanRoute(input.origin, input.destination, input.distanceKm);
  const definitions: Array<{
    id: string;
    label: string;
    vehicleType: VehicleType;
    speed: number;
    factor: number;
    intermunicipal: boolean;
  }> = [
    { id: "moto", label: "Moto Taxi", vehicleType: "moto", speed: 28, factor: 0.9, intermunicipal: false },
    { id: "motocarro", label: "Motocarro Económico", vehicleType: "motocarro", speed: 24, factor: 1, intermunicipal: false },
    { id: "carro", label: "Carro / Más seguro", vehicleType: "carro_particular", speed: 30, factor: 1.45, intermunicipal: false },
    { id: "intermunicipal", label: "Intermunicipal", vehicleType: "carro_turismo", speed: 38, factor: 1.7, intermunicipal: true },
  ];

  return definitions
    .map((definition) => {
      const base = urbanNecocli
        ? getNecocliUrbanFare(definition.vehicleType, fareBand)
        : baseForOffer(
            definition.vehicleType,
            destinationName,
            input.distanceKm,
            definition.intermunicipal && intermunicipal,
          );
      const suggestedFare = urbanNecocli
        ? base
        : roundToHundred(base * definition.factor * timeMultiplier * demand);
      const minOffer = roundToHundred(suggestedFare * 0.9);
      const maxOffer = roundToHundred(suggestedFare * 1.1);
      return {
        id: definition.id,
        label: definition.label,
        vehicleType: definition.vehicleType,
        etaMinutes: Math.max(3, Math.ceil(input.distanceKm / definition.speed * 60) + 4),
        suggestedFare,
        minOffer,
        maxOffer,
        fareBand,
        demandLevel,
        municipality,
        intermunicipal: definition.intermunicipal && intermunicipal,
      };
    })
    .sort((a, b) => a.suggestedFare - b.suggestedFare);
}
