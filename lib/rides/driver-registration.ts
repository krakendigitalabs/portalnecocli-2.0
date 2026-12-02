import type { Firestore } from "firebase-admin/firestore";

export type DriverCreationResult = { created: true } | { created: false; status: string };

/**
 * Crea el perfil del conductor solo si el usuario aún no tiene uno (por ID de documento o por
 * los campos heredados user_id / auth_uid). Nunca sobrescribe estado ni saldo de un conductor existente.
 */
export async function createDriverIfAbsent(
  db: Firestore,
  uid: string,
  data: Record<string, unknown>,
): Promise<DriverCreationResult> {
  const drivers = db.collection("drivers");
  const ref = drivers.doc(uid);

  return db.runTransaction(async (t): Promise<DriverCreationResult> => {
    const existing = await t.get(ref);
    if (existing.exists) {
      return { created: false, status: String(existing.data()?.status ?? "") };
    }

    for (const field of ["user_id", "auth_uid"]) {
      const legacy = await t.get(drivers.where(field, "==", uid).limit(1));
      if (!legacy.empty) {
        return { created: false, status: String(legacy.docs[0].data().status ?? "") };
      }
    }

    t.create(ref, data);
    return { created: true };
  });
}

export function describeExistingDriver(status: string): string {
  if (status === "pending_approval") return "Tu solicitud ya está en revisión.";
  if (status === "rejected") {
    return "Tu solicitud anterior fue denegada. Contacta a soporte para revisarla.";
  }
  return "Ya estás registrado como conductor.";
}
