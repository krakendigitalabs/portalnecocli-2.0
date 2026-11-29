import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { PersistedMaritimeTicket } from "@/app/actions/maritime-booking";
import {
  MaritimeBoardingPass,
  type TripType,
} from "@/components/marketplace/maritime-boarding-pass";
import { getFirebaseAdminFirestore, hasFirebaseAdminConfig } from "@/lib/firebase/admin";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Tu Tiquete Marítimo | Portal Necoclí",
  description: "Tiquete de pre-reserva verificado. Preséntalo en taquilla para embarcar.",
  robots: { index: false, follow: false },
};

interface PageProps {
  params: Promise<{ ticketId: string }>;
}

const TICKET_ID_PATTERN = /^TKT-MAR-\d{8}-[A-Z0-9]{6}$/;

async function getTicketFromFirestore(ticketId: string): Promise<PersistedMaritimeTicket | null> {
  if (!TICKET_ID_PATTERN.test(ticketId)) {
    return null;
  }

  if (!hasFirebaseAdminConfig()) {
    console.warn("[MaritimeTicketPage] Firebase Admin no configurado.");
    return null;
  }

  try {
    const db = getFirebaseAdminFirestore();
    const docSnap = await db.collection("maritime_tickets").doc(ticketId).get();

    if (!docSnap.exists) {
      return null;
    }

    return docSnap.data() as PersistedMaritimeTicket;
  } catch (error) {
    console.error(`[MaritimeTicketPage] Error consultando tiquete ${ticketId}:`, error);
    return null;
  }
}

export default async function MaritimeTicketPage({ params }: PageProps) {
  const { ticketId } = await params;
  const ticket = await getTicketFromFirestore(ticketId);

  if (!ticket) {
    notFound();
  }

  const props = {
    ticketId: ticket.ticketId,
    tripType: ticket.tripType as TripType,
    destination: ticket.destination,
    date: ticket.date,
    passengers: ticket.passengers,
    accommodation: ticket.accommodation,
    totalPrice: ticket.totalPrice,
    isSolidarityActive: ticket.isSolidarityActive,
    createdAt: ticket.createdAt,
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#e8f5ef] to-[#f0f9ff] py-16 px-4">
      <div className="max-w-2xl mx-auto mb-10 text-center">
        <h1 className="text-3xl font-bold text-[#0f2e21] mb-2">¡Tu Pre-reserva está Registrada!</h1>
        <p className="text-gray-600">
          Un asesor de la naviera se comunicará contigo para asentar tus datos. Recuerda que
          realizar el pago a sus cuentas oficiales garantiza tu cupo al 100%.
        </p>
      </div>
      <MaritimeBoardingPass {...props} />
    </div>
  );
}
