"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { DocumentUploadField } from "@/components/mobility/document-upload-field";
import { registerFleetVehicleAction } from "@/lib/fleet/fleet-actions";
import { getRequiredVehicleDocuments, VEHICLE_DOCUMENT_LABELS } from "@/lib/fleet/fleet-service";
import {
  type MobilityDocumentRef,
  VEHICLE_CATEGORIES,
  VEHICLE_CATEGORY_IDS,
  type VehicleCategoryId,
} from "@/types/mobility";

const INPUT_CLASS =
  "w-full rounded-xl border border-ink/15 bg-white px-3 py-2.5 text-sm text-ink focus:border-teal focus:outline-none focus:ring-2 focus:ring-teal/40";

export function FleetVehicleForm({ companyId }: { companyId: string }) {
  const router = useRouter();
  const [category, setCategory] = useState<VehicleCategoryId>("motocarro");
  const [fields, setFields] = useState({
    brand_model: "",
    color: "",
    plate_or_serial: "",
    capacity: "1",
    soat_expires_at: "",
  });
  const [photo, setPhoto] = useState<MobilityDocumentRef | null>(null);
  const [documents, setDocuments] = useState<Record<string, MobilityDocumentRef>>({});
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const profile = VEHICLE_CATEGORIES[category];
  const required = getRequiredVehicleDocuments(category);

  function handleChange(event: React.ChangeEvent<HTMLInputElement>) {
    setFields((prev) => ({ ...prev, [event.target.name]: event.target.value }));
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!photo) {
      setMessage({ ok: false, text: "Carga la foto del vehículo." });
      return;
    }
    setPending(true);
    setMessage(null);

    const requiredDocuments = Object.fromEntries(
      required.flatMap((id) => (documents[id] ? [[id, documents[id]]] : [])),
    );
    const result = await registerFleetVehicleAction({
      company_id: companyId,
      category,
      brand_model: fields.brand_model,
      color: fields.color,
      plate_or_serial: fields.plate_or_serial,
      capacity: Number(fields.capacity),
      photo,
      documents: requiredDocuments,
      ...(fields.soat_expires_at ? { soat_expires_at: fields.soat_expires_at } : {}),
    });
    setPending(false);

    if (result.success) {
      setMessage({ ok: true, text: "Vehículo enviado a verificación." });
      setFields({ brand_model: "", color: "", plate_or_serial: "", capacity: "1", soat_expires_at: "" });
      setPhoto(null);
      setDocuments({});
      router.refresh();
    } else {
      setMessage({ ok: false, text: result.error });
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4 rounded-2xl border border-ink/10 bg-sand/30 p-4">
      <h3 className="font-bold text-ink">Registrar vehículo</h3>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className="text-sm font-semibold text-ink">
          Categoría
          <select
            value={category}
            onChange={(event) => {
              setCategory(event.target.value as VehicleCategoryId);
              setDocuments({});
            }}
            className={`${INPUT_CLASS} mt-1`}
          >
            {VEHICLE_CATEGORY_IDS.map((id) => (
              <option key={id} value={id}>
                {VEHICLE_CATEGORIES[id].label}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm font-semibold text-ink">
          Marca / modelo
          <input name="brand_model" required value={fields.brand_model} onChange={handleChange} className={`${INPUT_CLASS} mt-1`} />
        </label>
        <label className="text-sm font-semibold text-ink">
          Color
          <input name="color" required value={fields.color} onChange={handleChange} className={`${INPUT_CLASS} mt-1`} />
        </label>
        <label className="text-sm font-semibold text-ink">
          {profile.requiresPlate ? "Placa" : "Serial"}
          <input name="plate_or_serial" required value={fields.plate_or_serial} onChange={handleChange} className={`${INPUT_CLASS} mt-1`} />
        </label>
        <label className="text-sm font-semibold text-ink">
          Capacidad (máx. {profile.suggestedCapacity})
          <input
            name="capacity"
            type="number"
            min={1}
            max={profile.suggestedCapacity}
            required
            value={fields.capacity}
            onChange={handleChange}
            className={`${INPUT_CLASS} mt-1`}
          />
        </label>
      </div>

      <div className="space-y-3" key={category}>
        <DocumentUploadField
          scope="company"
          docType="vehicle_photo"
          label="Foto del vehículo"
          accept="image/jpeg,image/png,image/webp"
          onUploaded={setPhoto}
        />
        {required.map((id) => (
          <DocumentUploadField
            key={id}
            scope="company"
            docType={id}
            label={VEHICLE_DOCUMENT_LABELS[id]}
            onUploaded={(uploaded) => setDocuments((prev) => ({ ...prev, [id]: uploaded }))}
          />
        ))}
        {required.includes("soat") && (
          <label className="block text-sm font-semibold text-ink">
            Vencimiento del SOAT
            <input
              name="soat_expires_at"
              type="date"
              required
              value={fields.soat_expires_at}
              onChange={handleChange}
              className={`${INPUT_CLASS} mt-1`}
            />
          </label>
        )}
      </div>

      {message && (
        <p className={`rounded-xl p-3 text-sm ${message.ok ? "bg-green-50 text-green-700" : "bg-red-50 text-red-700"}`}>
          {message.text}
        </p>
      )}
      <button
        type="submit"
        disabled={pending}
        className="w-full rounded-xl bg-teal py-3 font-bold text-white hover:bg-teal/90 disabled:opacity-50"
      >
        {pending ? "Enviando..." : "Enviar a verificación"}
      </button>
    </form>
  );
}
