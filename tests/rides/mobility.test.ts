import { describe, expect, it } from "vitest";
import {
  fleetVehicleSchema,
  leaseContractSchema,
  transportCompanySchema,
} from "@/lib/validations/mobility.schema";
import { createRideInputSchema } from "@/lib/validations/ride.schema";
import {
  calculateRidePricing,
  estimateFareByDistance,
  estimateRentalFare,
  resolveBaseFare,
  validateBasePriceBounds,
  validateDriverCanAccept,
} from "@/lib/rides/ride-service";
import { VEHICLE_TYPES } from "@/types/driver";
import {
  getVehicleCategory,
  toCategoryId,
  VEHICLE_CATEGORIES,
  VEHICLE_CATEGORY_IDS,
} from "@/types/mobility";
import type { DriverProfile } from "@/types/driver";
import type { Ride } from "@/types/ride";

const iso = "2026-06-01T15:00:00.000Z";
const doc = {
  storagePath: "mobility-docs/companies/u1/doc-1",
  resourceType: "raw" as const,
  format: "pdf",
};

describe("VEHICLE_CATEGORIES", () => {
  it("declares the 7 operational categories with consistent data", () => {
    expect(VEHICLE_CATEGORY_IDS).toHaveLength(7);
    for (const id of VEHICLE_CATEGORY_IDS) {
      const c = VEHICLE_CATEGORIES[id];
      expect(c.id).toBe(id);
      expect(c.baseFare).toBeGreaterThanOrEqual(3000);
      expect(c.suggestedCapacity).toBeGreaterThan(0);
      expect(c.contractModel).toBe(
        c.group === "micromovilidad" ? "alquiler_vehiculo" : "arrendamiento_con_conductor",
      );
    }
    expect(VEHICLE_CATEGORIES.bicicleta.requiresLicense).toBe(false);
    expect(VEHICLE_CATEGORIES.bus.requiresTechInspection).toBe(true);
  });

  it("keeps legacy vehicle types valid and mapped", () => {
    for (const legacy of ["mototaxi", "taxi", "lancha"] as const) {
      expect(VEHICLE_TYPES).toContain(legacy);
    }
    expect(toCategoryId("mototaxi")).toBe("moto");
    expect(toCategoryId("lancha")).toBeNull();
    expect(getVehicleCategory("lancha").id).toBe("motocarro");
  });
});

describe("category pricing", () => {
  it("keeps the official motocarro tariff and scales other categories", () => {
    expect(resolveBaseFare({ destination: "mirador" }).basePrice).toBe(7700);
    expect(resolveBaseFare({ destination: "mirador", vehicleType: "bus" }).basePrice).toBe(
      65900,
    );
  });

  it("prices rentals per hour and caps hours", () => {
    expect(estimateRentalFare("bicicleta", 1)).toBe(8000);
    expect(estimateRentalFare("bicicleta", 3)).toBe(24000);
    expect(estimateRentalFare("patineta_electrica", 999)).toBe(12000 + 11 * 12000);
    expect(resolveBaseFare({ destination: "x", vehicleType: "bicicleta", rentalHours: 2 })).toEqual({
      basePrice: 16000,
      routeKey: "alquiler_por_hora",
    });
  });

  it("uses per-km rates by category and keeps the 10% commission", () => {
    expect(estimateFareByDistance(3, "carro_particular")).toBe(25000);
    expect(estimateFareByDistance(5, "carro_particular")).toBe(33000);
    expect(calculateRidePricing(25000, true)).toMatchObject({
      final_price: 50000,
      portal_commission: 5000,
    });
  });

  it("enforces per-category minimum fares", () => {
    expect(validateBasePriceBounds(7000, "bicicleta")).not.toBeNull();
    expect(validateBasePriceBounds(8000, "bicicleta")).toBeNull();
    expect(validateBasePriceBounds(7000)).toBeNull();
  });
});

describe("vehicle matching", () => {
  const driver = {
    id: "d1",
    status: "active",
    availability: "online",
    wallet_balance: 50000,
    vehicle_type: "mototaxi",
  } as DriverProfile;
  const ride = (type: Ride["vehicle_type_requested"]) =>
    ({
      status: "OPEN",
      portal_commission: 600,
      vehicle_type_requested: type,
    }) as Ride;

  it("treats mototaxi and moto as the same category", () => {
    expect(validateDriverCanAccept(driver, ride("moto"))).toBeNull();
    expect(validateDriverCanAccept(driver, ride("bus"))).toMatch(/no coincide/);
  });
});

describe("mobility schemas", () => {
  const company = {
    id: "c1",
    owner_uid: "u1",
    legal_name: "Transportes Necoclí SAS",
    nit: "900123456-7",
    representative_name: "Ana Pérez",
    phone: "300 123 4567",
    email: "Info@Empresa.com",
    status: "pending_approval",
    documents: { rut: doc, chamber_of_commerce: doc, rep_id: doc },
    wallet_balance: 0,
    accepted_terms_at: iso,
    created_at: iso,
    updated_at: iso,
  };

  const vehicle = {
    id: "v1",
    owner_type: "company",
    company_id: "c1",
    category: "bus",
    brand_model: "Chevrolet NPR",
    color: "Blanco",
    plate_or_serial: "abc123",
    capacity: 30,
    photo: doc,
    documents: {},
    verification_status: "pending",
    is_available: true,
  };

  it("validates and normalizes a transport company", () => {
    const parsed = transportCompanySchema.parse(company);
    expect(parsed.email).toBe("info@empresa.com");
    expect(parsed.phone).toBe("3001234567");
    expect(transportCompanySchema.safeParse({ ...company, nit: "abc" }).success).toBe(false);
    expect(
      transportCompanySchema.safeParse({
        ...company,
        documents: {
          ...company.documents,
          rut: { ...doc, storagePath: "mobility-docs/companies/u1/../secret" },
        },
      }).success,
    ).toBe(false);
  });

  it("validates fleet vehicles and their ownership", () => {
    expect(fleetVehicleSchema.parse(vehicle).plate_or_serial).toBe("ABC123");
    expect(fleetVehicleSchema.safeParse({ ...vehicle, company_id: undefined }).success).toBe(false);
    expect(
      fleetVehicleSchema.safeParse({ ...vehicle, owner_type: "independent" }).success,
    ).toBe(false);
    expect(fleetVehicleSchema.safeParse({ ...vehicle, category: "lancha" }).success).toBe(false);
  });

  it("validates lease contracts with the 10% commission", () => {
    const contract = {
      ride_id: "r1",
      contract_type: "arrendamiento_con_conductor",
      lessor_type: "independent",
      lessor_name: "Juan",
      lessor_id: "d1",
      lessee_uid: "u1",
      lessee_name: "Turista",
      vehicle_category: "motocarro",
      vehicle_plate_or_serial: "ABC123",
      agreed_fare: 7700,
      commission_rate: 0.1,
      accepted_by_client_at: iso,
    };
    expect(leaseContractSchema.safeParse(contract).success).toBe(true);
    expect(leaseContractSchema.safeParse({ ...contract, commission_rate: 0.2 }).success).toBe(
      false,
    );
  });

  it("requires contract acceptance for web ride requests only", () => {
    const base = {
      origin: "Centro",
      destination: "Mirador",
      vehicleType: "motocarro",
      clientName: "Turista",
      clientPhone: "3001234567",
      passengerCount: 1,
    };
    expect(createRideInputSchema.safeParse({ ...base, source: "web_form" }).success).toBe(false);
    expect(
      createRideInputSchema.safeParse({ ...base, source: "web_form", leaseAccepted: true }).success,
    ).toBe(true);
    expect(createRideInputSchema.safeParse({ ...base, source: "chatbot" }).success).toBe(true);
  });
});
