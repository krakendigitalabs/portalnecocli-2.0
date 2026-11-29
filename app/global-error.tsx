"use client";

import { useEffect } from "react";

interface GlobalErrorProps {
    error: Error & { digest?: string };
    reset: () => void;
}

export default function GlobalError({ error, reset }: GlobalErrorProps) {
    useEffect(() => {
        const payload = JSON.stringify({
            name: error.name || "GlobalClientError",
            message: error.message || "Error inesperado en la interfaz",
            stack: error.stack || "",
            digest: error.digest,
            route: typeof window !== "undefined" ? window.location.pathname : "unknown",
        });

        fetch("/api/monitoring/error", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: payload,
            keepalive: true,
        }).catch(() => { });
    }, [error]);

    return (
        <html lang="es">
            <body className="min-h-screen bg-slate-50 text-slate-900 flex items-center justify-center p-6 font-sans">
                <div className="max-w-md w-full bg-white border border-slate-200 rounded-2xl p-8 text-center shadow-sm">
                    <h1 className="text-2xl font-bold text-[#0f2e21] mb-3">
                        Algo no salió como esperábamos
                    </h1>
                    <p className="text-slate-600 text-sm mb-6">
                        Nuestro equipo ya recibió el aviso automáticamente. Puedes reintentar o volver al inicio
                        de Portal Necoclí.
                    </p>
                    <div className="flex items-center justify-center gap-3">
                        <button
                            type="button"
                            onClick={() => reset()}
                            className="px-5 py-2.5 rounded-xl bg-emerald-700 text-white text-sm font-semibold hover:bg-emerald-800 transition-colors cursor-pointer"
                        >
                            Reintentar
                        </button>
                        <a
                            href="/"
                            className="px-5 py-2.5 rounded-xl border border-slate-300 text-slate-700 text-sm font-semibold hover:bg-slate-100 transition-colors"
                        >
                            Ir al inicio
                        </a>
                    </div>
                </div>
            </body>
        </html>
    );
}