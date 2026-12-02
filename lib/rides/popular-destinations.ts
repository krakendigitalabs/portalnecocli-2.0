import { resolveBaseFare } from "@/lib/rides/ride-service";
import type { VehicleCategoryId } from "@/types/mobility";

export interface PopularDestination {
  id: string;
  label: string;
  hint: string;
}

/** Destinos populares; el `id` coincide con el tarifario oficial (`tariff-lookup`). */
export const POPULAR_DESTINATIONS: readonly PopularDestination[] = [
  { id: "casco urbano", label: "Casco urbano", hint: "Dentro del pueblo" },
  { id: "mirador", label: "Mirador", hint: "Vía San Sebastián" },
  { id: "aeropuerto", label: "Aeropuerto", hint: "Vía Mellito" },
  { id: "neco bote", label: "Neco Bote", hint: "Vía San Sebastián" },
  { id: "mellito", label: "Mellito", hint: "Vía Mellito" },
];

/** Tarifa diurna estimada de un destino popular para una categoría. */
export function estimateDestinationFare(destinationId: string, category: VehicleCategoryId) {
  return resolveBaseFare({ destination: destinationId, vehicleType: category }).basePrice;
}
