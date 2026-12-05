"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { adminManualWalletTopupAction } from "@/lib/wallet/admin-wallet-actions";
import type { AdminWalletData } from "@/lib/wallet/admin-wallet-queries";

const cop = new Intl.NumberFormat("es-CO", {
  style: "currency",
  currency: "COP",
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

const QUICK_AMOUNTS = [20000, 50000, 100000, 200000];

const MOVEMENT_BADGE: Record<string, string> = {
  topup: "bg-green-100 text-green-800",
  bonus: "bg-amber-100 text-amber-800",
  adjustment: "bg-sky-100 text-sky-800",
  commission: "bg-rose-100 text-rose-800",
};

export function AdminWalletTopupPanel({ walletData }: { walletData: AdminWalletData }) {
  const router = useRouter();
  const [targetType, setTargetType] = useState<"driver" | "company">("driver");
  const [search, setSearch] = useState("");
  const [targetId, setTargetId] = useState<string>(walletData.drivers[0]?.id ?? "");
  const [movementType, setMovementType] = useState<"topup" | "bonus" | "adjustment">("topup");
  const [amountInput, setAmountInput] = useState<string>("50000");
  const [paymentMethod, setPaymentMethod] = useState<
    "nequi" | "daviplata" | "cash" | "bank_transfer" | "internal"
  >("nequi");
  const [reference, setReference] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const filteredTargets = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (targetType === "company") {
      return walletData.companies.filter(
        (c) =>
          !q ||
          c.legal_name.toLowerCase().includes(q) ||
          c.nit.toLowerCase().includes(q)
      );
    }
    return walletData.drivers.filter(
      (d) =>
        !q ||
        d.full_name.toLowerCase().includes(q) ||
        d.email.toLowerCase().includes(q) ||
        d.phone.toLowerCase().includes(q)
    );
  }, [targetType, search, walletData.companies, walletData.drivers]);

  const selectedBalance = useMemo(() => {
    if (targetType === "company") {
      return walletData.companies.find((c) => c.id === targetId)?.wallet_balance ?? 0;
    }
    return walletData.drivers.find((d) => d.id === targetId)?.wallet_balance ?? 0;
  }, [targetType, targetId, walletData.companies, walletData.drivers]);

  const parsedAmount = Number(amountInput) || 0;
  const projectedBalance = selectedBalance + parsedAmount;

  function handleSwitchType(next: "driver" | "company") {
    setTargetType(next);
    setSearch("");
    setFeedback(null);
    if (next === "company") {
      setTargetId(walletData.companies[0]?.id ?? "");
    } else {
      setTargetId(walletData.drivers[0]?.id ?? "");
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    setFeedback(null);
    setSubmitting(true);

    const idempotencyKey =
      typeof crypto !== "undefined" && crypto.randomUUID
        ? crypto.randomUUID()
        : `${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;

    const res = await adminManualWalletTopupAction({
      targetType,
      targetId,
      movementType,
      amount: Math.trunc(parsedAmount),
      paymentMethod,
      reference,
      notes: notes.trim() || undefined,
      idempotencyKey,
    });

    setSubmitting(false);

    if (!res.success) {
      setFeedback({ type: "err", text: res.error });
      return;
    }

    setFeedback({
      type: "ok",
      text: `Movimiento aplicado (${res.transactionId}). Saldo: ${cop.format(res.balanceBefore)} → ${cop.format(res.balanceAfter)}.`,
    });
    setReference("");
    setNotes("");
    router.refresh();
  }

  return (
    <section className="rounded-2xl border border-ink/10 bg-white p-6 shadow-sm">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold text-ink">Recargas Manuales de Saldo</h2>
          <p className="text-sm text-ink/65">
            Acredita saldo atómicamente a conductores o Billeteras Maestras con trazabilidad en{" "}
            <code className="rounded bg-sand px-1.5 py-0.5 text-xs">wallet_transactions</code>.
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-ink/10 bg-sand/60 p-1">
          <button
            type="button"
            onClick={() => handleSwitchType("driver")}
            className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
              targetType === "driver" ? "bg-teal text-white shadow-sm" : "text-ink/70 hover:text-ink"
            }`}
          >
            Conductores ({walletData.drivers.length})
          </button>
          <button
            type="button"
            onClick={() => handleSwitchType("company")}
            className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
              targetType === "company" ? "bg-teal text-white shadow-sm" : "text-ink/70 hover:text-ink"
            }`}
          >
            Empresas / Flotas ({walletData.companies.length})
          </button>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="grid gap-4 md:grid-cols-2">
        <div className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-bold uppercase tracking-wide text-ink/60">
              Buscar {targetType === "company" ? "empresa o NIT" : "conductor, correo o teléfono"}
            </label>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={targetType === "company" ? "Ej: Motonecos..." : "Ej: Cristopher..."}
              className="w-full rounded-xl border border-ink/15 px-3 py-2 text-sm text-ink outline-none focus:border-teal"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold uppercase tracking-wide text-ink/60">
              Destinatario
            </label>
            <select
              value={targetId}
              onChange={(e) => setTargetId(e.target.value)}
              required
              className="w-full rounded-xl border border-ink/15 bg-white px-3 py-2 text-sm text-ink outline-none focus:border-teal"
            >
              <option value="">Selecciona una cuenta...</option>
              {targetType === "company"
                ? (filteredTargets as AdminWalletData["companies"]).map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.legal_name} (NIT {c.nit || "N/A"}) · Saldo: {cop.format(c.wallet_balance)}
                    </option>
                  ))
                : (filteredTargets as AdminWalletData["drivers"]).map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.full_name} {d.company_id ? "[Flota]" : "[Indep.]"} · Saldo:{" "}
                      {cop.format(d.wallet_balance)}
                    </option>
                  ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-bold uppercase tracking-wide text-ink/60">
                Tipo de movimiento
              </label>
              <select
                value={movementType}
                onChange={(e) =>
                  setMovementType(e.target.value as "topup" | "bonus" | "adjustment")
                }
                className="w-full rounded-xl border border-ink/15 bg-white px-3 py-2 text-sm text-ink outline-none focus:border-teal"
              >
                <option value="topup">Recarga (topup)</option>
                <option value="bonus">Bono promocional</option>
                <option value="adjustment">Ajuste (+/-)</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold uppercase tracking-wide text-ink/60">
                Medio de pago
              </label>
              <select
                value={paymentMethod}
                onChange={(e) =>
                  setPaymentMethod(
                    e.target.value as
                      | "nequi"
                      | "daviplata"
                      | "cash"
                      | "bank_transfer"
                      | "internal"
                  )
                }
                className="w-full rounded-xl border border-ink/15 bg-white px-3 py-2 text-sm text-ink outline-none focus:border-teal"
              >
                <option value="nequi">Nequi</option>
                <option value="daviplata">Daviplata</option>
                <option value="cash">Efectivo en oficina</option>
                <option value="bank_transfer">Transferencia bancaria</option>
                <option value="internal">Ajuste interno</option>
              </select>
            </div>
          </div>
        </div>

        <div className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-bold uppercase tracking-wide text-ink/60">
              Monto (COP)
            </label>
            <input
              type="number"
              step={1000}
              value={amountInput}
              onChange={(e) => setAmountInput(e.target.value)}
              required
              className="w-full rounded-xl border border-ink/15 px-3 py-2 text-sm font-bold text-ink outline-none focus:border-teal"
            />
            <div className="mt-2 flex flex-wrap gap-1.5">
              {QUICK_AMOUNTS.map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => setAmountInput(String(amt))}
                  className="rounded-lg border border-ink/10 bg-sand/70 px-2.5 py-1 text-xs font-bold text-ink hover:border-teal hover:text-teal"
                >
                  +{cop.format(amt)}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-bold uppercase tracking-wide text-ink/60">
                Referencia / Comprobante *
              </label>
              <input
                type="text"
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                placeholder="Ej: NEQUI-984512"
                required
                className="w-full rounded-xl border border-ink/15 px-3 py-2 text-sm text-ink outline-none focus:border-teal"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold uppercase tracking-wide text-ink/60">
                Nota interna (opcional)
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Ej: Pago verificado por WhatsApp"
                className="w-full rounded-xl border border-ink/15 px-3 py-2 text-sm text-ink outline-none focus:border-teal"
              />
            </div>
          </div>

          <div className="flex items-center justify-between rounded-xl border border-teal/20 bg-teal/5 px-4 py-2.5 text-sm">
            <span className="text-ink/70">
              Saldo actual: <strong className="text-ink">{cop.format(selectedBalance)}</strong>
            </span>
            <span className="font-extrabold text-teal">
              Nuevo: {cop.format(projectedBalance)}
            </span>
          </div>

          <button
            type="submit"
            disabled={submitting || !targetId}
            className="w-full rounded-xl bg-teal px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-teal/90 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {submitting ? "Aplicando transacción atómica..." : "Confirmar y acreditar saldo"}
          </button>
        </div>
      </form>

      {feedback && (
        <div
          className={`mt-4 rounded-xl border px-4 py-3 text-sm font-medium ${
            feedback.type === "ok"
              ? "border-green-200 bg-green-50 text-green-800"
              : "border-rose-200 bg-rose-50 text-rose-800"
          }`}
        >
          {feedback.text}
        </div>
      )}

      <div className="mt-6 border-t border-ink/10 pt-5">
        <h3 className="mb-3 text-sm font-extrabold uppercase tracking-wide text-ink/70">
          Últimos movimientos de billetera ({walletData.recentTransactions.length})
        </h3>
        {walletData.recentTransactions.length === 0 ? (
          <p className="text-sm text-ink/50">Aún no hay movimientos registrados.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-ink/10 text-ink/55">
                  <th className="py-2 pr-3">Cuenta</th>
                  <th className="py-2 pr-3">Tipo</th>
                  <th className="py-2 pr-3">Detalle / Ref</th>
                  <th className="py-2 pr-3 text-right">Monto</th>
                  <th className="py-2 pr-3 text-right">Saldo final</th>
                  <th className="py-2 text-right">Fecha</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ink/5">
                {walletData.recentTransactions.map((tx) => (
                  <tr key={tx.id} className="hover:bg-sand/40">
                    <td className="py-2 pr-3 font-bold text-ink">
                      {tx.target_name}{" "}
                      <span className="font-normal text-ink/50">
                        ({tx.target_type === "company" ? "Empresa" : "Conductor"})
                      </span>
                    </td>
                    <td className="py-2 pr-3">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                          MOVEMENT_BADGE[tx.type] ?? "bg-sand text-ink"
                        }`}
                      >
                        {tx.type}
                      </span>
                    </td>
                    <td className="max-w-xs truncate py-2 pr-3 text-ink/70" title={tx.description}>
                      {tx.description || "Sin detalle"}
                    </td>
                    <td
                      className={`py-2 pr-3 text-right font-bold ${
                        tx.amount >= 0 ? "text-green-700" : "text-rose-700"
                      }`}
                    >
                      {tx.amount >= 0 ? "+" : ""}
                      {cop.format(tx.amount)}
                    </td>
                    <td className="py-2 pr-3 text-right font-semibold text-ink">
                      {cop.format(tx.balance_after)}
                    </td>
                    <td className="py-2 text-right text-ink/55">
                      {new Date(tx.created_at).toLocaleString("es-CO", {
                        month: "short",
                        day: "numeric",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
