import {
  BadgeCheck,
  Building2,
  FileSignature,
  MapPinned,
  MessageCircle,
  Percent,
  UserRound,
  Wallet,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { MobilityExplorer } from "@/components/rides/mobility-explorer";
import { SALES_WHATSAPP_PHONE } from "@/lib/constants/contact";
import { createWhatsAppHref } from "@/lib/utils/business-links";

export const metadata: Metadata = {
  title: "Turismo Local y Movilidad en Necoclí | Motocarro, Carro, Bus y Bicicleta",
  description:
    "Pide motocarro, moto, carro, campero, bus, bicicleta o patineta eléctrica en Necoclí con tarifas claras, conductores verificados, contrato digital y rastreo GPS. Únete como aliado.",
  alternates: { canonical: "/turismo-local" },
  openGraph: {
    title: "Turismo Local y Movilidad en Necoclí | Portal Necoclí",
    description:
      "Transporte y alquiler de vehículos en Necoclí con tarifas transparentes y respaldo legal.",
    type: "website",
  },
};

const alejandroHref = createWhatsAppHref(
  SALES_WHATSAPP_PHONE,
  "¡Hola Alejandro! Necesito ayuda de un guía local con transporte en Necoclí.",
);

const LEGAL_POINTS = [
  {
    icon: FileSignature,
    title: "Contrato digital",
    text: "Cada servicio se respalda con un contrato digital de arrendamiento de vehículo con conductor (o alquiler, en bicicleta y patineta).",
  },
  {
    icon: Percent,
    title: "Comisión transparente del 10%",
    text: "El portal cobra una comisión fija y visible. Sin cargos escondidos para el cliente.",
  },
  {
    icon: BadgeCheck,
    title: "Conductores verificados",
    text: "Revisamos documentos y estado de cada aliado antes de activarlo en la plataforma.",
  },
  {
    icon: MapPinned,
    title: "Rastreo GPS en vivo",
    text: "Sigue tu servicio en tiempo real desde que el conductor acepta.",
  },
];

export default function TurismoLocalPage() {
  return (
    <main className="min-h-screen bg-sand pb-32 pt-24">
      <section className="mx-auto w-full max-w-5xl px-4 text-center">
        <span className="mb-4 block text-sm font-bold uppercase tracking-widest text-green">
          Neco-Dispatch
        </span>
        <h1 className="mb-6 font-tropical text-4xl font-bold text-ink md:text-5xl lg:text-6xl">
          Muévete por Necoclí a tu manera
        </h1>
        <p className="mx-auto max-w-2xl text-lg text-ink/70">
          Elige tu vehículo, mira la tarifa antes de pedir y viaja con conductores verificados.
        </p>
      </section>

      <section aria-labelledby="turista" className="mx-auto mt-12 w-full max-w-5xl px-4">
        <h2 id="turista" className="mb-6 text-2xl font-bold text-ink">
          Soy turista o local
        </h2>
        <MobilityExplorer />
      </section>

      <section aria-labelledby="aliados" className="mx-auto mt-20 w-full max-w-5xl px-4">
        <h2 id="aliados" className="mb-6 text-2xl font-bold text-ink">
          Soy aliado
        </h2>
        <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
          <article className="flex flex-col rounded-3xl border border-ink/5 bg-white p-8 shadow-sm">
            <UserRound aria-hidden="true" className="mb-5 h-8 w-8 text-green" />
            <h3 className="mb-3 text-xl font-bold text-ink">Vehículo independiente</h3>
            <p className="mb-8 flex-1 text-sm text-ink/60">
              Tienes tu propio vehículo. Regístrate, recibe carreras en tu celular y trabaja cuando
              quieras.
            </p>
            <Link
              href="/conductores/registro"
              className="rounded-full bg-green py-3 text-center font-bold text-white transition-colors hover:bg-green/90"
            >
              Registrar mi vehículo
            </Link>
          </article>

          <article className="flex flex-col rounded-3xl border border-ink/5 bg-white p-8 shadow-sm">
            <Building2 aria-hidden="true" className="mb-5 h-8 w-8 text-teal" />
            <h3 className="mb-3 text-xl font-bold text-ink">Empresa de transporte / flota</h3>
            <p className="mb-8 flex-1 text-sm text-ink/60">
              Administra varios vehículos y conductores bajo una misma cuenta, con billetera
              maestra de flota y aprobación documental.
            </p>
            <div className="flex flex-col gap-2">
              <Link
                href="/transporte/empresas/registro"
                className="rounded-full bg-teal py-3 text-center font-bold text-white transition-colors hover:bg-teal/90"
              >
                Registrar Empresa
              </Link>
              <Link
                href="/fleet"
                className="rounded-full border border-teal py-3 text-center font-bold text-teal transition-colors hover:bg-teal/5"
              >
                Panel de Flota
              </Link>
            </div>
          </article>

          <article className="flex flex-col rounded-3xl bg-ink p-8 shadow-sm">
            <Wallet aria-hidden="true" className="mb-5 h-8 w-8 text-gold" />
            <h3 className="mb-3 text-xl font-bold text-white">Tablero y billetera digital</h3>
            <p className="mb-6 flex-1 text-sm text-white/60">
              Acepta carreras en tiempo real y recarga tu saldo con Nequi, Bancolombia o PSE.
            </p>
            <div className="flex flex-col gap-2">
              <Link
                href="/driver"
                className="rounded-full bg-white py-3 text-center font-bold text-ink transition-colors hover:bg-gray-100"
              >
                Abrir tablero
              </Link>
              <Link
                href="/driver/billetera"
                className="rounded-full border border-white/30 py-3 text-center font-bold text-white transition-colors hover:bg-white/10"
              >
                Recargar saldo
              </Link>
            </div>
          </article>
        </div>
      </section>

      <section aria-labelledby="respaldo" className="mx-auto mt-20 w-full max-w-5xl px-4">
        <h2 id="respaldo" className="mb-6 text-2xl font-bold text-ink">
          Respaldo legal y operativo
        </h2>
        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {LEGAL_POINTS.map(({ icon: Icon, title, text }) => (
            <li key={title} className="flex gap-4 rounded-2xl border border-ink/5 bg-white p-5">
              <Icon aria-hidden="true" className="mt-1 h-6 w-6 shrink-0 text-teal" />
              <div>
                <h3 className="font-bold text-ink">{title}</h3>
                <p className="mt-1 text-sm text-ink/60">{text}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section className="mx-auto mt-20 w-full max-w-4xl px-4 text-center">
        <h2 className="mb-4 text-2xl font-bold text-ink">¿Prefieres hablar con una persona?</h2>
        <p className="mb-6 text-ink/60">
          Nuestro guía local Alejandro te ayuda a elegir vehículo, destino y horario.
        </p>
        <a
          href={alejandroHref}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 rounded-full bg-ink px-8 py-4 font-bold text-white shadow-lg transition-all hover:scale-105 hover:bg-ink/80"
        >
          <MessageCircle aria-hidden="true" className="h-5 w-5" />
          Hablar con Alejandro
        </a>
      </section>
    </main>
  );
}
