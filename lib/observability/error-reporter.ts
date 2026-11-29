import "server-only";
import { randomUUID } from "node:crypto";
import { getFirebaseAdminFirestore, hasFirebaseAdminConfig } from "@/lib/firebase/admin";

export interface SystemErrorInput {
    source: "server" | "client";
    error: unknown;
    route?: string;
    method?: string;
    routeType?: string;
    routerKind?: string;
    userAgent?: string;
    digest?: string;
}

interface NormalizedError {
    name: string;
    message: string;
    stack: string;
    digest?: string;
}

const ALERT_COOLDOWN_MS = 5 * 60 * 1000;
const recentAlerts = new Map<string, number>();

function normalizeError(error: unknown, fallbackDigest?: string): NormalizedError {
    if (error instanceof Error) {
        const withDigest = error as Error & { digest?: string };
        return {
            name: error.name || "Error",
            message: (error.message || "Error sin mensaje").slice(0, 1000),
            stack: (error.stack || "").slice(0, 4000),
            digest: withDigest.digest ?? fallbackDigest,
        };
    }

    if (typeof error === "object" && error !== null) {
        const rec = error as Record<string, unknown>;
        return {
            name: typeof rec.name === "string" ? rec.name.slice(0, 120) : "UnknownError",
            message:
                typeof rec.message === "string"
                    ? rec.message.slice(0, 1000)
                    : JSON.stringify(rec).slice(0, 1000),
            stack: typeof rec.stack === "string" ? rec.stack.slice(0, 4000) : "",
            digest: typeof rec.digest === "string" ? rec.digest : fallbackDigest,
        };
    }

    return {
        name: "UnknownError",
        message: String(error).slice(0, 1000),
        stack: "",
        digest: fallbackDigest,
    };
}

function shouldNotify(fingerprint: string): boolean {
    const now = Date.now();
    const last = recentAlerts.get(fingerprint);
    if (last && now - last < ALERT_COOLDOWN_MS) {
        return false;
    }
    recentAlerts.set(fingerprint, now);
    return true;
}

export async function reportSystemError(input: SystemErrorInput): Promise<void> {
    const normalized = normalizeError(input.error, input.digest);
    const id = `ERR-${Date.now()}-${randomUUID().slice(0, 6).toUpperCase()}`;
    const environment = process.env.VERCEL_ENV || process.env.NODE_ENV || "development";
    const createdAt = new Date().toISOString();

    const record = {
        id,
        source: input.source,
        environment,
        name: normalized.name,
        message: normalized.message,
        stack: normalized.stack,
        ...(normalized.digest ? { digest: normalized.digest } : {}),
        route: input.route || "unknown",
        ...(input.method ? { method: input.method } : {}),
        ...(input.routeType ? { routeType: input.routeType } : {}),
        ...(input.routerKind ? { routerKind: input.routerKind } : {}),
        ...(input.userAgent ? { userAgent: input.userAgent.slice(0, 300) } : {}),
        createdAt,
    };

    // 1. Log JSON estructurado (indexado automáticamente por Vercel Logs)
    console.error("[Observability]", JSON.stringify(record));

    // 2. Persistencia en Firestore (colección system_errors, solo servidor)
    if (hasFirebaseAdminConfig()) {
        try {
            const db = getFirebaseAdminFirestore();
            await db.collection("system_errors").doc(id).set(record);
        } catch (dbErr) {
            console.error("[Observability] No se pudo guardar en Firestore:", dbErr);
        }
    }

    // 3. Alertas en tiempo real (enfriamiento de 5 min por error repetido)
    const fingerprint = `${record.source}:${record.route}:${record.name}:${record.message.slice(0, 80)}`;
    if (!shouldNotify(fingerprint)) {
        return;
    }

    // 3a. Webhook opcional (Discord, Slack, Better Stack o Telegram)
    const webhookUrl = process.env.ERROR_WEBHOOK_URL?.trim();
    if (webhookUrl) {
        try {
            await fetch(webhookUrl, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                signal: AbortSignal.timeout(4000),
                body: JSON.stringify({
                    content: `🚨 [${environment}] ${record.source.toUpperCase()} error en ${record.route}: ${record.message}`,
                    error: record,
                }),
            });
        } catch (whErr) {
            console.error("[Observability] Error enviando webhook:", whErr);
        }
    }

    // 3b. Alerta por correo vía Resend en producción
    const alertEmail = process.env.ERROR_ALERT_EMAIL?.trim() || "portalnecocli@gmail.com";
    if (environment === "production" && process.env.RESEND_API_KEY) {
        try {
            const { Resend } = await import("resend");
            const resend = new Resend(process.env.RESEND_API_KEY);
            await resend.emails.send({
                from: "Portal Necoclí Alertas <reservas@portalnecocli.com>",
                to: [alertEmail],
                subject: `🚨 Error ${record.source.toUpperCase()} en ${record.route} (${id})`,
                html: `
          <div style="font-family:Inter,Arial,sans-serif;max-width:600px;margin:0 auto;padding:20px;border:1px solid #fecaca;border-radius:12px;">
            <h2 style="color:#b91c1c;margin-top:0;">Incidente detectado en Portal Necoclí</h2>
            <p><strong>ID:</strong> ${record.id}</p>
            <p><strong>Origen:</strong> ${record.source} · <strong>Entorno:</strong> ${record.environment}</p>
            <p><strong>Ruta:</strong> ${record.route} ${record.method ? `(${record.method})` : ""}</p>
            <p><strong>Error:</strong> ${record.name}: ${record.message}</p>
            <p><strong>Fecha:</strong> ${record.createdAt}</p>
            ${record.stack ? `<pre style="background:#0f172a;color:#f8fafc;padding:12px;border-radius:8px;overflow:auto;font-size:12px;">${record.stack.replace(/</g, "&lt;")}</pre>` : ""}
          </div>
        `,
            });
        } catch (mailErr) {
            console.error("[Observability] Error enviando alerta por correo:", mailErr);
        }
    }
}