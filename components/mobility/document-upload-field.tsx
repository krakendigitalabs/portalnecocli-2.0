"use client";

import { useState } from "react";

export type UploadedMobilityDocument = {
  storagePath: string;
  resourceType: "raw" | "image";
  format: string;
};

type DocumentUploadFieldProps = {
  label: string;
  docType: string;
  scope?: "driver" | "company";
  required?: boolean;
  accept?: string;
  onUploaded: (document: UploadedMobilityDocument) => void;
};

export function DocumentUploadField({
  label,
  docType,
  scope = "driver",
  required = true,
  accept = "image/jpeg,image/png,image/webp,application/pdf",
  onUploaded,
}: DocumentUploadFieldProps) {
  const [status, setStatus] = useState<"idle" | "uploading" | "uploaded" | "error">("idle");
  const [error, setError] = useState<string | null>(null);

  async function handleChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setStatus("uploading");
    setError(null);

    try {
      const body = new FormData();
      body.append("file", file);
      body.append("scope", scope);
      body.append("docType", docType);
      const response = await fetch("/api/mobility/documents/upload", { method: "POST", body });
      const result = (await response.json()) as UploadedMobilityDocument & { error?: string };
      if (!response.ok || !result.storagePath) {
        throw new Error(result.error ?? "No se pudo cargar el archivo.");
      }
      onUploaded(result);
      setStatus("uploaded");
    } catch (uploadError: unknown) {
      setStatus("error");
      setError(uploadError instanceof Error ? uploadError.message : "Error al cargar el archivo.");
    }
  }

  return (
    <div className="rounded-xl border border-ink/10 bg-white p-3">
      <label className="block text-sm font-semibold text-ink">
        {label}
        <input
          type="file"
          required={required && status !== "uploaded"}
          accept={accept}
          onChange={handleChange}
          className="mt-2 block w-full text-sm text-ink/65 file:mr-3 file:rounded-lg file:border-0 file:bg-teal/10 file:px-3 file:py-2 file:font-semibold file:text-teal"
        />
      </label>
      <p className="mt-1 text-xs text-ink/50">JPG, PNG, WEBP o PDF · máximo 5 MB</p>
      {status === "uploading" && <p className="mt-1 text-xs text-teal">Cargando documento...</p>}
      {status === "uploaded" && <p className="mt-1 text-xs text-emerald-700">Documento cargado.</p>}
      {error && <p className="mt-1 text-xs text-red-600">{error}</p>}
    </div>
  );
}
