import { describe, expect, it } from "vitest";
import { lookupTariff } from "@/lib/rides/tariff-lookup";
import { calculateRidePricing, resolveBaseFare } from "@/lib/rides/ride-service";

describe("tarifarios oficiales 2026", () => {
  it("duplica Motocarro entre 20:00 y 05:00", () => {
    const fare = resolveBaseFare({ destination: "Mirador", vehicleType: "motocarro" });
    expect(fare.basePrice).toBe(7700);
    expect(calculateRidePricing(fare.basePrice, true, "motocarro").final_price).toBe(15400);
  });

  it("mantiene Moto Taxi urbana en $3.000 de día y $4.000 de noche", () => {
    const fare = resolveBaseFare({ destination: "Urbana", vehicleType: "moto" });
    expect(fare.basePrice).toBe(3000);
    expect(calculateRidePricing(fare.basePrice, false, "moto", true).final_price).toBe(3000);
    expect(calculateRidePricing(fare.basePrice, true, "moto", true).final_price).toBe(4000);
  });

  it("resuelve Taxi Amarillo a Aeropuerto Carepa en $240.000", () => {
    expect(resolveBaseFare({ destination: "Aeropuerto Carepa", vehicleType: "carro_turismo" })).toEqual({
      basePrice: 240000,
      routeKey: "rutas_intermunicipales",
    });
  });

  it("no genera falsos positivos ni fallback ciego", () => {
    expect(lookupTariff("Centro Nuevo", "motocarro").matched).toBe(false);
    expect(resolveBaseFare({ destination: "Destino inventado", vehicleType: "motocarro" })).toEqual({
      basePrice: 6600,
      routeKey: "cotizacion_manual",
    });
  });
});
