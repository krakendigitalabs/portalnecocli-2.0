import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  buildCommissionTransaction,
  calculateRidePricing,
  estimateFareByDistance,
  isNightRate,
  MAX_RIDE_BASE_PRICE,
  MIN_RIDE_BASE_PRICE,
  resolveBaseFare,
  validateBasePriceBounds,
  validateDriverCanAccept,
} from "@/lib/rides/ride-service";
import { lookupMotocarroTariff } from "@/lib/rides/tariff-lookup";
import type { DriverProfile } from "@/types/driver";
import type { Ride } from "@/types/ride";

function makeDriver(overrides: Partial<DriverProfile> = {}): DriverProfile {
  return {
    id: "driver-1",
    user_id: "driver-1",
    full_name: "Conductor Uno",
    phone: "3001234567",
    whatsapp: "3001234567",
    vehicle_type: "motocarro",
    vehicle_plate: "ABC123",
    status: "active",
    availability: "online",
    wallet_balance: 10000,
    total_rides_completed: 0,
    average_rating: 5,
    created_at: "2026-01-01T00:00:00.000Z",
    updated_at: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

function makeRide(overrides: Partial<Ride> = {}): Ride {
  return {
    id: "ride-1",
    origin: "Centro",
    destination: "Mirador",
    ...calculateRidePricing(6600, false),
    client_name: "Cliente",
    client_phone: "3001234567",
    status: "OPEN",
    source: "web_form",
    created_at: "2026-01-01T00:00:00.000Z",
    passenger_count: 1,
    vehicle_type_requested: "motocarro",
    ...overrides,
  };
}

describe("isNightRate (hora de Bogotá, UTC-5)", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it.each([
    ["2026-06-01T15:00:00Z", false], // 10:00
    ["2026-06-02T01:00:00Z", true], // 20:00 empieza la tarifa nocturna
    ["2026-06-01T00:59:00Z", false], // 19:59
    ["2026-06-01T09:59:00Z", true], // 04:59
    ["2026-06-01T10:00:00Z", false], // 05:00 termina la tarifa nocturna
  ])("%s -> %s", (iso, expected) => {
    vi.setSystemTime(new Date(iso));
    expect(isNightRate()).toBe(expected);
  });
});

describe("calculateRidePricing", () => {
  it("applies a 10% commission on the daytime fare", () => {
    expect(calculateRidePricing(6600, false)).toEqual({
      base_price: 6600,
      is_night_rate: false,
      final_price: 6600,
      portal_commission: 660,
      driver_net: 5940,
    });
  });

  it("doubles the fare at night and keeps the 10% commission exact", () => {
    expect(calculateRidePricing(6600, true)).toEqual({
      base_price: 6600,
      is_night_rate: true,
      final_price: 13200,
      portal_commission: 1320,
      driver_net: 11880,
    });
  });

  it("commission plus driver net always equals the final price", () => {
    for (const base of [6600, 7700, 11050, 13333, 99999]) {
      const p = calculateRidePricing(base, false);
      expect(p.portal_commission + p.driver_net).toBe(p.final_price);
    }
  });
});

describe("tariff lookup", () => {
  it("finds known destinations ignoring case and accents", () => {
    expect(lookupMotocarroTariff("MIRADOR")).toMatchObject({ price: 7700 });
    expect(lookupMotocarroTariff("Casco Urbano")).toMatchObject({ price: 6600, route: "urbano" });
  });

  it("returns null for unknown destinations", () => {
    expect(lookupMotocarroTariff("zzzz inexistente 12345")).toBeNull();
  });
});

describe("server-side fare resolution", () => {
  it("uses the tariff table for named destinations", () => {
    expect(resolveBaseFare({ destination: "mirador" })).toEqual({
      basePrice: 7700,
      routeKey: "via_san_sebastian",
    });
  });

  it("falls back to the minimum urban fare for unknown destinations", () => {
    expect(resolveBaseFare({ destination: "zzzz inexistente 12345" })).toEqual({
      basePrice: MIN_RIDE_BASE_PRICE,
      routeKey: "urbano",
    });
  });

  it("prefers distance by coordinates and clamps to the maximum", () => {
    const near = resolveBaseFare({
      destination: "x",
      originCoords: { lat: 8.4239, lng: -76.7828 },
      destinationCoords: { lat: 8.4249, lng: -76.7828 },
    });
    expect(near).toEqual({ basePrice: MIN_RIDE_BASE_PRICE, routeKey: "distancia_gps" });
    expect(estimateFareByDistance(100000)).toBe(MAX_RIDE_BASE_PRICE);
  });

  it("validates fare bounds", () => {
    expect(validateBasePriceBounds(MIN_RIDE_BASE_PRICE)).toBeNull();
    expect(validateBasePriceBounds(MAX_RIDE_BASE_PRICE)).toBeNull();
    expect(validateBasePriceBounds(MIN_RIDE_BASE_PRICE - 1)).not.toBeNull();
    expect(validateBasePriceBounds(MAX_RIDE_BASE_PRICE + 1)).not.toBeNull();
    expect(validateBasePriceBounds(Number.NaN)).not.toBeNull();
  });
});

describe("validateDriverCanAccept", () => {
  it("allows an active driver with enough balance and matching vehicle", () => {
    expect(validateDriverCanAccept(makeDriver(), makeRide())).toBeNull();
  });

  it("rejects insufficient balance", () => {
    expect(validateDriverCanAccept(makeDriver({ wallet_balance: 100 }), makeRide())).toMatch(
      /Saldo insuficiente/,
    );
  });

  it("accepts a balance exactly equal to the commission", () => {
    expect(validateDriverCanAccept(makeDriver({ wallet_balance: 660 }), makeRide())).toBeNull();
  });

  it("rejects inactive, rejected and pending drivers", () => {
    for (const status of ["pending_approval", "suspended", "inactive", "rejected"] as const) {
      expect(validateDriverCanAccept(makeDriver({ status }), makeRide())).toMatch(/no está activa/);
    }
  });

  it("rejects a driver already on a ride and rides that are not OPEN", () => {
    expect(validateDriverCanAccept(makeDriver({ availability: "on_ride" }), makeRide())).toMatch(
      /carrera activa/,
    );
    expect(validateDriverCanAccept(makeDriver(), makeRide({ status: "ACCEPTED" }))).toMatch(
      /ya fue tomada/,
    );
  });

  it("rejects a vehicle type mismatch", () => {
    expect(
      validateDriverCanAccept(
        makeDriver({ vehicle_type: "mototaxi" }),
        makeRide({ vehicle_type_requested: "motocarro" }),
      ),
    ).toMatch(/no coincide/);
  });

  it("accepts extended vehicle categories", () => {
    expect(
      validateDriverCanAccept(
        makeDriver({ vehicle_type: "mototaxi", vehicle_types: ["mototaxi", "motocarro"] }),
        makeRide({ vehicle_type_requested: "motocarro" }),
      ),
    ).toBeNull();
  });
});

describe("buildCommissionTransaction", () => {
  it("records a negative commission with the resulting balance", () => {
    const tx = buildCommissionTransaction("driver-1", makeRide(), 9340);
    expect(tx).toMatchObject({ type: "commission", amount: -660, balance_after: 9340 });
  });
});
