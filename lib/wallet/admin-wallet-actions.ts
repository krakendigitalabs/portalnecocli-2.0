"use server";

import { getFirestore } from "firebase-admin/firestore";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { hasRequiredRole } from "@/lib/auth/roles";
import { getFirebaseAdminApp, hasFirebaseAdminConfig } from "@/lib/firebase/admin";
import { requireSessionUser, toErrorMessage } from "@/lib/rides/session";

const adminWalletTopupSchema = z
  .object({
    targetType: z.enum(["driver", "company"]),
    targetId: z.string().trim().min(1, "Selecciona un destinatario."),
    movementType: z.enum(["topup", "bonus", "adjustment"]),
    amount: z.number().int("El monto debe ser un número entero en COP."),
    paymentMethod: z.enum(["nequi", "daviplata", "cash", "bank_transfer", "internal"]),
    reference: z.string().trim().min(2, "Ingresa una referencia o comprobante.").max(120),
    notes: z.string().trim().max(240).optional(),
    idempotencyKey: z.string().trim().min(8).max(80),
  })
  .superRefine((val, ctx) => {
    if ((val.movementType === "topup" || val.movementType === "bonus") && val.amount <= 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["amount"],
        message: "El monto debe ser mayor a $0 COP.",
      });
    }
    if (val.movementType === "adjustment" && val.amount === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["amount"],
        message: "El ajuste no puede ser $0 COP.",
      });
    }
    if (Math.abs(val.amount) > 50_000_000) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["amount"],
        message: "El monto excede el límite operativo de $50.000.000 COP por movimiento.",
      });
    }
  });

export type AdminWalletTopupInput = z.infer<typeof adminWalletTopupSchema>;

export type AdminWalletActionResult =
  | {
      success: true;
      transactionId: string;
      balanceBefore: number;
      balanceAfter: number;
      duplicate?: boolean;
    }
  | { success: false; error: string };

const PAYMENT_LABELS: Record<AdminWalletTopupInput["paymentMethod"], string> = {
  nequi: "Nequi",
  daviplata: "Daviplata",
  cash: "Efectivo",
  bank_transfer: "Transferencia bancaria",
  internal: "Ajuste interno",
};

const MOVEMENT_LABELS: Record<AdminWalletTopupInput["movementType"], string> = {
  topup: "Recarga manual",
  bonus: "Bono promocional",
  adjustment: "Ajuste contable",
};

export async function adminManualWalletTopupAction(
  rawInput: AdminWalletTopupInput
): Promise<AdminWalletActionResult> {
  try {
    if (!hasFirebaseAdminConfig()) {
      return { success: false, error: "Firebase Admin no está configurado." };
    }

    const sessionUser = await requireSessionUser();
    if (!hasRequiredRole(sessionUser.roles, ["super_admin", "admin"])) {
      return { success: false, error: "No tienes permisos de administrador para recargar saldo." };
    }

    const parsed = adminWalletTopupSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.issues[0]?.message || "Datos de recarga inválidos.",
      };
    }

    const input = parsed.data;
    const db = getFirestore(getFirebaseAdminApp());
    const collectionName = input.targetType === "company" ? "transport_companies" : "drivers";
    const targetRef = db.collection(collectionName).doc(input.targetId);
    const txId = `manual_${input.idempotencyKey.replace(/[^a-zA-Z0-9_-]/g, "")}`;
    const txRef = db.collection("wallet_transactions").doc(txId);
    const now = new Date().toISOString();

    const result = await db.runTransaction(async (t) => {
      const existingTx = await t.get(txRef);
      if (existingTx.exists) {
        const prevData = existingTx.data() || {};
        return {
          transactionId: txRef.id,
          balanceBefore: Number(prevData.balance_before || 0),
          balanceAfter: Number(prevData.balance_after || 0),
          duplicate: true,
        };
      }

      const targetSnap = await t.get(targetRef);
      if (!targetSnap.exists) {
        throw new Error(
          input.targetType === "company"
            ? "La empresa seleccionada no existe."
            : "El conductor seleccionado no existe."
        );
      }

      const data = targetSnap.data() || {};
      const balanceBefore = Number(data.wallet_balance || 0);
      const balanceAfter = balanceBefore + input.amount;

      if (balanceAfter < 0) {
        throw new Error("El ajuste dejaría el saldo en negativo.");
      }

      const targetName =
        input.targetType === "company"
          ? String(data.legal_name || data.trade_name || data.name || "Empresa")
          : String(data.full_name || data.name || "Conductor");

      const baseDesc = `${MOVEMENT_LABELS[input.movementType]} (${PAYMENT_LABELS[input.paymentMethod]}) · Ref: ${input.reference}`;
      const description = input.notes ? `${baseDesc} · ${input.notes}` : baseDesc;

      t.update(targetRef, {
        wallet_balance: balanceAfter,
        updated_at: now,
      });

      t.set(txRef, {
        driver_id: input.targetType === "driver" ? input.targetId : "",
        company_id: input.targetType === "company" ? input.targetId : data.company_id || null,
        target_type: input.targetType,
        target_name: targetName,
        type: input.movementType,
        amount: input.amount,
        balance_before: balanceBefore,
        balance_after: balanceAfter,
        payment_method: input.paymentMethod,
        reference: input.reference,
        description,
        source: "admin_manual",
        created_at: now,
        created_by: sessionUser.uid,
        created_by_email: sessionUser.email || null,
      });

      return {
        transactionId: txRef.id,
        balanceBefore,
        balanceAfter,
        duplicate: false,
      };
    });

    revalidatePath("/admin");
    revalidatePath("/fleet");
    revalidatePath("/driver");
    revalidatePath("/driver/billetera");

    return { success: true, ...result };
  } catch (error) {
    return { success: false, error: toErrorMessage(error, "No se pudo procesar la recarga.") };
  }
}
