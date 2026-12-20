import type { Firestore } from "firebase-admin/firestore";
import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getServerAuthSession: vi.fn(),
  hasConfig: vi.fn(() => true),
  runTransaction: vi.fn(),
  getUserByEmail: vi.fn(),
  createUser: vi.fn(),
  generateSignInWithEmailLink: vi.fn(async () => "https://portalnecocli.com/login-link"),
  duplicate: { owner: false, nit: false },
}));

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/auth/server", () => ({ getServerAuthSession: mocks.getServerAuthSession }));
vi.mock("@/lib/firebase/admin", () => ({
  hasFirebaseAdminConfig: mocks.hasConfig,
  getFirebaseAdminApp: () => ({}),
  getFirebaseAdminAuth: () => ({
    getUserByEmail: mocks.getUserByEmail,
    createUser: mocks.createUser,
    generateSignInWithEmailLink: mocks.generateSignInWithEmailLink,
    getUser: vi.fn(async (uid: string) => ({ uid, customClaims: {} })),
    setCustomUserClaims: vi.fn(async () => {}),
  }),
}));
vi.mock("firebase-admin/firestore", () => ({
  FieldValue: { delete: () => null, arrayUnion: (...args: unknown[]) => args },
  getFirestore: () => ({
    collection: (name: string) => ({
      doc: (id = "company-1") => ({
        id,
        path: `${name}/${id}`,
        set: vi.fn(async () => {}),
        get: async () => ({
          exists: true,
          id,
          data: () => ({ owner_uid: UID, status: "active", legal_name: "Transportes del Golfo SAS" }),
        }),
      }),
      where: (field: string) => ({
        where: () => ({ limit: () => ({ get: async () => ({ empty: true }) }) }),
        limit: () => ({ field }),
      }),
    }),
    runTransaction: mocks.runTransaction,
  }),
}));

import { POST } from "@/app/api/fleet/companies/register/route";
import { linkFleetDriverAction } from "@/lib/fleet/fleet-actions";
import {
  canManageCompany,
  canToggleAvailability,
  validateDriverAssignment,
  validateManualTopup,
  validateVehicleDocuments,
} from "@/lib/fleet/fleet-service";
import { applyManualTopup } from "@/lib/fleet/wallet-topup";

const UID = "owner-1";
const doc = (name: string, uid = UID) => ({
  storagePath: `mobility-docs/companies/${uid}/${name}`,
  resourceType: "image" as const,
  format: "jpg",
});

const companyBody = (uid = UID) => ({
  legal_name: "Transportes del Golfo SAS",
  nit: "900123456-7",
  representative_name: "Ana Pérez",
  phone: "3001234567",
  email: "ana@example.com",
  documents: {
    rut: doc("rut", uid),
    chamber_of_commerce: doc("chamber", uid),
    rep_id: doc("rep", uid),
  },
  accepted_terms_at: true,
});

function request(body: unknown) {
  return new Request("http://localhost/api/fleet/companies/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("POST /api/fleet/companies/register", () => {
  afterEach(() => {
    vi.clearAllMocks();
    mocks.duplicate.owner = false;
    mocks.duplicate.nit = false;
  });

  function useTransaction() {
    const created: unknown[] = [];
    mocks.runTransaction.mockImplementation(
      async (fn: (t: unknown) => Promise<unknown>) =>
        fn({
          get: async (query: { field: string }) => ({
            empty: !(query.field === "owner_uid" ? mocks.duplicate.owner : mocks.duplicate.nit),
          }),
          create: (_ref: unknown, data: unknown) => created.push(data),
        }),
    );
    return created;
  }

  it("rechaza sin sesión (401)", async () => {
    mocks.getServerAuthSession.mockResolvedValue(null);
    expect((await POST(request(companyBody()))).status).toBe(401);
  });

  it("rechaza rutas fuera de mobility-docs/companies/{uid}/ (400)", async () => {
    mocks.getServerAuthSession.mockResolvedValue({ user: { uid: UID, roles: ["customer"] } });
    const response = await POST(request(companyBody("otro-usuario")));
    expect(response.status).toBe(400);
  });

  it("crea la empresa pendiente con saldo 0", async () => {
    mocks.getServerAuthSession.mockResolvedValue({ user: { uid: UID, roles: ["customer"] } });
    const created = useTransaction();
    const response = await POST(request(companyBody()));
    expect(response.status).toBe(200);
    expect(created[0]).toMatchObject({
      owner_uid: UID,
      nit: "9001234567",
      status: "pending_approval",
      wallet_balance: 0,
    });
  });

  it("responde 409 si el NIT o el dueño ya existen", async () => {
    mocks.getServerAuthSession.mockResolvedValue({ user: { uid: UID, roles: ["customer"] } });
    const created = useTransaction();

    mocks.duplicate.nit = true;
    expect((await POST(request(companyBody()))).status).toBe(409);

    mocks.duplicate.nit = false;
    mocks.duplicate.owner = true;
    expect((await POST(request(companyBody()))).status).toBe(409);
    expect(created).toHaveLength(0);
  });
});

describe("reglas de flota", () => {
  it("canManageCompany rechaza a un usuario ajeno y acepta dueño o admin", () => {
    const company = { owner_uid: UID };
    expect(canManageCompany(company, "intruso", ["customer"])).toBe(false);
    expect(canManageCompany(company, UID, ["customer"])).toBe(true);
    expect(canManageCompany(company, "x", ["admin"])).toBe(true);
  });

  it("valida documentos según la categoría", () => {
    const base = { photo: doc("photo") };
    expect(validateVehicleDocuments({ ...base, category: "bicicleta", documents: {} }, UID)).toBeNull();

    expect(
      validateVehicleDocuments({ ...base, category: "moto", documents: { soat: doc("soat") } }, UID),
    ).toMatch(/Falta el documento/);

    const full = {
      ...base,
      category: "moto" as const,
      documents: {
        property_card: doc("card"),
        soat: doc("soat"),
        tech_inspection: doc("tech"),
      },
    };
    expect(validateVehicleDocuments(full, UID)).toMatch(/SOAT/);
    expect(validateVehicleDocuments({ ...full, soat_expires_at: "2020-01-01" }, UID)).toMatch(
      /vencido/,
    );
    expect(validateVehicleDocuments({ ...full, soat_expires_at: "2999-01-01" }, UID)).toBeNull();
    expect(validateVehicleDocuments(full, "otro")).toMatch(/cargado desde tu cuenta/);
  });

  it("solo permite activar vehículos aprobados", () => {
    expect(canToggleAvailability({ verification_status: "pending" })).toBe(false);
    expect(canToggleAvailability({ verification_status: "approved" })).toBe(true);
  });

  it("valida la asignación de conductor", () => {
    const company = { id: "c1", owner_uid: UID, status: "active" as const };
    const ok = {
      company,
      vehicle: { company_id: "c1", verification_status: "approved" as const },
      driver: { company_id: "c1", affiliation_type: "company_driver" },
      driverId: "d1",
      uid: UID,
      roles: ["customer"] as const,
    };
    expect(validateDriverAssignment(ok)).toBeNull();
    expect(validateDriverAssignment({ ...ok, uid: "intruso" })).toMatch(/permisos/);
    expect(
      validateDriverAssignment({
        ...ok,
        vehicle: { company_id: "c1", verification_status: "pending" },
      }),
    ).toMatch(/aprobados/);
    expect(validateDriverAssignment({ ...ok, occupantId: "d2" })).toMatch(/otro conductor/);
  });
});

describe("acreditación manual de billetera", () => {
  function fakeDb(balance: number | null) {
    const writes: { updates: unknown[]; sets: unknown[] } = { updates: [], sets: [] };
    const db = {
      collection: () => ({ doc: () => ({ id: "tx-1" }) }),
      runTransaction: async (fn: (t: unknown) => Promise<unknown>) =>
        fn({
          get: async () => ({
            exists: balance !== null,
            data: () => ({ wallet_balance: balance }),
          }),
          update: (_ref: unknown, data: unknown) => writes.updates.push(data),
          set: (_ref: unknown, data: unknown) => writes.sets.push(data),
        }),
    } as unknown as Firestore;
    return { db, writes };
  }

  const input = {
    targetType: "company" as const,
    targetId: "c1",
    amount: 50_000,
    reference: "Nequi 123",
  };

  it("solo admin puede acreditar y valida montos", async () => {
    const { db, writes } = fakeDb(0);
    expect(await applyManualTopup(db, input, { uid: "u", roles: ["business"] })).toMatchObject({
      ok: false,
    });
    expect(
      await applyManualTopup(db, { ...input, amount: 10 }, { uid: "a", roles: ["admin"] }),
    ).toMatchObject({ ok: false });
    expect(validateManualTopup(["admin"], 1.5)).not.toBeNull();
    expect(writes.updates).toHaveLength(0);
  });

  it("suma el saldo y registra la transacción MANUAL_TOPUP", async () => {
    const { db, writes } = fakeDb(10_000);
    const result = await applyManualTopup(db, input, { uid: "admin-1", roles: ["super_admin"] });
    expect(result).toEqual({ ok: true, balanceAfter: 60_000, transactionId: "tx-1" });
    expect(writes.updates[0]).toMatchObject({ wallet_balance: 60_000 });
    expect(writes.sets[0]).toMatchObject({
      type: "MANUAL_TOPUP",
      admin_uid: "admin-1",
      reference: "Nequi 123",
      company_id: "c1",
      amount: 50_000,
    });
  });

  it("falla si la billetera no existe", async () => {
    const { db } = fakeDb(null);
    expect(await applyManualTopup(db, input, { uid: "a", roles: ["admin"] })).toMatchObject({
      ok: false,
    });
  });
});

describe("linkFleetDriverAction · uid real", () => {
  const driverDoc = (name: string) => ({
    storagePath: `mobility-docs/companies/${UID}/${name}`,
    resourceType: "image" as const,
    format: "jpg",
  });
  const input = {
    company_id: "company-1",
    full_name: "Pedro Conductor",
    document_id: "1020304050",
    phone: "3001234567",
    email: "pedro@example.com",
    documents: {
      driver_license: driverDoc("license"),
      id_document: driverDoc("id-document"),
      soat: driverDoc("soat"),
      tech_inspection: driverDoc("tech-inspection"),
      selfie: driverDoc("selfie"),
    },
  };

  function useTransaction(existing: boolean) {
    const created: { path: string; data: Record<string, unknown> }[] = [];
    mocks.runTransaction.mockImplementation(async (fn: (t: unknown) => Promise<unknown>) =>
      fn({
        get: async () => ({ exists: existing }),
        create: (ref: { path: string }, data: Record<string, unknown>) =>
          created.push({ path: ref.path, data }),
      }),
    );
    return created;
  }

  afterEach(() => {
    vi.clearAllMocks();
  });

  it("crea cuenta Auth y vincula al conductor si no existe previamente", async () => {
    mocks.getServerAuthSession.mockResolvedValue({ user: { uid: UID, roles: ["customer"] } });
    mocks.getUserByEmail.mockRejectedValue({ code: "auth/user-not-found" });
    mocks.createUser.mockResolvedValue({ uid: "new-driver-uid" });
    const created = useTransaction(false);

    const res = await linkFleetDriverAction(input);

    expect(mocks.createUser).toHaveBeenCalledTimes(1);
    expect(res).toMatchObject({ success: true, id: "new-driver-uid" });
    expect(created[0].path).toBe("drivers/new-driver-uid");
  });

  it("guarda el conductor bajo drivers/{uid real}", async () => {
    mocks.getServerAuthSession.mockResolvedValue({ user: { uid: UID, roles: ["customer"] } });
    mocks.getUserByEmail.mockResolvedValue({ uid: "driver-uid-9" });
    const created = useTransaction(false);

    const res = await linkFleetDriverAction(input);

    expect(res).toMatchObject({ success: true, id: "driver-uid-9" });
    expect(created[0].path).toBe("drivers/driver-uid-9");
    expect(created[0].data).toMatchObject({
      affiliation_type: "company_driver",
      company_id: "company-1",
      auth_uid: "driver-uid-9",
      status: "pending_approval",
    });
  });

  it("no sobrescribe un perfil de conductor existente", async () => {
    mocks.getServerAuthSession.mockResolvedValue({ user: { uid: UID, roles: ["customer"] } });
    mocks.getUserByEmail.mockResolvedValue({ uid: "driver-uid-9" });
    const created = useTransaction(true);

    const res = await linkFleetDriverAction(input);

    expect(res.success).toBe(false);
    expect(created).toHaveLength(0);
  });
});
