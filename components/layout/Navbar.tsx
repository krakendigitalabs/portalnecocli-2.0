"use client";

import { AnimatePresence, motion, useMotionValueEvent, useScroll } from "framer-motion";
import {
  Anchor,
  ChevronDown,
  Compass,
  Hotel,
  type LucideIcon,
  ShieldCheck,
  Ship,
  Utensils,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

export interface NavbarExploreItem {
  label: string;
  href: string;
  description: string;
  icon: LucideIcon;
}

export const EXPLORE_ITEMS: readonly NavbarExploreItem[] = [
  {
    label: "Hoteles",
    href: "/hoteles",
    description: "Refugios frente al mar · Cabañas boutique y glamping bajo las estrellas.",
    icon: Hotel,
  },
  {
    label: "Islas",
    href: "/reservas-maritimas",
    description: "Travesías del Caribe · Aguas turquesa en Capurganá, Sapzurro y días de sol.",
    icon: Anchor,
  },
  {
    label: "Cuatrimotos",
    href: "/tours/cuatrimoto",
    description: "Aventura sobre arena · Rutas guiadas entre senderos costeros y atardeceres.",
    icon: Compass,
  },
  {
    label: "Restaurantes",
    href: "/restaurantes",
    description: "Sabores del Mar Dulce · Pesca del día, cocina de autor y tradición local.",
    icon: Utensils,
  },
  {
    label: "Transporte",
    href: "/transporte",
    description: "Movilidad con Garantía · Traslados privados, lanchas verificadas y puntualidad.",
    icon: Ship,
  },
] as const;

export const PRIMARY_NAV_ITEMS = [
  { label: "Inicio", href: "/" },
  { label: "Paquetes", href: "/turistas" },
  { label: "Blog", href: "/blog" },
  { label: "Contacto", href: "/contacto" },
] as const;

export function Navbar() {
  const pathname = usePathname();
  const [exploreOpen, setExploreOpen] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);
  const { scrollY } = useScroll();

  useMotionValueEvent(scrollY, "change", (latest) => {
    const nextScrolled = latest >= 40;
    if (nextScrolled !== isScrolled) {
      setIsScrolled(nextScrolled);
    }
  });

  const isExploreActive = EXPLORE_ITEMS.some((item) => pathname?.startsWith(item.href));

  return (
    <nav
      aria-label="Navegación principal"
      className={`hidden xl:flex flex-1 justify-center items-center gap-7 2xl:gap-9 font-[family-name:var(--font-lato)] transition-all duration-300 ${
        isScrolled
          ? "py-3 px-6 rounded-2xl bg-white/85 backdrop-blur-md shadow-sm border-b border-[#ddb84a]/20"
          : "py-5 px-4 bg-white/40 backdrop-blur-sm"
      }`}
    >
      {/* Inicio */}
      <Link
        href="/"
        className={`relative whitespace-nowrap px-2 py-1.5 font-[family-name:var(--font-jakarta)] text-[12.5px] font-semibold tracking-[0.14em] uppercase transition-colors duration-200 ${
          pathname === "/" ? "text-[#109600]" : "text-ink/80 hover:text-[#109600]"
        }`}
      >
        Inicio
        {pathname === "/" && (
          <motion.span
            layoutId="activeNavIndicator"
            className="absolute left-0 right-0 -bottom-0.5 h-[2px] rounded-full bg-[#ddb84a]"
            transition={{ type: "spring", stiffness: 380, damping: 30 }}
          />
        )}
      </Link>

      {/* Mega-Dropdown Explorar */}
      <div
        role="none"
        className="relative"
        onMouseEnter={() => setExploreOpen(true)}
        onMouseLeave={() => setExploreOpen(false)}
      >
        <button
          type="button"
          aria-expanded={exploreOpen}
          aria-haspopup="menu"
          onClick={() => setExploreOpen((prev) => !prev)}
          className={`relative inline-flex items-center gap-1.5 whitespace-nowrap px-2 py-1.5 font-[family-name:var(--font-jakarta)] text-[12.5px] font-semibold tracking-[0.14em] uppercase transition-colors duration-200 ${
            isExploreActive ? "text-[#109600]" : "text-ink/80 hover:text-[#109600]"
          }`}
        >
          <span>Explorar</span>
          <ChevronDown
            className={`w-3.5 h-3.5 transition-transform duration-200 ${
              exploreOpen ? "rotate-180 text-[#ddb84a]" : ""
            }`}
            aria-hidden="true"
          />
          {isExploreActive && (
            <motion.span
              layoutId="activeNavIndicator"
              className="absolute left-0 right-0 -bottom-0.5 h-[2px] rounded-full bg-[#ddb84a]"
              transition={{ type: "spring", stiffness: 380, damping: 30 }}
            />
          )}
        </button>

        <AnimatePresence>
          {exploreOpen && (
            <motion.div
              role="menu"
              initial={{ opacity: 0, y: 8, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.98 }}
              transition={{ duration: 0.22, ease: "easeOut" }}
              className="absolute left-1/2 -translate-x-1/2 top-full mt-2 w-[540px] max-w-[92vw] rounded-2xl bg-white/95 backdrop-blur-xl border border-[#ddb84a]/25 shadow-2xl z-50 overflow-hidden"
            >
              <div className="grid grid-cols-2 gap-2 p-4">
                {EXPLORE_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const active = pathname?.startsWith(item.href);

                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      role="menuitem"
                      onClick={() => setExploreOpen(false)}
                      className={`group flex items-start gap-3 rounded-xl p-3 transition-colors ${
                        active ? "bg-[#5d891a]/10 ring-1 ring-[#ddb84a]/40" : "hover:bg-sand/90"
                      }`}
                    >
                      <div
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-colors duration-200 ${
                          active
                            ? "bg-[#109600] text-white"
                            : "bg-[#5d891a]/10 text-[#109600] group-hover:bg-[#109600] group-hover:text-white"
                        }`}
                      >
                        <Icon className="h-4 w-4" aria-hidden="true" />
                      </div>
                      <div className="min-w-0">
                        <p className="font-[family-name:var(--font-lora)] text-sm font-semibold text-ink group-hover:text-[#109600] transition-colors">
                          {item.label}
                        </p>
                        <p className="mt-0.5 text-xs leading-relaxed text-slate-500">
                          {item.description}
                        </p>
                      </div>
                    </Link>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/70 bg-slate-50/80 px-5 py-3">
                <p className="flex items-center gap-1.5 text-xs text-slate-600">
                  <ShieldCheck className="h-3.5 w-3.5 text-[#109600] shrink-0" aria-hidden="true" />
                  <span>
                    Reserva con total tranquilidad: tu dinero y tu viaje están protegidos.
                  </span>
                </p>
                <Link
                  href="/turistas"
                  onClick={() => setExploreOpen(false)}
                  className="text-xs font-semibold text-[#109600] hover:text-[#5d891a] transition-colors whitespace-nowrap"
                >
                  Ver todos los paquetes →
                </Link>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Paquetes, Blog, Contacto */}
      {PRIMARY_NAV_ITEMS.slice(1).map((item) => {
        const active = pathname?.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            className={`relative whitespace-nowrap px-2 py-1.5 font-[family-name:var(--font-jakarta)] text-[12.5px] font-semibold tracking-[0.14em] uppercase transition-colors duration-200 ${
              active ? "text-[#109600]" : "text-ink/80 hover:text-[#109600]"
            }`}
          >
            {item.label}
            {active && (
              <motion.span
                layoutId="activeNavIndicator"
                className="absolute left-0 right-0 -bottom-0.5 h-[2px] rounded-full bg-[#ddb84a]"
                transition={{ type: "spring", stiffness: 380, damping: 30 }}
              />
            )}
          </Link>
        );
      })}
    </nav>
  );
}
