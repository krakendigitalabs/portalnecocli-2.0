import { sendEmail } from "@/lib/email/resend";
import { escapeHtml } from "@/lib/security/html";

const FALLBACK_ADMIN_EMAIL = "portalnecocli@gmail.com";
const BASE_URL = "https://tours.portalnecocli.com";

type AccountType = "Turista" | "Comercio" | "Conductor" | "Empresa";

type AccountEmailInput = {
  email: string;
  name: string;
  type: AccountType;
};

function adminEmail(): string {
  return process.env.ADMIN_NOTIFICATION_EMAIL?.trim() || FALLBACK_ADMIN_EMAIL;
}

function shell(title: string, content: string): string {
  return `
    <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;padding:20px;border:1px solid #e5e7eb;border-radius:10px;">
      <h2 style="color:#0f2e21;">${escapeHtml(title)}</h2>
      ${content}
      <p style="margin-top:30px;font-size:12px;color:#6b7280;">Portal Necoclí / Kraken Digital Labs</p>
    </div>`;
}

async function safeSend(options: Parameters<typeof sendEmail>[0], context: string): Promise<void> {
  if (!process.env.RESEND_API_KEY) {
    console.warn(`[AccountEmail] RESEND_API_KEY no configurada; se omite ${context}.`);
    return;
  }

  try {
    await sendEmail(options);
  } catch (error: unknown) {
    console.error(
      `[AccountEmail] Error enviando ${context}:`,
      error instanceof Error ? error.message : error,
    );
  }
}

export async function sendAccountCreatedEmails({ email, name, type }: AccountEmailInput) {
  const safeName = escapeHtml(name);
  const safeType = escapeHtml(type);
  await safeSend(
    {
      to: email,
      subject: `Confirmación de registro como ${type} | Portal Necoclí`,
      html: shell(
        `¡Hola, ${safeName}!`,
        `<p>Recibimos correctamente tu registro como <strong>${safeType}</strong>.</p>
         <p>El equipo de Portal Necoclí / Kraken Digital revisará la información cuando aplique y te notificará los siguientes pasos.</p>`,
      ),
    },
    `confirmación para ${email}`,
  );
  await safeSend(
    {
      to: adminEmail(),
      subject: `Nuevo registro de ${type} en Portal Necoclí`,
      html: shell(
        "Nueva cuenta o solicitud recibida",
        `<p><strong>Tipo:</strong> ${safeType}</p>
         <p><strong>Nombre:</strong> ${safeName}</p>
         <p><strong>Correo:</strong> ${escapeHtml(email)}</p>`,
      ),
    },
    `alerta interna de ${type}`,
  );
}

export async function sendAccountDecisionEmail(options: {
  email: string;
  name: string;
  type: "Conductor" | "Empresa";
  approved: boolean;
  reason?: string;
}) {
  const destination = options.type === "Conductor" ? "/driver" : "/fleet";
  const reason = escapeHtml(
    options.reason?.trim().slice(0, 300) ||
      "No cumple con los requisitos actuales de la plataforma.",
  );
  const status = options.approved
    ? `<p style="color:#059669;font-weight:bold;">Tu solicitud fue aprobada y ya está activa.</p>
       <a href="${BASE_URL}${destination}" style="display:inline-block;background:#0f2e21;color:#fff;padding:12px 24px;text-decoration:none;border-radius:6px;font-weight:bold;">Ir a mi panel</a>`
    : `<p style="color:#dc2626;font-weight:bold;">Tu solicitud no fue aprobada.</p><p>Motivo: ${reason}</p>`;

  await safeSend(
    {
      to: options.email,
      subject: options.approved
        ? `✅ ${options.type} aprobado en Portal Necoclí`
        : `❌ Actualización sobre tu solicitud de ${options.type}`,
      html: shell(`Hola ${escapeHtml(options.name)},`, status),
    },
    `decisión de ${options.type} para ${options.email}`,
  );
}
