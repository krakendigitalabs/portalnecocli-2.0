"use client";

import { Banknote, CheckCircle2, Copy, Printer, ShieldCheck, Smartphone } from "lucide-react";
import { useState } from "react";

export type EscrowTicketPaymentMethod = "nequi" | "efectivo" | "wompi";
export type EscrowTicketStatus = "pending" | "held" | "released" | "refunded";

export interface EscrowTicketData {
  ticketId: string;
  wompiReference: string;
  reservationId: string;
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  serviceName: string;
  reservationDate: string;
  guests: number;
  subtotal: number;
  platformFee: number;
  netAmountToBusiness: number;
  totalAmount: number;
  paymentMethod: EscrowTicketPaymentMethod;
  status: EscrowTicketStatus;
  createdAt: string;
  rutPlaceholder?: string;
}

interface EscrowTicketProps {
  ticket: EscrowTicketData;
  onPaymentMethodChange?: (method: EscrowTicketPaymentMethod) => void;
}

const STATUS_BADGE: Record<EscrowTicketStatus, { label: string; className: string }> = {
  pending: {
    label: "Pendiente de Recaudo",
    className: "bg-[#ddb84a]/20 text-[#8a6a12] border-[#ddb84a]/50",
  },
  held: {
    label: "Fondos en Garantía (Escrow)",
    className: "bg-[#109600]/10 text-[#109600] border-[#109600]/30",
  },
  released: {
    label: "Liquidado al Aliado",
    className: "bg-[#5d891a]/15 text-[#5d891a] border-[#5d891a]/30",
  },
  refunded: {
    label: "Reembolsado",
    className: "bg-slate-100 text-slate-700 border-slate-300",
  },
};

export function EscrowTicket({ ticket, onPaymentMethodChange }: EscrowTicketProps) {
  const [selectedMethod, setSelectedMethod] = useState<EscrowTicketPaymentMethod>(
    ticket.paymentMethod,
  );
  const [copied, setCopied] = useState(false);

  const badge = STATUS_BADGE[ticket.status];
  const rut = ticket.rutPlaceholder ?? "RUT 901.XXX.XXX-X (Kraken Digital Labs)";

  const handleMethodSelect = (method: EscrowTicketPaymentMethod) => {
    setSelectedMethod(method);
    onPaymentMethodChange?.(method);
  };

  const handleCopyReference = async () => {
    try {
      await navigator.clipboard.writeText(ticket.wompiReference);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <article
      aria-label="Ticket de Recaudo Oficial Escrow"
      className="font-lato max-w-2xl mx-auto bg-white rounded-3xl border border-[#ddb84a]/35 shadow-xl overflow-hidden"
    >
      {/* Cabecera Oficial */}
      <header className="bg-gradient-to-r from-[#109600] via-[#5d891a] to-[#109600] px-6 py-5 text-white">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#ddb84a]">
              Kraken Digital Labs · Portal Necoclí
            </p>
            <h2 className="text-xl sm:text-2xl font-black tracking-tight mt-0.5">
              Ticket de Recaudo Oficial (Escrow)
            </h2>
            <p className="text-xs text-white/85 mt-1">{rut}</p>
          </div>

          <div className="text-right">
            <span className="inline-block rounded-xl bg-white/15 border border-white/25 px-3 py-1.5 text-xs font-bold tracking-wider">
              ID: {ticket.ticketId}
            </span>
          </div>
        </div>
      </header>

      <div className="p-6 sm:p-8 space-y-6">
        {/* Estado y Referencia Wompi */}
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold ${badge.className}`}
          >
            <ShieldCheck className="w-4 h-4" aria-hidden="true" />
            {badge.label}
          </span>

          <div className="flex items-center gap-2 rounded-xl bg-slate-50 border border-slate-200 px-3 py-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Wompi Ref:
            </span>
            <code className="text-xs font-bold text-slate-900">{ticket.wompiReference}</code>
            <button
              type="button"
              onClick={() => void handleCopyReference()}
              aria-label="Copiar referencia Wompi"
              className="text-slate-500 hover:text-[#109600] transition-colors"
            >
              {copied ? (
                <CheckCircle2 className="w-3.5 h-3.5 text-[#109600]" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
            </button>
          </div>
        </div>

        {/* Datos de Reserva */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
          <div className="rounded-2xl bg-sand p-4 border border-ink/5 space-y-1.5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-ink/50">Titular</p>
            <p className="font-bold text-ink">{ticket.customerName}</p>
            <p className="text-xs text-ink/70">{ticket.customerPhone}</p>
            <p className="text-xs text-ink/70">{ticket.customerEmail}</p>
          </div>

          <div className="rounded-2xl bg-sand p-4 border border-ink/5 space-y-1.5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-ink/50">Servicio</p>
            <p className="font-bold text-ink">{ticket.serviceName}</p>
            <p className="text-xs text-ink/70">
              Fecha: <strong className="text-ink">{ticket.reservationDate}</strong>
            </p>
            <p className="text-xs text-ink/70">
              Pasajeros / Cupos: <strong className="text-ink">{ticket.guests}</strong>
            </p>
          </div>
        </div>

        {/* Desglose Contable */}
        <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-2.5 text-sm">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Desglose de Recaudo
          </p>
          <div className="flex justify-between text-slate-700">
            <span>Subtotal servicio</span>
            <span className="font-semibold">${ticket.subtotal.toLocaleString("es-CO")} COP</span>
          </div>
          <div className="flex justify-between text-slate-700">
            <span>Comisión operativa y custodia Escrow</span>
            <span className="font-semibold">${ticket.platformFee.toLocaleString("es-CO")} COP</span>
          </div>
          <div className="flex justify-between text-slate-600 text-xs">
            <span>Neto protegido para el prestador</span>
            <span>${ticket.netAmountToBusiness.toLocaleString("es-CO")} COP</span>
          </div>
          <div className="pt-2.5 border-t border-slate-200 flex items-center justify-between">
            <span className="text-sm font-black uppercase tracking-wide text-ink">
              Total a Recaudar
            </span>
            <span className="text-2xl font-black text-[#109600]">
              ${ticket.totalAmount.toLocaleString("es-CO")}{" "}
              <span className="text-xs font-bold text-ink/55">COP</span>
            </span>
          </div>
        </div>

        {/* Métodos de Pago Soportados (Nequi / Efectivo / Wompi) */}
        <div className="space-y-2.5">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Método de Pago Autorizado
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <button
              type="button"
              onClick={() => handleMethodSelect("nequi")}
              className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-bold transition-all ${
                selectedMethod === "nequi"
                  ? "border-[#109600] bg-[#109600]/10 text-[#109600] ring-1 ring-[#ddb84a]"
                  : "border-slate-200 bg-white text-slate-700 hover:border-[#5d891a]"
              }`}
            >
              <Smartphone className="w-4 h-4" aria-hidden="true" />
              <span>Nequi</span>
            </button>

            <button
              type="button"
              onClick={() => handleMethodSelect("efectivo")}
              className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-bold transition-all ${
                selectedMethod === "efectivo"
                  ? "border-[#109600] bg-[#109600]/10 text-[#109600] ring-1 ring-[#ddb84a]"
                  : "border-slate-200 bg-white text-slate-700 hover:border-[#5d891a]"
              }`}
            >
              <Banknote className="w-4 h-4" aria-hidden="true" />
              <span>Efectivo</span>
            </button>

            <button
              type="button"
              onClick={() => handleMethodSelect("wompi")}
              className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-bold transition-all ${
                selectedMethod === "wompi"
                  ? "border-[#109600] bg-[#109600]/10 text-[#109600] ring-1 ring-[#ddb84a]"
                  : "border-slate-200 bg-white text-slate-700 hover:border-[#5d891a]"
              }`}
            >
              <ShieldCheck className="w-4 h-4" aria-hidden="true" />
              <span>Wompi Webhook</span>
            </button>
          </div>
        </div>

        {/* Pie y Acción de Impresión */}
        <footer className="pt-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
          <span>
            Reserva #{ticket.reservationId} · Emitido {ticket.createdAt}
          </span>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#109600] hover:bg-[#5d891a] text-white px-4 py-2 font-bold transition-colors print:hidden"
          >
            <Printer className="w-3.5 h-3.5" aria-hidden="true" />
            Imprimir Ticket
          </button>
        </footer>
      </div>
    </article>
  );
}
