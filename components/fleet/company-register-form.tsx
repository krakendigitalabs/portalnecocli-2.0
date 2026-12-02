"use client";

import Link from "next/link";
import { useState } from "react";
import {
  DocumentUploadField,
  type UploadedMobilityDocument,
} from "@/components/mobility/document-upload-field";

type CompanyDocumentId = "rut" | "chamber_of_commerce" | "rep_id" | "policy";

const DOCUMENT_FIELDS: { id: CompanyDocumentId; label: string; required: boolean }[] = [
  { id: "rut", label: "RUT", required: true },
  { id: "chamber_of_commerce", label: "Cámara de Comercio vigente", required: true },
  { id: "rep_id", label: "Cédula del representante legal", required: true },
  { id: "policy", label: "Póliza RCE/RCC (opcional)", required: false },
];

const INPUT_CLASS =
  "w-full rounded-xl border border-ink/15 bg-white px-4 py-3 text-ink placeholder:text-ink/40 focus:border-teal focus:outline-none focus:ring-2 focus:ring-teal/50";

export function CompanyRegisterForm({ defaultEmail }: { defaultEmail: string }) {
  const [fields, setFields] = useState({
    legal_name: "",
    nit: "",
    representative_name: "",
    phone: "",
    email: defaultEmail,
  });
  const [documents, setDocuments] = useState<
    Partial<Record<CompanyDocumentId, UploadedMobilityDocument>>
  >({});
  const [accepted, setAccepted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function handleChange(event: React.ChangeEvent<HTMLInputElement>) {
    setFields((prev) => ({ ...prev, [event.target.name]: event.target.value }));
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);

    if (!DOCUMENT_FIELDS.every((field) => !field.required || documents[field.id])) {
      setError("Debes cargar el RUT, la Cámara de Comercio y la cédula del representante.");
      return;
    }
    if (!accepted) {
      setError("Debes aceptar el Acuerdo Marco para continuar.");
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch("/api/fleet/companies/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...fields, documents, accepted_terms_at: true }),
      });
      if (!response.ok) {
        const data = (await response.json()) as { error?: string };
        throw new Error(data.error ?? "No se pudo registrar la empresa.");
      }
      setSuccess(true);
    } catch (submitError: unknown) {
      setError(submitError instanceof Error ? submitError.message : "Error al registrar.");
    } finally {
      setSubmitting(false);
    }
  }

  if (success) {
    return (
      <div className="px-6 py-12 text-center">
        <div className="mb-4 text-6xl">🏢</div>
        <h3 className="mb-2 text-2xl font-bold text-ink">¡Solicitud enviada!</h3>
        <p className="mx-auto mb-8 max-w-md text-ink/70">
          Revisaremos los documentos de tu empresa. Cuando sea aprobada podrás registrar tus
          vehículos y conductores desde el Panel de Flota.
        </p>
        <Link
          href="/fleet"
          className="inline-block rounded-2xl bg-teal px-8 py-4 text-lg font-bold text-white shadow-lg shadow-teal/25 transition-all hover:bg-teal/90"
        >
          Ir al Panel de Flota
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="mx-auto max-w-lg space-y-5">
      <div>
        <label htmlFor="legal_name" className="mb-1.5 block text-sm font-semibold text-ink">
          Razón social
        </label>
        <input
          id="legal_name"
          name="legal_name"
          required
          minLength={3}
          value={fields.legal_name}
          onChange={handleChange}
          className={INPUT_CLASS}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="nit" className="mb-1.5 block text-sm font-semibold text-ink">
            NIT
          </label>
          <input
            id="nit"
            name="nit"
            required
            inputMode="numeric"
            placeholder="900123456-7"
            value={fields.nit}
            onChange={handleChange}
            className={INPUT_CLASS}
          />
        </div>
        <div>
          <label
            htmlFor="representative_name"
            className="mb-1.5 block text-sm font-semibold text-ink"
          >
            Representante legal
          </label>
          <input
            id="representative_name"
            name="representative_name"
            required
            minLength={3}
            value={fields.representative_name}
            onChange={handleChange}
            className={INPUT_CLASS}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="phone" className="mb-1.5 block text-sm font-semibold text-ink">
            Teléfono WhatsApp
          </label>
          <input
            id="phone"
            name="phone"
            type="tel"
            required
            value={fields.phone}
            onChange={handleChange}
            className={INPUT_CLASS}
          />
        </div>
        <div>
          <label htmlFor="email" className="mb-1.5 block text-sm font-semibold text-ink">
            Correo
          </label>
          <input
            id="email"
            name="email"
            type="email"
            required
            value={fields.email}
            onChange={handleChange}
            className={INPUT_CLASS}
          />
        </div>
      </div>

      <section className="space-y-3 rounded-2xl bg-sand/30 p-4">
        <div>
          <h3 className="font-bold text-ink">Documentos de la empresa</h3>
          <p className="text-xs text-ink/55">
            Se almacenan de forma privada y solo son visibles para la verificación autorizada.
          </p>
        </div>
        {DOCUMENT_FIELDS.map((field) => (
          <DocumentUploadField
            key={field.id}
            scope="company"
            docType={field.id}
            label={field.label}
            required={field.required}
            onUploaded={(uploaded) => setDocuments((prev) => ({ ...prev, [field.id]: uploaded }))}
          />
        ))}
      </section>

      <label className="flex items-start gap-3 rounded-xl border border-ink/10 bg-white p-4 text-sm text-ink/75">
        <input
          type="checkbox"
          checked={accepted}
          onChange={(event) => setAccepted(event.target.checked)}
          className="mt-1 h-4 w-4 accent-teal"
        />
        <span>
          Acepto el Acuerdo Marco de Intermediación Tecnológica, Modelo de Arrendamiento y Comisión
          del 10%.
        </span>
      </label>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <button
        type="submit"
        disabled={submitting}
        className="w-full rounded-2xl bg-teal py-4 text-lg font-bold text-white shadow-lg shadow-teal/25 transition-all hover:bg-teal/90 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {submitting ? "Enviando..." : "Registrar empresa"}
      </button>
    </form>
  );
}
