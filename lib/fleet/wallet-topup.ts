import type { Firestore } from "firebase-admin/firestore";
import type { ManualTopupInput } from "@/lib/validations/mobility.schema";
import type { UserRole } from "@/types/auth";
import { buildManualTopupTransaction, validateManualTopup } from "./fleet-service";

export type ManualTopupResult =
  | { ok: true; balanceAfter: number; transactionId: string }
  | { ok: false; error: string };

const TARGET_COLLECTION = {
  driver: "drivers",
  company: "transport_companies",
} as const;

/**
 * Acredita saldo manualmente en una sola transacción: lee el saldo vigente, lo actualiza y deja
 * el registro auditable en `wallet_transactions`. Solo admin / super_admin.
 */
export async function applyManualTopup(
  db: Firestore,
  input: ManualTopupInput,
  actor: { uid: string; roles: readonly UserRole[] },
): Promise<ManualTopupResult> {
  const denied = validateManualTopup(actor.roles, input.amount);
  if (denied) return { ok: false, error: denied };

  const targetRef = db.collection(TARGET_COLLECTION[input.targetType]).doc(input.targetId);
  const txRef = db.collection("wallet_transactions").doc();

  return db.runTransaction(async (t): Promise<ManualTopupResult> => {
    const target = await t.get(targetRef);
    if (!target.exists) {
      return { ok: false, error: "No se encontró la billetera a acreditar." };
    }

    const current = Number(target.data()?.wallet_balance ?? 0);
    const balanceAfter = (Number.isFinite(current) ? current : 0) + input.amount;

    t.update(targetRef, { wallet_balance: balanceAfter, updated_at: new Date().toISOString() });
    t.set(
      txRef,
      buildManualTopupTransaction({
        targetType: input.targetType,
        targetId: input.targetId,
        amount: input.amount,
        balanceAfter,
        adminUid: actor.uid,
        reference: input.reference,
      }),
    );
    return { ok: true, balanceAfter, transactionId: txRef.id };
  });
}
