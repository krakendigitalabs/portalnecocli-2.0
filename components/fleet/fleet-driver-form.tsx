"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { DocumentUploadField } from "@/components/mobility/document-upload-field";
import { linkFleetDriverAction } from "@/lib/fleet/fleet-actions";
import type { MobilityDocumentRef } from "@/types/mobility";

const INPUT_CLASS =
  "mt-1 w-full rounded-xl border border-ink/15 bg-white px-3 py-2.5 text-sm text-ink focus:border-teal focus:outline-none focus:ring-2 focus:ring-teal/40";

export function FleetDriverForm({ companyId }: { companyId: string }) {
  const router = useRouter();
  const [fields, setFields] = useState({
    full_name: "",
    document_id: "",
    phone: "",
    email: "",
    address: "",
  });
  const [license, setLicense] = useState<MobilityDocumentRef | null>(null);
  const [idDoc, setIdDoc] = useState<MobilityDocumentRef | null>(null);
  const [soat, setSoat] = useState<MobilityDocumentRef | null>(null);
  const [techInspection, setTechInspection] = useState<MobilityDocumentRef | null>(null);
  const [selfie, setSelfie] = useState<MobilityDocumentRef | null>(null);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  function handleChange(event: React.ChangeEvent<HTMLInputElement>) {
    setFields((prev) => ({ ...prev, [event.target.name]: event.target.value }));
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!license || !idDoc || !soat || !techInspection || !selfie) {
      setMessage({
        ok: false,
        text: "Carga todos los documentos: pase de conducción, cédula, SOAT, técnico-mecánica y selfie.",
      });
      return;
    }
    setPending(true);
    setMessage(null);
    let result;
    try {
      result = await linkFleetDriverAction({
        company_id: companyId,
        ...fields,
        documents: {
          driver_license: license,
          id_document: idDoc,
          soat,
          tech_inspection: techInspection,
          selfie,
        },
      });
    } catch (err) {
      setMessage({
        ok: false,
        text: err instanceof Error ? err.message : "Error de conexión con el servidor. Recarga la página e intenta de nuevo.",
      });
      return;
    } finally {
      setPending(false);
    }

    if (result.success) {
      setMessage({
        ok: true,
        text: "Conductor vinculado a la base de datos. Ya puede entrar con su correo desde su celular a /driver.",
      });
      setFields({ full_name: "", document_id: "", phone: "", email: "", address: "" });
      setLicense(null);
      setIdDoc(null);
      setSoat(null);
      setTechInspection(null);
      setSelfie(null);
      router.refresh();
    } else {
      setMessage({ ok: false, text: result.error });
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4 rounded-2xl border border-ink/10 bg-sand/30 p-4">
      <h3 className="font-bold text-ink">Vincular conductor</h3>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className="text-sm font-semibold text-ink">
          Nombre completo
          <input name="full_name" required value={fields.full_name} onChange={handleChange} className={INPUT_CLASS} />
        </label>
        <label className="text-sm font-semibold text-ink">
          Cédula
          <input name="document_id" required inputMode="numeric" pattern="[0-9]{5,15}" value={fields.document_id} onChange={handleChange} className={INPUT_CLASS} />
        </label>
        <label className="text-sm font-semibold text-ink">
          Teléfono
          <input name="phone" type="tel" required value={fields.phone} onChange={handleChange} className={INPUT_CLASS} />
        </label>
        <label className="text-sm font-semibold text-ink">
          Correo electrónico (acceso desde celular)
          <input name="email" type="email" required value={fields.email} onChange={handleChange} className={INPUT_CLASS} />
        </label>
        <label className="text-sm font-semibold text-ink sm:col-span-2">
          Dirección de vivienda
          <input name="address" required placeholder="Ej. Barrio El Centro, Cra 40 # 45-12" value={fields.address} onChange={handleChange} className={INPUT_CLASS} />
        </label>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <DocumentUploadField scope="company" docType="driver_license" label="Pase de conducción" onUploaded={setLicense} />
        <DocumentUploadField scope="company" docType="id_document" label="Cédula (documento)" onUploaded={setIdDoc} />
        <DocumentUploadField scope="company" docType="soat" label="SOAT" onUploaded={setSoat} />
        <DocumentUploadField scope="company" docType="tech_inspection" label="Revisión técnico-mecánica" onUploaded={setTechInspection} />
      </div>
      <DocumentUploadField scope="company" docType="selfie" label="Selfie del conductor" accept="image/jpeg,image/png,image/webp" onUploaded={setSelfie} />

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
        {pending ? "Vinculando..." : "Vincular conductor"}
      </button>
    </form>
  );
}
