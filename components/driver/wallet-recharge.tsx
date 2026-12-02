"use client";

import { useEffect, useState } from "react";
import { generateWompiSignature } from "@/app/actions/wompi";
import { WompiButton } from "@/components/checkout/wompi-button";
import {
  buildTopupReference,
  isValidTopupAmount,
  TOPUP_MAX_COP,
  TOPUP_MIN_COP,
  type TopupTarget,
} from "@/lib/wallet/topup";

const PREDEFINED_AMOUNTS = [20000, 50000, 100000];
const cop = (value: number) => value.toLocaleString("es-CO");

type WalletRechargeProps = {
  target: TopupTarget;
  redirectUrl: string;
  title?: string;
};

export function WalletRecharge({
  target,
  redirectUrl,
  title = "Recargar Saldo",
}: WalletRechargeProps) {
  const [selected, setSelected] = useState<number | "custom">(PREDEFINED_AMOUNTS[0]);
  const [customValue, setCustomValue] = useState("");
  const [signature, setSignature] = useState<string | null>(null);
  const [reference, setReference] = useState<string>("");

  const customAmount = Number(customValue);
  const amount = selected === "custom" ? customAmount : selected;
  const amountValid = isValidTopupAmount(amount);
  const customInvalid = selected === "custom" && customValue !== "" && !amountValid;
  const { kind, id } = target;

  useEffect(() => {
    setSignature(null);
    if (!amountValid) return;

    let cancelled = false;
    const newRef = buildTopupReference({ kind, id }, Date.now());
    setReference(newRef);

    generateWompiSignature(newRef, amount * 100, "COP")
      .then((sig) => {
        if (!cancelled) setSignature(sig);
      })
      .catch((err: unknown) => console.error("Error generando firma de Wompi:", err));

    return () => {
      cancelled = true;
    };
  }, [amount, amountValid, kind, id]);

  return (
    <div className="bg-[#2A2D35] rounded-3xl p-6 border border-white/5 text-center space-y-4 shadow-lg">
      <h2 className="text-lg font-bold text-white mb-2">{title}</h2>
      <p className="text-sm text-white/60">
        {kind === "company"
          ? "Recarga la Billetera Maestra de tu flota para que tus conductores sigan recibiendo carreras."
          : "Mantén tu saldo positivo para seguir recibiendo carreras."}{" "}
        Pagos seguros por Wompi.
      </p>

      <div className="grid grid-cols-2 gap-3 mt-4 mb-2">
        {PREDEFINED_AMOUNTS.map((val) => (
          <button
            type="button"
            key={val}
            onClick={() => setSelected(val)}
            className={`py-3 rounded-2xl font-bold transition-colors border ${
              selected === val
                ? "bg-teal border-teal text-white"
                : "bg-white/5 border-white/10 text-white hover:bg-white/10"
            }`}
          >
            $ {cop(val)}
          </button>
        ))}
        <button
          type="button"
          onClick={() => setSelected("custom")}
          className={`py-3 rounded-2xl font-bold transition-colors border ${
            selected === "custom"
              ? "bg-teal border-teal text-white"
              : "bg-white/5 border-white/10 text-white hover:bg-white/10"
          }`}
        >
          Otro valor
        </button>
      </div>

      {selected === "custom" && (
        <div className="mb-4 text-left">
          <label htmlFor="topup-custom" className="mb-1 block text-xs font-bold text-white/60">
            Monto a recargar (COP)
          </label>
          <input
            id="topup-custom"
            inputMode="numeric"
            autoComplete="off"
            placeholder={`Entre ${cop(TOPUP_MIN_COP)} y ${cop(TOPUP_MAX_COP)}`}
            value={customValue}
            onChange={(event) => setCustomValue(event.target.value.replace(/\D/g, ""))}
            aria-invalid={customInvalid}
            className="w-full rounded-xl border border-white/15 bg-black/30 px-4 py-3 text-white placeholder:text-white/30"
          />
          <p className={`mt-1 text-xs ${customInvalid ? "text-red-400" : "text-white/40"}`}>
            Mínimo ${cop(TOPUP_MIN_COP)} · Máximo ${cop(TOPUP_MAX_COP)} COP.
          </p>
        </div>
      )}

      {amountValid && signature && reference ? (
        <WompiButton
          reference={reference}
          amountInCents={amount * 100}
          redirectUrl={redirectUrl}
          signature={signature}
        />
      ) : (
        <div className="h-16 bg-white/5 rounded-2xl w-full flex items-center justify-center text-sm text-white/50">
          {selected === "custom" && !amountValid
            ? "Ingresa un monto válido para continuar"
            : "Preparando pasarela segura..."}
        </div>
      )}
    </div>
  );
}
