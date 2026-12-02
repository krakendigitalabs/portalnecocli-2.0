import { createHash } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

type Doc = Record<string, unknown>;
const store = new Map<string, Doc>();

vi.mock("@/lib/firebase/admin", () => ({
  hasFirebaseAdminConfig: () => true,
  getFirebaseAdminApp: () => ({}),
}));

vi.mock("firebase-admin/firestore", () => ({
  FieldValue: { increment: (n: number) => n },
  getFirestore: () => ({
    collection: (name: string) => ({ doc: (id: string) => ({ path: `${name}/${id}` }) }),
    runTransaction: async (fn: (t: unknown) => Promise<unknown>) =>
      fn({
        get: async (ref: { path: string }) => ({
          exists: store.has(ref.path),
          data: () => store.get(ref.path),
        }),
        update: (ref: { path: string }, data: Doc) =>
          void store.set(ref.path, { ...store.get(ref.path), ...data }),
        set: (ref: { path: string }, data: Doc) => void store.set(ref.path, data),
      }),
  }),
}));

import { POST } from "@/app/api/webhooks/wompi/route";

const secret = "test-wompi-events-secret";
const signedProperties = [
  "transaction.id",
  "transaction.status",
  "transaction.amount_in_cents",
  "transaction.reference",
  "transaction.currency",
];

function createPayload(properties = signedProperties) {
  const timestamp = 1_798_350_000;
  const transaction = {
    id: "txn-test-1",
    status: "APPROVED",
    amount_in_cents: 150_000_00,
    reference: "NEC-TEST-1",
    currency: "COP",
  };
  const signedValues = properties
    .map((property) => {
      const key = property.replace("transaction.", "") as keyof typeof transaction;
      return String(transaction[key]);
    })
    .join("");
  const checksum = createHash("sha256")
    .update(`${signedValues}${timestamp}${secret}`)
    .digest("hex");

  return {
    event: "transaction.other",
    data: { transaction },
    signature: { checksum, properties },
    timestamp,
  };
}

function createTopupPayload(reference: string, txId: string, amountInCents: number) {
  const timestamp = 1_798_350_000;
  const transaction = {
    id: txId,
    status: "APPROVED",
    amount_in_cents: amountInCents,
    reference,
    currency: "COP",
  };
  const signedValues = `${transaction.id}${transaction.status}${transaction.amount_in_cents}${transaction.reference}${transaction.currency}`;
  const checksum = createHash("sha256")
    .update(`${signedValues}${timestamp}${secret}`)
    .digest("hex");

  return {
    event: "transaction.updated",
    data: { transaction },
    signature: { checksum, properties: signedProperties },
    timestamp,
  };
}

function createRequest(payload: unknown) {
  return new NextRequest("http://localhost/api/webhooks/wompi", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

describe("POST /api/webhooks/wompi", () => {
  beforeEach(() => {
    store.clear();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("credits TOPUP_COMPANY_ to the Billetera Maestra idempotently", async () => {
    vi.stubEnv("WOMPI_EVENTS_SECRET", secret);
    store.set("transport_companies/co-1", { wallet_balance: 1_000 });
    const payload = createTopupPayload("TOPUP_COMPANY_co-1_1798350000", "txn-co-1", 50_000_00);

    const first = await POST(createRequest(payload));
    const second = await POST(createRequest(payload));

    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    expect((await second.json()).message).toBe("Already processed");
    expect(store.get("transport_companies/co-1")?.wallet_balance).toBe(51_000);
    expect(store.get("wallet_transactions/WOMPI-txn-co-1")).toMatchObject({
      company_id: "co-1",
      type: "TOPUP",
      amount: 50_000,
    });
    expect(store.has("drivers/co-1")).toBe(false);
  });

  it("credits TOPUP_ to the independent driver wallet", async () => {
    vi.stubEnv("WOMPI_EVENTS_SECRET", secret);
    store.set("drivers/drv-1", { wallet_balance: 0 });
    const payload = createTopupPayload("TOPUP_drv-1_1798350000", "txn-drv-1", 20_000_00);

    const res = await POST(createRequest(payload));

    expect(res.status).toBe(200);
    expect(store.get("drivers/drv-1")?.wallet_balance).toBe(20_000);
    expect(store.get("wallet_transactions/WOMPI-txn-drv-1")).toMatchObject({ driver_id: "drv-1" });
  });

  it("rejects TOPUP_COMPANY_ amounts outside the allowed range", async () => {
    vi.stubEnv("WOMPI_EVENTS_SECRET", secret);
    store.set("transport_companies/co-1", { wallet_balance: 0 });
    const payload = createTopupPayload("TOPUP_COMPANY_co-1_1798350000", "txn-big", 3_000_000_00);

    const res = await POST(createRequest(payload));

    expect(res.status).toBe(400);
    expect(store.get("transport_companies/co-1")?.wallet_balance).toBe(0);
  });

  it("rejects signatures that do not cover the transaction reference", async () => {
    vi.stubEnv("WOMPI_EVENTS_SECRET", secret);
    const payload = createPayload(signedProperties.filter((property) => property !== "transaction.reference"));

    const response = await POST(createRequest(payload));

    expect(response.status).toBe(401);
  });

  it("rejects a transaction reference changed after signing", async () => {
    vi.stubEnv("WOMPI_EVENTS_SECRET", secret);
    const payload = createPayload();
    payload.data.transaction.reference = "TOPUP_attacker";

    const response = await POST(createRequest(payload));

    expect(response.status).toBe(401);
  });

  it("accepts a valid signature that covers the transaction reference and currency", async () => {
    vi.stubEnv("WOMPI_EVENTS_SECRET", secret);

    const response = await POST(createRequest(createPayload()));

    expect(response.status).toBe(200);
  });
});
