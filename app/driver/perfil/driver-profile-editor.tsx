"use client";

import { Car, Check, MapPin, Pencil, Phone, ShieldCheck, User, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { updateDriverProfileAction } from "./actions";

interface DriverProfileEditorProps {
  fullName: string;
  phoneNumber: string;
  address: string;
  vehicleType: string;
  vehiclePlate: string;
  vehicleDescription: string;
  identificationNumber: string;
}

export function DriverProfileEditor({
  fullName: initialFullName,
  phoneNumber: initialPhone,
  address: initialAddress,
  vehicleType,
  vehiclePlate: initialPlate,
  vehicleDescription: initialDescription,
  identificationNumber,
}: DriverProfileEditorProps) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [fullName, setFullName] = useState(initialFullName);
  const [phoneNumber, setPhoneNumber] = useState(initialPhone);
  const [address, setAddress] = useState(initialAddress);
  const [vehiclePlate, setVehiclePlate] = useState(initialPlate);
  const [vehicleDescription, setVehicleDescription] = useState(initialDescription);
  const [message, setMessage] = useState<{ type: "ok" | "error"; text: string } | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleCancel() {
    setFullName(initialFullName);
    setPhoneNumber(initialPhone);
    setAddress(initialAddress);
    setVehiclePlate(initialPlate);
    setVehicleDescription(initialDescription);
    setMessage(null);
    setEditing(false);
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage(null);

    startTransition(async () => {
      const result = await updateDriverProfileAction({
        fullName,
        phoneNumber,
        address,
        vehiclePlate,
        vehicleDescription,
      });

      if (result.success) {
        setMessage({ type: "ok", text: "Datos actualizados correctamente." });
        setEditing(false);
        router.refresh();
      } else {
        setMessage({ type: "error", text: result.error });
      }
    });
  }

  return (
    <section className="rounded-3xl border border-white/10 bg-[#151A25] p-5 shadow-lg">
      <div className="mb-4 flex items-center justify-between gap-2">
        <h3 className="text-sm font-bold uppercase tracking-widest text-white/60">
          Datos del conductor
        </h3>
        {!editing ? (
          <button
            type="button"
            onClick={() => {
              setMessage(null);
              setEditing(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-400/30 bg-emerald-500/15 px-3 py-1.5 text-xs font-bold text-emerald-300 transition hover:bg-emerald-500/25"
          >
            <Pencil className="h-3.5 w-3.5" />
            Editar
          </button>
        ) : (
          <button
            type="button"
            onClick={handleCancel}
            disabled={isPending}
            className="inline-flex items-center gap-1 rounded-xl border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-bold text-white/70 transition hover:bg-white/10"
          >
            <X className="h-3.5 w-3.5" />
            Cancelar
          </button>
        )}
      </div>

      {message && (
        <div
          role="status"
          className={`mb-4 rounded-2xl px-3.5 py-2.5 text-xs font-semibold ${
            message.type === "ok"
              ? "border border-emerald-400/30 bg-emerald-500/15 text-emerald-200"
              : "border border-red-400/30 bg-red-500/15 text-red-200"
          }`}
        >
          {message.text}
        </div>
      )}

      {editing ? (
        <form onSubmit={handleSubmit} className="space-y-4">
          <label className="block space-y-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-white/55">
              Nombre completo
            </span>
            <input
              type="text"
              required
              value={fullName}
              onChange={(event) => setFullName(event.target.value)}
              className="w-full rounded-2xl border border-white/10 bg-[#0D111A] px-3.5 py-2.5 text-sm font-semibold text-white outline-none focus:border-emerald-400/60"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-white/55">
              Teléfono / WhatsApp
            </span>
            <input
              type="tel"
              inputMode="tel"
              required
              placeholder="3001234567"
              value={phoneNumber}
              onChange={(event) => setPhoneNumber(event.target.value)}
              className="w-full rounded-2xl border border-white/10 bg-[#0D111A] px-3.5 py-2.5 text-sm font-semibold text-white outline-none focus:border-emerald-400/60"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-white/55">
              Dirección / Barrio en Necoclí
            </span>
            <input
              type="text"
              placeholder="Ej. Barrio Centro, Calle 45..."
              value={address}
              onChange={(event) => setAddress(event.target.value)}
              className="w-full rounded-2xl border border-white/10 bg-[#0D111A] px-3.5 py-2.5 text-sm font-semibold text-white outline-none focus:border-emerald-400/60"
            />
          </label>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block space-y-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider text-white/55">
                Placa del vehículo
              </span>
              <input
                type="text"
                required
                value={vehiclePlate}
                onChange={(event) => setVehiclePlate(event.target.value.toUpperCase())}
                className="w-full rounded-2xl border border-white/10 bg-[#0D111A] px-3.5 py-2.5 font-mono text-sm font-semibold uppercase text-white outline-none focus:border-emerald-400/60"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider text-white/55">
                Color / Modelo (opcional)
              </span>
              <input
                type="text"
                placeholder="Ej. Bajaj rojo 2024"
                value={vehicleDescription}
                onChange={(event) => setVehicleDescription(event.target.value)}
                className="w-full rounded-2xl border border-white/10 bg-[#0D111A] px-3.5 py-2.5 text-sm font-semibold text-white outline-none focus:border-emerald-400/60"
              />
            </label>
          </div>

          <p className="text-[11px] text-white/45">
            Cédula ({identificationNumber}) y categoría ({vehicleType}) solo pueden ser modificadas
            por soporte para mantener tu verificación activa.
          </p>

          <button
            type="submit"
            disabled={isPending}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-400 py-3 text-sm font-black text-[#042216] transition hover:bg-emerald-300 disabled:opacity-50"
          >
            <Check className="h-4 w-4" />
            {isPending ? "Guardando cambios..." : "Guardar cambios"}
          </button>
        </form>
      ) : (
        <div className="space-y-4">
          <div className="flex items-center gap-4 border-b border-white/5 pb-4">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-500/10">
              <User className="h-5 w-5 text-emerald-400" />
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-widest text-white/40">Nombre</p>
              <p className="font-semibold">{fullName}</p>
            </div>
          </div>

          <div className="flex items-center gap-4 border-b border-white/5 pb-4">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-blue-500/10">
              <Phone className="h-5 w-5 text-blue-400" />
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-widest text-white/40">Teléfono</p>
              <p className="font-semibold">{phoneNumber || "Sin registrar"}</p>
            </div>
          </div>

          <div className="flex items-center gap-4 border-b border-white/5 pb-4">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-amber-500/10">
              <MapPin className="h-5 w-5 text-amber-400" />
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-widest text-white/40">
                Dirección / Barrio
              </p>
              <p className="font-semibold">{address || "Sin registrar"}</p>
            </div>
          </div>

          <div className="flex items-center gap-4 border-b border-white/5 pb-4">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-purple-500/10">
              <Car className="h-5 w-5 text-purple-400" />
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-widest text-white/40">Vehículo</p>
              <p className="font-semibold capitalize">{vehicleType}</p>
              <div className="mt-1 flex flex-wrap items-center gap-2">
                <span className="inline-block rounded bg-white/5 px-2 py-0.5 font-mono text-xs text-white/75">
                  {vehiclePlate}
                </span>
                {vehicleDescription && (
                  <span className="text-xs text-white/60">{vehicleDescription}</span>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-500/10">
              <ShieldCheck className="h-5 w-5 text-emerald-400" />
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-widest text-white/40">
                Identificación
              </p>
              <p className="font-semibold">CC: {identificationNumber}</p>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
