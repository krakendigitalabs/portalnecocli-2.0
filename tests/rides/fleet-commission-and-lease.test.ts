import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getServerAuthSession: vi.fn(),
  sendEmail: vi.fn(async () => ({ success: true })),
}));

vi.mock("@/lib/auth/server", () => ({ getServerAuthSession: mocks.getServerAuthSession }));
vi.mock("@/lib/email/resend", () => ({ sendEmail: mocks.sendEmail }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/security/rate-limit", () => ({
  isRateLimited: async () => false,
  rateLimitPolicies: { rideCreation: { name: "ride-creation", limit: 5, window: "10 m" } },
}));
vi.mock("@/lib/firebase/admin", () => ({
  hasFirebaseAdminConfig: () => true,
  getFirebaseAdminApp: () => ({}),
}));

type Doc = Record<string, unknown>;
type Ref = { path: string };
const store = new Map<string, Doc>();
let autoId = 0;

class Increment {
  constructor(readonly n: number) {}
}

class ArrayUnion {
  constructor(readonly values: unknown[]) {}
}

function snapshot(path: string) {
  return { exists: store.has(path), id: path.split("/")[1], data: () => store.get(path) };
}

function applyUpdate(path: string, data: Doc) {
  const current = { ...store.get(path) };
  for (const [key, value] of Object.entries(data)) {
    if (value instanceof Increment) {
      current[key] = Number(current[key] ?? 0) + value.n;
    } else if (value instanceof ArrayUnion) {
      current[key] = Array.from(new Set([...(Array.isArray(current[key]) ? current[key] : []), ...value.values]));
    } else {
      current[key] = value;
    }
  }
  store.set(path, current);
}

function docRef(path: string) {
  return {
    path,
    id: path.split("/")[1],
    get: async () => snapshot(path),
    set: async (data: Doc, options?: { merge?: boolean }) =>
      void (options?.merge ? applyUpdate(path, data) : store.set(path, data)),
    update: async (data: Doc) => applyUpdate(path, data),
  };
}

vi.mock("firebase-admin/firestore", () => ({
  FieldValue: {
    increment: (n: number) => new Increment(n),
    arrayUnion: (...values: unknown[]) => new ArrayUnion(values),
  },
  getFirestore: () => ({
    collection: (name: string) => ({
      doc: (id?: string) => docRef(`${name}/${id ?? `auto${++autoId}`}`),
    }),
    runTransaction: async (fn: (t: unknown) => Promise<unknown>) =>
      fn({
        get: async (ref: Ref) => snapshot(ref.path),
        update: (ref: Ref, data: Doc) => applyUpdate(ref.path, data),
        set: (ref: Ref, data: Doc) => void store.set(ref.path, data),
        create: (ref: Ref, data: Doc) => {
          if (store.has(ref.path)) throw new Error("already exists");
          store.set(ref.path, data);
        },
      }),
  }),
}));

import { updateDriverStatusAction } from "@/app/actions/drivers";
import { acceptRideAction, completeRideAction } from "@/lib/rides/ride-actions";

function signIn(uid: string, roles: string[]) {
  mocks.getServerAuthSession.mockResolvedValue({ user: { uid, roles }, claims: {} });
}

const baseRide = {
  status: "OPEN",
  client_uid: "client-1",
  client_name: "Turista",
  origin: "Centro",
  destination: "Mirador",
  final_price: 6600,
  base_price: 6600,
  portal_commission: 660,
  driver_net: 5940,
  vehicle_type_requested: "motocarro",
};

function seedFleet(companyBalance: number) {
  store.set("transport_companies/co-1", {
    legal_name: "Flota SAS",
    owner_uid: "owner-1",
    status: "active",
    wallet_balance: companyBalance,
  });
  store.set("vehicles/v-1", {
    verification_status: "approved",
    is_available: true,
    brand_model: "Bajaj RE",
    color: "Verde",
    plate_or_serial: "ABC12D",
    category: "motocarro",
  });
  store.set("drivers/fleet-1", {
    full_name: "Pedro Flota",
    status: "active",
    availability: "online",
    affiliation_type: "company_driver",
    company_id: "co-1",
    company_name: "Flota SAS",
    assigned_vehicle_id: "v-1",
    vehicle_type: "motocarro",
    vehicle_types: ["motocarro"],
    wallet_balance: 50,
  });
}

function seedIndependent(balance: number) {
  store.set("drivers/ind-1", {
    full_name: "Ana Independiente",
    status: "active",
    availability: "online",
    vehicle_type: "motocarro",
    vehicle_types: ["motocarro"],
    wallet_balance: balance,
  });
}

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  store.set("rides/r1", { ...baseRide });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.clearAllMocks();
  store.clear();
  autoId = 0;
});

describe("acceptRideAction · flota vs independiente", () => {
  it("fleet driver: validates the company wallet and stores the mutual-visibility snapshot", async () => {
    seedFleet(10_000);
    signIn("fleet-1", ["driver"]);

    const res = await acceptRideAction("r1");

    expect(res.success).toBe(true);
    const ride = store.get("rides/r1");
    expect(ride).toMatchObject({
      status: "ACCEPTED",
      driver_id: "fleet-1",
      company_id: "co-1",
      company_name: "Flota SAS",
      vehicle_plate: "ABC12D",
      vehicle_color: "Verde",
    });
    expect(ride?.lease_accepted_by_driver_at).toBeTruthy();
  });

  it("blocks a fleet driver when the Billetera Maestra cannot cover the commission", async () => {
    seedFleet(100);
    store.set("drivers/fleet-1", { ...store.get("drivers/fleet-1"), wallet_balance: 999_999 });
    signIn("fleet-1", ["driver"]);

    const res = await acceptRideAction("r1");

    expect(res.success).toBe(false);
    expect(res.error).toMatch(/Billetera Maestra/);
    expect(store.get("rides/r1")?.status).toBe("OPEN");
  });

  it("blocks a fleet driver whose assigned vehicle is not approved", async () => {
    seedFleet(10_000);
    store.set("vehicles/v-1", { ...store.get("vehicles/v-1"), verification_status: "pending" });
    signIn("fleet-1", ["driver"]);

    const res = await acceptRideAction("r1");

    expect(res.success).toBe(false);
    expect(store.get("rides/r1")?.status).toBe("OPEN");
  });

  it("independent driver: keeps validating the personal wallet", async () => {
    seedIndependent(100);
    signIn("ind-1", ["driver"]);

    const res = await acceptRideAction("r1");

    expect(res.success).toBe(false);
    expect(res.error).toMatch(/Saldo insuficiente/);
  });
});

describe("completeRideAction · 10% atómico + contrato", () => {
  it("fleet: deducts 10% from the company wallet, leaves the driver wallet untouched and seals the lease", async () => {
    seedFleet(10_000);
    store.set("rides/r1", {
      ...baseRide,
      status: "IN_PROGRESS",
      driver_id: "fleet-1",
      driver_name: "Pedro Flota",
      company_id: "co-1",
      company_name: "Flota SAS",
      vehicle_plate: "ABC12D",
      vehicle_category: "motocarro",
      lease_accepted_by_driver_at: "2026-06-01T15:00:00.000Z",
    });
    signIn("fleet-1", ["driver"]);

    const res = await completeRideAction("r1");

    expect(res.success).toBe(true);
    expect(store.get("transport_companies/co-1")?.wallet_balance).toBe(9_340);
    expect(store.get("drivers/fleet-1")?.wallet_balance).toBe(50);
    expect(store.get("rides/r1")?.status).toBe("COMPLETED");

    const tx = [...store.entries()].find(([k]) => k.startsWith("wallet_transactions/"))?.[1];
    expect(tx).toMatchObject({
      company_id: "co-1",
      driver_id: "fleet-1",
      ride_id: "r1",
      commission_rate: 0.1,
      commission_amount: 660,
      gross_amount: 6600,
      net_amount: 5940,
    });

    expect(store.get("lease_contracts/r1")).toMatchObject({
      ride_id: "r1",
      lessor_type: "company",
      lessor_id: "co-1",
      lessor_name: "Flota SAS",
      vehicle_plate_or_serial: "ABC12D",
      agreed_fare: 6600,
      commission_rate: 0.1,
      company_owner_uid: "owner-1",
      driver_id: "fleet-1",
    });
  });

  it("independent: deducts 10% from the driver wallet and seals an independent lease", async () => {
    seedIndependent(5_000);
    store.set("rides/r1", {
      ...baseRide,
      status: "IN_PROGRESS",
      driver_id: "ind-1",
      driver_name: "Ana Independiente",
    });
    signIn("ind-1", ["driver"]);

    const res = await completeRideAction("r1");

    expect(res.success).toBe(true);
    expect(store.get("drivers/ind-1")?.wallet_balance).toBe(4_340);
    expect(store.get("lease_contracts/r1")).toMatchObject({ lessor_type: "independent" });
  });

  it("rolls back nothing when the company wallet is insufficient", async () => {
    seedFleet(100);
    store.set("rides/r1", {
      ...baseRide,
      status: "IN_PROGRESS",
      driver_id: "fleet-1",
      company_id: "co-1",
    });
    signIn("fleet-1", ["driver"]);

    const res = await completeRideAction("r1");

    expect(res.success).toBe(false);
    expect(store.get("rides/r1")?.status).toBe("IN_PROGRESS");
    expect(store.has("lease_contracts/r1")).toBe(false);
    expect(store.get("transport_companies/co-1")?.wallet_balance).toBe(100);
  });
});

describe("updateDriverStatusAction · conductor de flota", () => {
  it("rejects activating a fleet driver without an approved assigned vehicle", async () => {
    seedFleet(10_000);
    store.set("drivers/fleet-1", {
      ...store.get("drivers/fleet-1"),
      status: "pending",
      assigned_vehicle_id: undefined,
    });
    signIn("admin-1", ["admin"]);

    const res = await updateDriverStatusAction("fleet-1", "active");

    expect(res.success).toBe(false);
    expect(store.get("drivers/fleet-1")?.status).toBe("pending");
  });

  it("activates a fleet driver once the vehicle is approved", async () => {
    seedFleet(10_000);
    store.set("drivers/fleet-1", { ...store.get("drivers/fleet-1"), status: "pending" });
    signIn("admin-1", ["admin"]);

    const res = await updateDriverStatusAction("fleet-1", "active");

    expect(res.success).toBe(true);
    expect(store.get("drivers/fleet-1")?.status).toBe("active");
    expect(store.get("users/fleet-1")?.roles).toContain("driver");
  });
});
