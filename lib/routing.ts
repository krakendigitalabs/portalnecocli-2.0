import "server-only";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { EscrowTicketData, EscrowTicketPaymentMethod } from "@/components/escrow/EscrowTicket";
import { getFirebaseAdminFirestore, hasFirebaseAdminConfig } from "@/lib/firebase/admin";

export const RouteBookingRequestSchema = z.object({
  case: z.enum(["A", "B"]),
  customerId: z.string().min(1).default("guest"),
  customerName: z.string().min(2, "Nombre del cliente requerido"),
  customerPhone: z.string().min(7, "Teléfono requerido"),
  customerEmail: z.string().email("Correo electrónico inválido"),
  serviceName: z.string().min(2, "Nombre del servicio requerido"),
  reservationDate: z.string().min(4, "Fecha de reserva requerida"),
  guests: z.number().int().min(1).default(1),
  totalAmount: z.number().min(0).default(0),
  paymentMethod: z.enum(["nequi", "efectivo", "wompi"]).default("nequi"),
  specialRequests: z.string().optional(),
  // Campos específicos para Caso B (Comercio Aliado)
  businessId: z.string().optional(),
  allyName: z.string().optional(),
  allyWhatsapp: z.string().optional(),
});

export type RouteBookingRequest = z.infer<typeof RouteBookingRequestSchema>;

export interface RouteBookingCaseAResult {
  case: "A";
  retainedInPortal: true;
  reservationId: string;
  escrowTransactionId: string;
  escrowTicket: EscrowTicketData;
}

export interface RouteBookingCaseBResult {
  case: "B";
  retainedInPortal: false;
  reservationId: string;
  allyName: string;
  transferMessage: string;
  whatsappRedirectUrl: string;
}

export type RouteBookingResult = RouteBookingCaseAResult | RouteBookingCaseBResult;

const PLATFORM_FEE_RATE = 0.1;

function buildWhatsappTransferUrl(
  allyWhatsapp: string | undefined,
  allyName: string,
  req: RouteBookingRequest,
  reservationId: string,
): string {
  const cleanPhone = (allyWhatsapp ?? "573217511866").replace(/\D/g, "");
  const phoneWithCode = cleanPhone.startsWith("57") ? cleanPhone : `57${cleanPhone}`;
  const text = [
    `Hola ${allyName}, te conectamos desde Portal Necoclí (Ref: ${reservationId}).`,
    `Cliente: ${req.customerName}`,
    `Tel: ${req.customerPhone}`,
    `Servicio: ${req.serviceName}`,
    `Fecha: ${req.reservationDate} · Cupos: ${req.guests}`,
  ].join("\n");

  return `https://wa.me/${phoneWithCode}?text=${encodeURIComponent(text)}`;
}

/**
 * Enruta una solicitud de reserva según la lógica central:
 * - Caso A: Servicio propio / paquete del Portal -> retiene al cliente y genera Ticket Escrow.
 * - Caso B: Servicio específico de comercio aliado -> registra lead en `reservations` y prepara transferencia directa.
 */
export async function routeBooking(input: RouteBookingRequest): Promise<RouteBookingResult> {
  const parsed = RouteBookingRequestSchema.parse(input);
  const now = new Date();
  const reservationId = `RES-${now.toISOString().slice(0, 10).replace(/-/g, "")}-${randomUUID().slice(0, 6).toUpperCase()}`;

  if (parsed.case === "A") {
    const ticketId = `TKT-ESC-${randomUUID().slice(0, 8).toUpperCase()}`;
    const wompiReference = `PN-ESCROW-${reservationId}`;
    const totalAmount = Math.max(0, Math.round(parsed.totalAmount));
    const platformFee = Math.round(totalAmount * PLATFORM_FEE_RATE);
    const netAmountToBusiness = Math.max(0, totalAmount - platformFee);
    const escrowTransactionId = `ESC-${randomUUID().slice(0, 8).toUpperCase()}`;

    if (hasFirebaseAdminConfig()) {
      const db = getFirebaseAdminFirestore();
      await db
        .collection("reservations")
        .doc(reservationId)
        .set({
          id: reservationId,
          customerId: parsed.customerId,
          customerName: parsed.customerName,
          customerPhone: parsed.customerPhone,
          customerEmail: parsed.customerEmail,
          routingType: "CASE_A",
          status: "pending",
          serviceName: parsed.serviceName,
          reservationDate: parsed.reservationDate,
          guests: parsed.guests,
          specialRequests: parsed.specialRequests ?? null,
          totalAmount,
          wompiReference,
          createdAt: now,
          updatedAt: now,
        });

      await db
        .collection("escrow_transactions")
        .doc(escrowTransactionId)
        .set({
          id: escrowTransactionId,
          reservationId,
          businessId: parsed.businessId ?? "portal-necocli-packages",
          amountCollected: totalAmount,
          platformFee,
          netAmountToBusiness,
          status: "held",
          paymentMethod: parsed.paymentMethod === "wompi" ? "tarjeta" : parsed.paymentMethod,
          wompiReference,
          ticketId,
          createdAt: now,
        });
    }

    const escrowTicket: EscrowTicketData = {
      ticketId,
      wompiReference,
      reservationId,
      customerName: parsed.customerName,
      customerPhone: parsed.customerPhone,
      customerEmail: parsed.customerEmail,
      serviceName: parsed.serviceName,
      reservationDate: parsed.reservationDate,
      guests: parsed.guests,
      subtotal: netAmountToBusiness,
      platformFee,
      netAmountToBusiness,
      totalAmount,
      paymentMethod: parsed.paymentMethod as EscrowTicketPaymentMethod,
      status: "held",
      createdAt: now.toLocaleDateString("es-CO"),
    };

    return {
      case: "A",
      retainedInPortal: true,
      reservationId,
      escrowTransactionId,
      escrowTicket,
    };
  }

  // Caso B: Servicio específico de comercio aliado -> registra lead en Firestore y transfiere
  const allyName = parsed.allyName?.trim() || "Comercio Aliado";

  if (hasFirebaseAdminConfig()) {
    const db = getFirebaseAdminFirestore();
    await db
      .collection("reservations")
      .doc(reservationId)
      .set({
        id: reservationId,
        customerId: parsed.customerId,
        customerName: parsed.customerName,
        customerPhone: parsed.customerPhone,
        customerEmail: parsed.customerEmail,
        routingType: "CASE_B",
        status: "pending",
        businessId: parsed.businessId ?? "unassigned-ally",
        allyName,
        serviceName: parsed.serviceName,
        reservationDate: parsed.reservationDate,
        guests: parsed.guests,
        specialRequests: parsed.specialRequests ?? null,
        createdAt: now,
        updatedAt: now,
      });
  }

  const whatsappRedirectUrl = buildWhatsappTransferUrl(
    parsed.allyWhatsapp,
    allyName,
    parsed,
    reservationId,
  );

  return {
    case: "B",
    retainedInPortal: false,
    reservationId,
    allyName,
    transferMessage: `¡Excelente elección! Como se trata de un servicio directo, te conectaremos con ${allyName} para que gestionen tu reserva.`,
    whatsappRedirectUrl,
  };
}
