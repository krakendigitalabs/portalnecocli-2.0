import { BedDouble, Bike, MessageCircle, Mountain, Palmtree } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { getNfcHubActionConfig } from "@/lib/nfc/presets";
import { getNfcTag } from "@/lib/nfc/repository";
import { filterHubActions } from "@/lib/nfc/resolve";
import { NFC_CODE_REGEX } from "@/lib/validations/nfc.schema";
import type { NfcHubActionId } from "@/types/nfc";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Acceso rápido | Portal Necoclí",
  description: "Reserva islas, motocarro, cuatrimoto, alojamiento o habla con un guía local.",
  robots: { index: false },
};

const ICONS = {
  dia_sol_islas: Palmtree,
  motocarro: Bike,
  cuatrimoto: Mountain,
  alojamiento: BedDouble,
  alejandro_guia: MessageCircle,
} satisfies Record<NfcHubActionId, typeof Palmtree>;

type TapPageProps = { searchParams: Promise<{ tag?: string | string[] }> };

export default async function TapPage({ searchParams }: TapPageProps) {
  const { tag: rawTag } = await searchParams;
  const code = typeof rawTag === "string" ? rawTag.toLowerCase() : "";
  const tag = NFC_CODE_REGEX.test(code) ? await getNfcTag(code).catch(() => null) : null;
  const activeTag = tag?.active ? tag : null;
  const configs = getNfcHubActionConfig(activeTag?.code);
  const actions = filterHubActions(activeTag?.hubActions).map((id) => configs[id]);

  return (
    <main className="min-h-screen bg-sand">
      <header className="bg-ink px-5 pb-10 pt-8 text-center text-white">
        <p className="text-xs font-semibold uppercase tracking-[0.3em] text-gold">Portal Necoclí</p>
        <h1 className="mt-3 font-tropical text-3xl font-bold">
          {activeTag?.ownerName
            ? `Bienvenido desde ${activeTag.ownerName}`
            : "Bienvenido a Necoclí"}
        </h1>
        <p className="mt-2 text-sm text-white/70">¿Qué necesitas hoy? Elige y listo.</p>
      </header>

      <ul className="mx-auto -mt-5 flex max-w-md flex-col gap-3 px-4 pb-12">
        {actions.map((action) => {
          const Icon = ICONS[action.id];
          const highlighted = action.id === "alejandro_guia";
          const external = action.href.startsWith("https://");

          return (
            <li key={action.id}>
              <Link
                href={action.href}
                prefetch={false}
                {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                className={`flex min-h-20 items-center gap-4 rounded-2xl border p-4 shadow-soft transition active:scale-[0.98] ${
                  highlighted
                    ? "border-green bg-green text-white"
                    : "border-ink/10 bg-white text-ink"
                }`}
              >
                <span
                  className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl ${
                    highlighted ? "bg-white/15 text-gold" : "bg-teal/10 text-teal"
                  }`}
                >
                  <Icon className="h-6 w-6" aria-hidden="true" />
                </span>
                <span className="flex flex-col">
                  <span className="text-base font-bold leading-tight">{action.label}</span>
                  <span className={`text-sm ${highlighted ? "text-white/75" : "text-ink/60"}`}>
                    {action.subtitle}
                  </span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </main>
  );
}
