import type { UserRole } from "@/types/auth";
import type { Ride } from "@/types/ride";

type RideActor = "customer" | "driver" | "admin";

const FINAL_STATES: Ride["status"][] = ["COMPLETED", "CANCELLED", "EXPIRED"];

export function isAdminRole(roles: readonly UserRole[]): boolean {
  return roles.includes("admin") || roles.includes("super_admin");
}

/** Rol real del usuario sobre una carrera concreta; null si no tiene relación con ella. */
export function resolveRideActor(
  ride: Pick<Ride, "client_uid" | "driver_id">,
  uid: string,
  roles: readonly UserRole[],
): RideActor | null {
  if (ride.driver_id && ride.driver_id === uid) return "driver";
  if (ride.client_uid && ride.client_uid === uid) return "customer";
  if (isAdminRole(roles)) return "admin";
  return null;
}

/**
 * Valida si el actor puede cancelar la carrera en su estado actual.
 * Retorna el motivo de rechazo o null si está permitido.
 */
export function validateCancellation(
  ride: Pick<Ride, "client_uid" | "driver_id" | "status">,
  uid: string,
  roles: readonly UserRole[],
): { actor: RideActor; error: null } | { actor: null; error: string } {
  const actor = resolveRideActor(ride, uid, roles);
  if (!actor) return { actor: null, error: "No tienes permisos sobre esta carrera." };
  if (FINAL_STATES.includes(ride.status)) {
    return { actor: null, error: "La carrera ya fue finalizada o cancelada." };
  }

  const allowedByActor: Record<RideActor, Ride["status"][]> = {
    customer: ["OPEN", "ACCEPTED"],
    driver: ["ACCEPTED", "IN_PROGRESS"],
    admin: ["OPEN", "ACCEPTED", "IN_PROGRESS"],
  };
  if (!allowedByActor[actor].includes(ride.status)) {
    return { actor: null, error: "No puedes cancelar la carrera en su estado actual." };
  }
  return { actor, error: null };
}

/** Solo el conductor asignado (o un admin) puede cambiar la tarifa, y solo en estados activos. */
export function validateFareUpdate(
  ride: Pick<Ride, "driver_id" | "status">,
  uid: string,
  roles: readonly UserRole[],
): string | null {
  const isAssignedDriver = Boolean(ride.driver_id) && ride.driver_id === uid;
  if (!isAssignedDriver && !isAdminRole(roles)) {
    return "No tienes permisos sobre esta carrera.";
  }
  if (ride.status !== "ACCEPTED" && ride.status !== "IN_PROGRESS") {
    return "Solo se puede ajustar la tarifa de carreras aceptadas o en curso.";
  }
  return null;
}
