"use client";

import { useState } from "react";
import type { ViewerDocument } from "@/lib/mobility/document-labels";

/**
 * Abre documentos privados mediante una URL firmada temporal (15 min) emitida por
 * `GET /api/mobility/documents/signed-url`. Nunca expone rutas públicas permanentes.
 */
export function AdminDocumentViewer({ documents }: { documents: ViewerDocument[] }) {
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function openDocument({ id, document }: ViewerDocument) {
    setLoadingId(id);
    setError(null);
    try {
      const query = new URLSearchParams({
        path: document.storagePath,
        resourceType: document.resourceType,
        format: document.format,
      });
      const response = await fetch(`/api/mobility/documents/signed-url?${query.toString()}`);
      const result = (await response.json()) as { url?: string; error?: string };
      if (!response.ok || !result.url) {
        throw new Error(result.error ?? "No se pudo abrir el documento.");
      }
      window.open(result.url, "_blank", "noopener,noreferrer");
    } catch (openError: unknown) {
      setError(openError instanceof Error ? openError.message : "Error al abrir el documento.");
    } finally {
      setLoadingId(null);
    }
  }

  if (documents.length === 0) {
    return <p className="text-xs text-ink/45">Sin documentos cargados.</p>;
  }

  return (
    <div>
      <div className="flex flex-wrap gap-2">
        {documents.map((item) => (
          <button
            key={item.id}
            type="button"
            disabled={loadingId === item.id}
            onClick={() => openDocument(item)}
            className="rounded-lg border border-teal/30 bg-teal/5 px-2.5 py-1 text-[11px] font-bold text-teal hover:bg-teal/10 disabled:opacity-50"
          >
            {loadingId === item.id ? "Abriendo..." : `📄 ${item.label}`}
          </button>
        ))}
      </div>
      <p className="mt-1 text-[10px] text-ink/40">El enlace temporal expira a los 15 minutos.</p>
      {error && <p className="mt-1 text-xs text-red-600">{error}</p>}
    </div>
  );
}
