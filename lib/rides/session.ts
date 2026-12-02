import "server-only";
import { getServerAuthSession } from "@/lib/auth/server";
import type { AuthUser } from "@/types/auth";

/** Usuario autenticado en el servidor. Nunca se confía en UIDs enviados por el cliente. */
export async function requireSessionUser(): Promise<AuthUser> {
  const session = await getServerAuthSession();
  if (!session) {
    throw new Error("Debes iniciar sesión para continuar.");
  }
  return session.user;
}

export function toErrorMessage(error: unknown, fallback = "Error interno"): string {
  return error instanceof Error ? error.message : fallback;
}
