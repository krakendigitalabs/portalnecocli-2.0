"use client";

import { ChevronDown } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

export interface NavbarExploreItem {
  label: string;
  href: string;
  description: string;
}

export const EXPLORE_ITEMS: readonly NavbarExploreItem[] = [
  { label: "Hoteles", href: "/hoteles", description: "Alojamientos y glampings frente al mar" },
  { label: "Islas", href: "/reservas-maritimas", description: "Capurganá, Sapzurro y Día de Sol" },
  {
    label: "Cuatrimotos",
    href: "/tours/cuatrimoto",
    description: "Rutas extremas por playas y senderos",
  },
  { label: "Restaurantes", href: "/restaurantes", description: "Gastronomía caribeña y del mar" },
  { label: "Transporte", href: "/transporte", description: "Traslados seguros y movilidad local" },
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

  const isExploreActive = EXPLORE_ITEMS.some((item) => pathname?.startsWith(item.href));

  return (
    <nav
      aria-label="Navegación principal"
      className="hidden xl:flex flex-1 justify-center items-center gap-6 2xl:gap-8 font-lato"
    >
      <Link
        href="/"
        className={`whitespace-nowrap px-2 py-2 text-sm font-medium tracking-wide transition-colors duration-200 ${
          pathname === "/"
            ? "text-[#109600] border-b-2 border-[#ddb84a]"
            : "text-ink/80 hover:text-[#109600]"
        }`}
      >
        Inicio
      </Link>

      {/* Dropdown Explorar */}
      <div
        className="relative"
        onMouseEnter={() => setExploreOpen(true)}
        onMouseLeave={() => setExploreOpen(false)}
      >
        <button
          type="button"
          aria-expanded={exploreOpen}
          aria-haspopup="menu"
          onClick={() => setExploreOpen((prev) => !prev)}
          className={`inline-flex items-center gap-1.5 whitespace-nowrap px-2 py-2 text-sm font-medium tracking-wide transition-colors duration-200 ${
            isExploreActive
              ? "text-[#109600] border-b-2 border-[#ddb84a]"
              : "text-ink/80 hover:text-[#109600]"
          }`}
        >
          <span>Explorar</span>
          <ChevronDown
            className={`w-4 h-4 transition-transform duration-200 ${
              exploreOpen ? "rotate-180 text-[#ddb84a]" : ""
            }`}
            aria-hidden="true"
          />
        </button>

        <div
          role="menu"
          className={`absolute left-0 top-full mt-2 w-72 rounded-2xl bg-white border border-[#ddb84a]/25 shadow-xl z-50 p-2 transition-all duration-200 ${
            exploreOpen
              ? "opacity-100 visible translate-y-0"
              : "opacity-0 invisible translate-y-1 pointer-events-none"
          }`}
        >
          {EXPLORE_ITEMS.map((item) => {
            const active = pathname?.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                role="menuitem"
                onClick={() => setExploreOpen(false)}
                className={`block rounded-xl px-3.5 py-2.5 transition-colors ${
                  active
                    ? "bg-[#109600]/10 text-[#109600] border-l-2 border-[#ddb84a]"
                    : "text-ink/85 hover:bg-sand hover:text-[#5d891a]"
                }`}
              >
                <p className="text-sm font-medium">{item.label}</p>
                <p className="text-xs text-ink/55 mt-0.5">{item.description}</p>
              </Link>
            );
          })}
        </div>
      </div>

      {PRIMARY_NAV_ITEMS.slice(1).map((item) => {
        const active = pathname?.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            className={`whitespace-nowrap px-2 py-2 text-sm font-medium tracking-wide transition-colors duration-200 ${
              active
                ? "text-[#109600] border-b-2 border-[#ddb84a]"
                : "text-ink/80 hover:text-[#109600]"
            }`}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
