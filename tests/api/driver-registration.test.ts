import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getServerAuthSession: vi.fn(),
  sendEmail: vi.fn().mockResolvedValue(true),
  hasConfig: vi.fn(() => true),
  runTransaction: vi.fn(),
}));

vi.mock("@/lib/auth/server", () => ({
  getServerAuthSession: mocks.getServerAuthSession,
}));

vi.mock("@/lib/email/resend", () => ({
  sendEmail: mocks.sendEmail,
}));

vi.mock("@/lib/firebase/admin", () => ({
  hasFirebaseAdminConfig: mocks.hasConfig,
  getFirebaseAdminApp: () => ({}),
}));

type Doc = Record<string, unknown>;
type FakeRef = { path: string; query?: boolean };
const store = new Map<string, Doc>();

vi.mock("firebase-admin/firestore", () => ({
  getFirestore: () => ({
    collection: (name: string) => ({
      doc: (id: string): FakeRef => ({ path: `${name}/${id}` }),
      where: () => ({ limit: (): FakeRef => ({ path: "", query: true }) }),
    }),
    runTransaction: mocks.runTransaction,
  }),
}));

import { POST } from "@/app/api/drivers/register/route";

const validBody = {
  full_name: "Driver Name",
  email: "driver@example.com",
  phone: "3001234567",
  whatsapp: "3001234567",
  vehicle_type: "mototaxi",
  vehicle_plate: "abc123",
  nequi_number: "3001234567",
  document_id: "1000200300",
  documents: Object.fromEntries(
    ["document_front", "document_back", "driver_license", "property_card", "soat", "vehicle_photo", "selfie"].map(
      (id) => [id, { storagePath: `mobility-docs/drivers/driver-1/${id}`, resourceType: "image", format: "jpg" }],
    ),
  ),
  soat_expires_at: "2027-01-01",
  accepted_lease_model_at: true,
};

function createRequest(body: unknown) {
  return new Request("http://localhost/api/drivers/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

function useInMemoryTransaction() {
  mocks.runTransaction.mockImplementation(
    async (
      fn: (t: {
        get: (ref: FakeRef) => Promise<unknown>;
        create: (ref: FakeRef, data: Doc) => void;
      }) => Promise<unknown>,
    ) =>
      fn({
        get: async (ref) =>
          ref.query
            ? { empty: true, docs: [] }
            : { exists: store.has(ref.path), data: () => store.get(ref.path) },
        create: (ref, data) => {
          if (store.has(ref.path)) throw new Error("ALREADY_EXISTS");
          store.set(ref.path, data);
        },
      }),
  );
}

describe("POST /api/drivers/register", () => {
  afterEach(() => {
    vi.clearAllMocks();
    vi.restoreAllMocks();
    delete process.env.RESEND_API_KEY;
    store.clear();
    mocks.hasConfig.mockReturnValue(true);
  });

  it("rejects invalid registration data before sending email", async () => {
    mocks.getServerAuthSession.mockResolvedValue({ user: { uid: "driver-1" } });

    const response = await POST(createRequest({ ...validBody, email: "not-an-email" }));

    expect(response.status).toBe(400);
    expect(mocks.sendEmail).not.toHaveBeenCalled();
  });

  it("requires the account holder's document id", async () => {
    mocks.getServerAuthSession.mockResolvedValue({ user: { uid: "driver-1" } });

    const response = await POST(createRequest({ ...validBody, document_id: "" }));

    expect(response.status).toBe(400);
  });

  it("stores the document id in the payout method and escapes the name in the email", async () => {
    process.env.RESEND_API_KEY = "test-api-key";
    mocks.getServerAuthSession.mockResolvedValue({ user: { uid: "driver-1" } });
    useInMemoryTransaction();
    vi.spyOn(console, "log").mockImplementation(() => {});

    const response = await POST(
      createRequest({ ...validBody, full_name: '<img src=x onerror="alert(1)">' }),
    );

    expect(response.status).toBe(200);
    expect(store.get("drivers/driver-1")).toMatchObject({
      status: "pending_approval",
      wallet_balance: 0,
      payout_method: { document_id: "1000200300" },
    });
    expect(mocks.sendEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        html: expect.stringContaining("&lt;img src=x onerror=&quot;alert(1)&quot;&gt;"),
      }),
    );
  });

  it("never overwrites an existing active driver (keeps wallet balance and status)", async () => {
    mocks.getServerAuthSession.mockResolvedValue({ user: { uid: "driver-1" } });
    useInMemoryTransaction();
    store.set("drivers/driver-1", { status: "active", wallet_balance: 50000 });

    const response = await POST(createRequest(validBody));

    expect(response.status).toBe(409);
    expect(store.get("drivers/driver-1")).toEqual({ status: "active", wallet_balance: 50000 });
    expect(mocks.sendEmail).not.toHaveBeenCalled();
  });

  it("fails with 500 and sends no email when Firestore fails", async () => {
    mocks.getServerAuthSession.mockResolvedValue({ user: { uid: "driver-1" } });
    mocks.runTransaction.mockRejectedValue(new Error("firestore down"));
    vi.spyOn(console, "error").mockImplementation(() => {});

    const response = await POST(createRequest(validBody));

    expect(response.status).toBe(500);
    expect(mocks.sendEmail).not.toHaveBeenCalled();
  });

  it("fails with 503 when Firebase Admin is not configured", async () => {
    mocks.getServerAuthSession.mockResolvedValue({ user: { uid: "driver-1" } });
    mocks.hasConfig.mockReturnValue(false);
    vi.spyOn(console, "error").mockImplementation(() => {});

    const response = await POST(createRequest(validBody));

    expect(response.status).toBe(503);
    expect(mocks.sendEmail).not.toHaveBeenCalled();
  });
});
