import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getServerAuthSession: vi.fn(),
  isRateLimited: vi.fn(async () => false),
}));

vi.mock("@/lib/auth/server", () => ({ getServerAuthSession: mocks.getServerAuthSession }));

vi.mock("@/lib/firebase/admin", () => ({
  hasFirebaseAdminConfig: () => true,
  getFirebaseAdminApp: () => ({}),
}));

vi.mock("@/lib/security/rate-limit", () => ({
  isRateLimited: mocks.isRateLimited,
  rateLimitPolicies: { rideCreation: { name: "ride-creation", limit: 5, window: "10 m" } },
}));

type Doc = Record<string, unknown>;
type Ref = { path: string };
const store = new Map<string, Doc>();
let autoId = 0;

function snapshot(path: string) {
  return { exists: store.has(path), id: path.split("/")[1], data: () => store.get(path) };
}

function docRef(path: string) {
  return {
    path,
    id: path.split("/")[1],
    get: async () => snapshot(path),
    set: async (data: Doc) => void store.set(path, data),
  };
}

function makeQuery(collectionName: string, filters: Array<{ field: string; op: string; value: unknown }> = []) {
  return {
    where: (field: string, op: string, value: unknown) =>
      makeQuery(collectionName, [...filters, { field, op, value }]),
    get: async () => {
      const docs = [...store.entries()]
        .filter(([path]) => path.startsWith(`${collectionName}/`))
        .filter(([, data]) =>
          filters.every((f) => {
            const val = data[f.field];
            if (f.op === "==") return val === f.value;
            if (f.op === "in" && Array.isArray(f.value)) return f.value.includes(val);
            return true;
          }),
        )
        .map(([path, data]) => ({
          id: path.split("/")[1],
          ref: docRef(path),
          data: () => data,
        }));
      return { empty: docs.length === 0, docs };
    },
  };
}

vi.mock("firebase-admin/firestore", () => ({
  FieldValue: { increment: (n: number) => n },
  getFirestore: () => ({
    collection: (name: string) => ({
      doc: (id?: string) => docRef(`${name}/${id ?? `auto${++autoId}`}`),
      where: (field: string, op: string, value: unknown) =>
        makeQuery(name, [{ field, op, value }]),
    }),
    runTransaction: async (
      fn: (t: {
        get: (ref: Ref) => Promise<ReturnType<typeof snapshot>>;
        update: (ref: Ref, data: Doc) => void;
      }) => Promise<unknown>,
    ) =>
      fn({
        get: async (ref) => snapshot(ref.path),
        update: (ref, data) => void store.set(ref.path, { ...store.get(ref.path), ...data }),
      }),
  }),
}));

import { createRideAction } from "@/lib/rides/ride-actions";
import { cancelRideAction, updateRideFareAction } from "@/lib/rides/ride-operations";

type Role = "customer" | "driver" | "admin" | "super_admin";

function signIn(uid: string, roles: Role[] = ["customer"]) {
  mocks.getServerAuthSession.mockResolvedValue({ user: { uid, roles }, claims: {} });
}

function seedRide(overrides: Doc = {}) {
  store.set("rides/r1", {
    status: "ACCEPTED",
    client_uid: "client-1",
    driver_id: "driver-1",
    base_price: 6600,
    is_night_rate: false,
    ...overrides,
  });
}

const validInput = {
  origin: "Centro de Necoclí",
  destination: "Mirador",
  vehicleType: "motocarro" as const,
  clientName: "Turista",
  clientPhone: "300 123 4567",
  passengerCount: 2,
  source: "web_form" as const,
  leaseAccepted: true,
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-06-01T15:00:00Z")); // 10:00 Bogotá, tarifa diurna
  store.set("drivers/driver-1", { availability: "on_ride" });
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.clearAllMocks();
  mocks.isRateLimited.mockResolvedValue(false);
  store.clear();
  autoId = 0;
});

describe("createRideAction", () => {
  it("rejects requests without a session", async () => {
    mocks.getServerAuthSession.mockResolvedValue(null);

    const res = await createRideAction(validInput);

    expect(res.success).toBe(false);
    expect([...store.keys()].some((k) => k.startsWith("rides/"))).toBe(false);
  });

  it("uses the session uid and recalculates the fare ignoring client-supplied values", async () => {
    signIn("client-1");
    const tampered = { ...validInput, clientUid: "victim", estimatedFare: 1 };

    const res = await createRideAction(tampered);

    expect(res.success).toBe(true);
    if (!res.success) return;
    expect(store.get(`rides/${res.id}`)).toMatchObject({
      client_uid: "client-1",
      client_phone: "3001234567",
      status: "OPEN",
      base_price: 7700,
      final_price: 7700,
      portal_commission: 770,
      driver_net: 6930,
      vehicle_type_requested: "motocarro",
      lease_contract_type: "arrendamiento_con_conductor",
      lease_accepted_by_client_at: "2026-06-01T15:00:00.000Z",
    });
  });

  it("rejects web requests without accepting the digital contract", async () => {
    signIn("client-1");

    for (const leaseAccepted of [false, undefined]) {
      const res = await createRideAction({ ...validInput, leaseAccepted });
      expect(res.success).toBe(false);
    }
    expect([...store.keys()].some((k) => k.startsWith("rides/"))).toBe(false);
  });

  it("prices each category on the server and stores the rental contract type", async () => {
    signIn("client-1");

    const bike = await createRideAction({
      ...validInput,
      vehicleType: "bicicleta",
      passengerCount: 1,
      rentalHours: 3,
    });
    expect(bike.success).toBe(true);
    if (!bike.success) return;
    expect(store.get(`rides/${bike.id}`)).toMatchObject({
      base_price: 24000,
      final_price: 24000,
      portal_commission: 2400,
      lease_contract_type: "alquiler_vehiculo",
      rental_hours: 3,
    });

    signIn("client-2");
    const car = await createRideAction({ ...validInput, vehicleType: "carro_particular" });
    expect(car.success).toBe(true);
    if (!car.success) return;
    expect(store.get(`rides/${car.id}`)?.base_price).toBe(27900);
  });

  it("rejects more passengers than the category capacity", async () => {
    signIn("client-1");

    const res = await createRideAction({ ...validInput, vehicleType: "moto", passengerCount: 5 });
    expect(res.success).toBe(false);
  });

  it("rejects invalid payloads (vehicle type, passengers, lengths, phone)", async () => {
    signIn("client-1");
    const bad = [
      { ...validInput, vehicleType: "helicoptero" },
      { ...validInput, passengerCount: 99 },
      { ...validInput, destination: "x".repeat(500) },
      { ...validInput, notes: "n".repeat(501) },
      { ...validInput, clientPhone: "12" },
      { ...validInput, source: "walk_in" },
    ];

    for (const input of bad) {
      const res = await createRideAction(input as unknown as typeof validInput);
      expect(res.success).toBe(false);
    }
    expect([...store.keys()].some((k) => k.startsWith("rides/"))).toBe(false);
  });

  it("applies the per-user rate limit", async () => {
    signIn("client-1");
    mocks.isRateLimited.mockResolvedValue(true);

    const res = await createRideAction(validInput);

    expect(res.success).toBe(false);
    expect(mocks.isRateLimited).toHaveBeenCalledWith("client-1", expect.anything());
  });
});

describe("updateRideFareAction", () => {
  it("rejects requests without a session", async () => {
    mocks.getServerAuthSession.mockResolvedValue(null);
    seedRide();

    expect((await updateRideFareAction("r1", 9000)).success).toBe(false);
    expect(store.get("rides/r1")?.base_price).toBe(6600);
  });

  it("rejects a driver that is not assigned to the ride", async () => {
    signIn("driver-2", ["driver"]);
    seedRide();

    expect((await updateRideFareAction("r1", 9000)).success).toBe(false);
    expect(store.get("rides/r1")?.base_price).toBe(6600);
  });

  it("rejects the customer", async () => {
    signIn("client-1");
    seedRide();

    expect((await updateRideFareAction("r1", 9000)).success).toBe(false);
  });

  it("lets the assigned driver update the fare and recomputes commission and net", async () => {
    signIn("driver-1", ["driver"]);
    seedRide();

    expect(await updateRideFareAction("r1", 10000)).toEqual({ success: true });
    expect(store.get("rides/r1")).toMatchObject({
      base_price: 10000,
      final_price: 10000,
      portal_commission: 1000,
      driver_net: 9000,
    });
  });

  it("keeps the night multiplier decided at creation", async () => {
    signIn("driver-1", ["driver"]);
    seedRide({ is_night_rate: true });

    await updateRideFareAction("r1", 10000);

    expect(store.get("rides/r1")).toMatchObject({ final_price: 20000, portal_commission: 2000 });
  });

  it("lets admins update and enforces fare bounds and ride state", async () => {
    signIn("admin-1", ["admin"]);
    seedRide();

    expect((await updateRideFareAction("r1", 100)).success).toBe(false);
    expect((await updateRideFareAction("r1", 9_999_999)).success).toBe(false);
    expect((await updateRideFareAction("r1", 9000)).success).toBe(true);

    seedRide({ status: "OPEN" });
    expect((await updateRideFareAction("r1", 9000)).success).toBe(false);
  });
});

describe("cancelRideAction", () => {
  it("rejects requests without a session", async () => {
    mocks.getServerAuthSession.mockResolvedValue(null);
    seedRide();

    expect((await cancelRideAction("r1", "motivo")).success).toBe(false);
    expect(store.get("rides/r1")?.status).toBe("ACCEPTED");
  });

  it("rejects users unrelated to the ride", async () => {
    signIn("stranger");
    seedRide();

    expect((await cancelRideAction("r1", "motivo")).success).toBe(false);
    expect(store.get("rides/r1")?.status).toBe("ACCEPTED");
  });

  it("derives cancelled_by=customer for the owner and frees the driver", async () => {
    signIn("client-1");
    seedRide();

    expect(await cancelRideAction("r1", "cambié de plan")).toEqual({ success: true });
    expect(store.get("rides/r1")).toMatchObject({ status: "CANCELLED", cancelled_by: "customer" });
    expect(store.get("drivers/driver-1")?.availability).toBe("online");
  });

  it("derives cancelled_by=driver for the assigned driver", async () => {
    signIn("driver-1", ["driver"]);
    seedRide({ status: "IN_PROGRESS" });

    expect((await cancelRideAction("r1", "falla mecánica")).success).toBe(true);
    expect(store.get("rides/r1")?.cancelled_by).toBe("driver");
  });

  it("derives cancelled_by=admin for admins", async () => {
    signIn("admin-1", ["super_admin"]);
    seedRide();

    expect((await cancelRideAction("r1", "soporte")).success).toBe(true);
    expect(store.get("rides/r1")?.cancelled_by).toBe("admin");
  });

  it("does not let the customer cancel a ride already in progress or finished", async () => {
    signIn("client-1");
    seedRide({ status: "IN_PROGRESS" });
    expect((await cancelRideAction("r1", "motivo")).success).toBe(false);

    seedRide({ status: "COMPLETED" });
    expect((await cancelRideAction("r1", "motivo")).success).toBe(false);
  });

  it("requires a reason", async () => {
    signIn("client-1");
    seedRide();

    expect((await cancelRideAction("r1", "  ")).success).toBe(false);
  });
});
