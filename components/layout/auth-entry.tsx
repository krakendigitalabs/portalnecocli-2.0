"use client";

import { Briefcase, Clock, Gift, Heart, User } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuthSession } from "@/hooks/use-auth-session";
import { signOutCurrentUser } from "@/lib/firebase/auth";

function getDashboardHref(roles: string[]): string {
  if (roles.includes("super_admin") || roles.includes("admin")) return "/admin";
  if (roles.includes("business") || roles.includes("operator")) return "/merchant";
  return "/customer";
}

export function AuthEntry() {
  const session = useAuthSession();
  const pathname = usePathname();
  const isTripsActive =
    pathname?.startsWith("/customer/viajes") || pathname?.startsWith("/customer/reservas");

  return (
    <div className="relative group font-lato">
      {/* Botón Principal (Gatillo del Dropdown) */}
      <button
        type="button"
        className={`flex items-center gap-2 px-4 py-2 transition-colors rounded-full text-sm font-medium ${
          isTripsActive
            ? "text-[#109600] bg-[#109600]/10 ring-1 ring-[#ddb84a]/60"
            : "text-ink hover:text-[#109600] hover:bg-[#109600]/5"
        }`}
      >
        <div
          className={`p-1.5 rounded-full transition-colors ${
            isTripsActive ? "bg-[#ddb84a]/25 text-[#5d891a]" : "bg-ink/5 text-ink/70"
          }`}
        >
          <User className="w-4 h-4" />
        </div>
        <span className="text-sm font-medium">
          {session.user ? session.user.displayName || "Mi Cuenta" : "Mis viajes"}
        </span>
      </button>

      {/* Panel Desplegable (Dropdown) */}
      <div className="absolute right-0 top-full mt-2 w-64 bg-white rounded-2xl shadow-xl border border-[#ddb84a]/25 opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all duration-300 translate-y-2 group-hover:translate-y-0 z-50 overflow-hidden">
        <div className="p-4 border-b border-ink/5">
          <h4 className="text-sm font-bold text-ink">
            {session.user ? "Mi panel de control" : "Organiza tu viaje"}
          </h4>
        </div>

        <div className="p-2 flex flex-col">
          <Link
            href="/customer/favoritos"
            className={`flex items-center gap-3 px-3 py-2.5 rounded-xl transition-colors text-sm font-medium ${
              pathname === "/customer/favoritos"
                ? "bg-[#109600]/10 text-[#109600] border-l-2 border-[#ddb84a]"
                : "text-ink/80 hover:bg-sand hover:text-[#5d891a]"
            }`}
          >
            <Heart className="w-4 h-4" />
            <span>Favoritos</span>
          </Link>
          {session.user?.roles.includes("driver") ? (
            <Link
              href="/driver"
              className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-[#5d891a] hover:bg-[#109600]/10"
            >
              <span>Panel de Conductor</span>
            </Link>
          ) : null}
          {session.user?.roles.includes("fleet_owner") ? (
            <Link
              href="/fleet"
              className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-[#5d891a] hover:bg-[#109600]/10"
            >
              <span>Panel de Empresa / Flota</span>
            </Link>
          ) : null}
          {session.user &&
          !session.user.roles.includes("driver") &&
          !session.user.roles.includes("fleet_owner") ? (
            <>
              <Link
                href="/conductores/registro"
                className="px-3 py-2 text-xs text-ink/55 hover:text-[#109600]"
              >
                ¿Quieres conducir? Regístrate como conductor
              </Link>
              <Link
                href="/transporte/empresas/registro"
                className="px-3 py-2 text-xs text-ink/55 hover:text-[#109600]"
              >
                ¿Tienes empresa? Regístrala aquí
              </Link>
            </>
          ) : null}
          <Link
            href="/customer/vistos"
            className={`flex items-center gap-3 px-3 py-2.5 rounded-xl transition-colors text-sm font-medium ${
              pathname === "/customer/vistos"
                ? "bg-[#109600]/10 text-[#109600] border-l-2 border-[#ddb84a]"
                : "text-ink/80 hover:bg-sand hover:text-[#5d891a]"
            }`}
          >
            <Clock className="w-4 h-4" />
            <span>Vistos recientemente</span>
          </Link>
          <Link
            href="/customer/viajes"
            className={`flex items-center gap-3 px-3 py-2.5 rounded-xl transition-colors text-sm font-medium ${
              isTripsActive
                ? "bg-[#109600]/10 text-[#109600] border-l-2 border-[#ddb84a]"
                : "text-[#5d891a] hover:bg-[#109600]/10 hover:text-[#109600]"
            }`}
          >
            <Briefcase className="w-4 h-4 text-[#ddb84a]" />
            <span>Mis reservas y viajes</span>
          </Link>
          <Link
            href="/customer/bonos"
            className={`flex items-center gap-3 px-3 py-2.5 rounded-xl transition-colors text-sm font-medium ${
              pathname === "/customer/bonos"
                ? "bg-[#109600]/10 text-[#109600] border-l-2 border-[#ddb84a]"
                : "text-ink/80 hover:bg-sand hover:text-[#5d891a]"
            }`}
          >
            <Gift className="w-4 h-4 text-[#ddb84a]" />
            <span>Mis Bonos</span>
          </Link>
        </div>

        {/* Controles de Sesión */}
        {session.status === "loading" ? (
          <div className="p-3 border-t border-ink/5 bg-sand/50 text-center">
            <span className="text-xs font-semibold uppercase tracking-widest text-ink/50">
              Cargando...
            </span>
          </div>
        ) : session.user ? (
          <div className="p-3 border-t border-ink/5 bg-sand/30 flex flex-col gap-2">
            <Link
              href={getDashboardHref(session.user.roles)}
              className="block text-center w-full bg-[#109600] hover:bg-[#5d891a] text-white font-bold text-xs py-2.5 rounded-lg transition-colors"
            >
              Ir al Dashboard
            </Link>
            <button
              type="button"
              onClick={() => void signOutCurrentUser()}
              className="text-xs font-bold text-red-600 hover:text-red-700 w-full text-center py-2 transition-colors"
            >
              Cerrar sesión
            </button>
          </div>
        ) : (
          <div className="p-4 border-t border-ink/5 bg-sand/30">
            <Link
              href="/ingresar?role=customer"
              className="block text-center w-full bg-[#109600] hover:bg-[#5d891a] text-white font-bold text-sm py-2.5 rounded-full transition-colors shadow-sm"
            >
              Ingresar / Registrarme
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
