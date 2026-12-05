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

export async function sendFleetVehicleSubmittedEmails(options: {
  companyEmail?: string;
  companyName: string;
  plate: string;
  categoryLabel: string;
}) {
  const company = escapeHtml(options.companyName);
  const plate = escapeHtml(options.plate);
  const category = escapeHtml(options.categoryLabel);

  if (options.companyEmail) {
    await safeSend(
      {
        to: options.companyEmail,
        subject: `Vehículo ${options.plate} enviado a verificación | Portal Necoclí`,
        html: shell(
          `Documentación recibida (${plate})`,
          `<p>Recibimos la documentación del vehículo <strong>${category} · ${plate}</strong> para <strong>${company}</strong>.</p>
           <p>Su estado actual es <strong>En verificación</strong>. Te notificaremos por correo apenas sea aprobado o requiera ajustes.</p>`,
        ),
      },
      `confirmación de vehículo ${options.plate}`,
    );
  }

  await safeSend(
    {
      to: adminEmail(),
      subject: `Nuevo vehículo pendiente de verificación (${options.plate})`,
      html: shell(
        "Documentación de vehículo pendiente",
        `<p><strong>Empresa:</strong> ${company}</p>
         <p><strong>Categoría:</strong> ${category}</p>
         <p><strong>Placa / Serial:</strong> ${plate}</p>
         <a href="${BASE_URL}/admin" style="display:inline-block;background:#0f2e21;color:#fff;padding:10px 20px;text-decoration:none;border-radius:6px;font-weight:bold;">Revisar en panel admin</a>`,
      ),
    },
    `alerta interna de vehículo ${options.plate}`,
  );
}

export async function sendFleetDriverLinkedEmails(options: {
  driverEmail: string;
  driverName: string;
  companyName: string;
  documentId: string;
}) {
  const driver = escapeHtml(options.driverName);
  const company = escapeHtml(options.companyName);
  const docId = escapeHtml(options.documentId);

  await safeSend(
    {
      to: options.driverEmail,
      subject: `Vinculación a la flota ${options.companyName} | Portal Necoclí`,
      html: shell(
        `¡Hola, ${driver}!`,
        `<p>Has sido vinculado como conductor de la flota <strong>${company}</strong>.</p>
         <p>Tu documentación quedó registrada y puedes consultar tu estado desde el panel de conductor.</p>
         <a href="${BASE_URL}/driver" style="display:inline-block;background:#0f2e21;color:#fff;padding:10px 20px;text-decoration:none;border-radius:6px;font-weight:bold;">Ir al panel de conductor</a>`,
      ),
    },
    `vinculación de conductor ${options.driverEmail}`,
  );

  await safeSend(
    {
      to: adminEmail(),
      subject: `Nuevo conductor vinculado a ${options.companyName}`,
      html: shell(
        "Conductor vinculado a flota",
        `<p><strong>Empresa:</strong> ${company}</p>
         <p><strong>Conductor:</strong> ${driver}</p>
         <p><strong>Documento:</strong> ${docId}</p>
         <p><strong>Correo:</strong> ${escapeHtml(options.driverEmail)}</p>`,
      ),
    },
    `alerta interna de conductor ${options.driverEmail}`,
  );
}

export async function sendFleetVehicleDecisionEmail(options: {
  companyEmail: string;
  companyName: string;
  plate: string;
  approved: boolean;
  reason?: string;
}) {
  const company = escapeHtml(options.companyName);
  const plate = escapeHtml(options.plate);
  const reason = escapeHtml(
    options.reason?.trim().slice(0, 300) ||
      "La documentación requiere correcciones antes de habilitar el vehículo.",
  );

  const body = options.approved
    ? `<p style="color:#059669;font-weight:bold;">El vehículo ${plate} fue aprobado y ya puede asignarse a conductores.</p>
       <a href="${BASE_URL}/fleet" style="display:inline-block;background:#0f2e21;color:#fff;padding:12px 24px;text-decoration:none;border-radius:6px;font-weight:bold;">Ir al panel de flota</a>`
    : `<p style="color:#dc2626;font-weight:bold;">El vehículo ${plate} no fue aprobado.</p>
       <p><strong>Motivo:</strong> ${reason}</p>`;

  await safeSend(
    {
      to: options.companyEmail,
      subject: options.approved
        ? `✅ Vehículo ${options.plate} aprobado | Portal Necoclí`
        : `❌ Actualización sobre el vehículo ${options.plate}`,
      html: shell(`Hola ${company},`, body),
    },
    `decisión de vehículo ${options.plate}`,
  );
}
