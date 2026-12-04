"use client";

import {
  collection,
  limit,
  onSnapshot,
  orderBy,
  type QueryDocumentSnapshot,
  query,
  where,
} from "firebase/firestore";
import { useEffect, useMemo, useRef, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { getFirebaseAuth, getFirebaseDb } from "@/lib/firebase/client";
import type { Ride } from "@/types/ride";

/** Máximo de carreras abiertas que se escuchan en el tablero del conductor. */
const OPEN_RIDES_LIMIT = 30;

type AudioWindow = Window & {
  webkitAudioContext?: typeof AudioContext;
  globalAudioContext?: AudioContext;
};

function toRide(doc: QueryDocumentSnapshot): Ride {
  return { id: doc.id, ...(doc.data() as Omit<Ride, "id">) };
}

/** Vibración + doble "ping" al llegar nuevas carreras abiertas. */
function notifyNewRide() {
  try {
    if (typeof window === "undefined") return;

    if (navigator.vibrate) {
      navigator.vibrate([200, 100, 400]);
    }

    const audioWindow = window as AudioWindow;
    const AudioContextCtor = window.AudioContext || audioWindow.webkitAudioContext;
    if (!AudioContextCtor) return;

    const ctx = audioWindow.globalAudioContext || new AudioContextCtor();
    if (ctx.state === "suspended") ctx.resume();

    const playPing = (startTime: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.type = "sine";
      osc.frequency.setValueAtTime(1046.5, startTime); // C6
      osc.frequency.exponentialRampToValueAtTime(1318.51, startTime + 0.1); // E6

      gain.gain.setValueAtTime(0, startTime);
      gain.gain.linearRampToValueAtTime(1, startTime + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.01, startTime + 0.3);

      osc.start(startTime);
      osc.stop(startTime + 0.35);
    };

    playPing(ctx.currentTime);
    playPing(ctx.currentTime + 0.3);
  } catch (e) {
    console.log("Audio/Vibration API blocked or unavailable", e);
  }
}

/**
 * Hook para escuchar las carreras disponibles en tiempo real.
 * Usa dos consultas acotadas en lugar de escuchar toda la colección:
 *  1. Pool abierto: status == OPEN, más recientes primero, con límite
 *     (requiere el índice compuesto rides: status + created_at, ver firestore.indexes.json).
 *  2. Carreras activas del conductor: driver_id == uid y status ACCEPTED / IN_PROGRESS.
 */
export function useAvailableRides(driverId: string) {
  const [openRides, setOpenRides] = useState<Ride[]>([]);
  const [myRides, setMyRides] = useState<Ride[]>([]);
  const [openLoaded, setOpenLoaded] = useState(false);
  const [myLoaded, setMyLoaded] = useState(false);
  const [ridesError, setRidesError] = useState<string | null>(null);
  const prevCountRef = useRef(0);

  useEffect(() => {
    const db = getFirebaseDb();
    if (!db) return;

    let unsubscribeOpen: (() => void) | undefined;
    let unsubscribeMine: (() => void) | undefined;

    const auth = getFirebaseAuth();
    if (!auth) {
      setRidesError("Firebase Auth no está inicializado en este navegador.");
      setOpenLoaded(true);
      setMyLoaded(true);
      return;
    }
    const unsubscribeAuth = onAuthStateChanged(auth, (user) => {
      unsubscribeOpen?.();
      unsubscribeMine?.();

      if (!user) {
        setRidesError("Sesión de Firebase Auth no activa en este subdominio. Inicia sesión directamente en tours.portalnecocli.com/ingresar.");
        setOpenLoaded(true);
        setMyLoaded(true);
        return;
      }

      setRidesError(null);
      const ridesRef = collection(db, "rides");

      unsubscribeOpen = onSnapshot(
        query(ridesRef, where("status", "==", "OPEN")),
        (snapshot) => {
          const list = snapshot.docs
            .map(toRide)
            .sort((a, b) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime())
            .slice(0, OPEN_RIDES_LIMIT);
          console.info("[useAvailableRides] OPEN rides recibidas:", list.length);
          setOpenRides(list);
          setOpenLoaded(true);
        },
        (err) => {
          console.warn("[useAvailableRides] open error:", err);
          setRidesError(err?.message || "No se pudieron cargar las carreras abiertas.");
          setOpenLoaded(true);
        },
      );

      unsubscribeMine = onSnapshot(
        query(
          ridesRef,
          where("driver_id", "==", driverId),
          where("status", "in", ["ACCEPTED", "IN_PROGRESS"]),
        ),
        (snapshot) => {
          setMyRides(snapshot.docs.map(toRide));
          setMyLoaded(true);
        },
        (err) => {
          console.warn("[useAvailableRides] mine error:", err);
          setMyLoaded(true);
        },
      );
    });

    return () => {
      unsubscribeAuth();
      unsubscribeOpen?.();
      unsubscribeMine?.();
    };
  }, [driverId]);

  useEffect(() => {
    if (openRides.length > prevCountRef.current) {
      notifyNewRide();
    }
    prevCountRef.current = openRides.length;
  }, [openRides]);

  const rides = useMemo(() => [...myRides, ...openRides], [myRides, openRides]);

  return { rides, loading: !(openLoaded && myLoaded), error: ridesError };
}

/**
 * Hook para escuchar las carreras de un pasajero específico en tiempo real.
 */
export function useCustomerRides(clientUid: string | undefined) {
  const [rides, setRides] = useState<Ride[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!clientUid) {
      setRides([]);
      setLoading(false);
      return;
    }

    const db = getFirebaseDb();
    if (!db) return;

    let unsubscribeSnapshot: (() => void) | undefined;

    import("firebase/auth").then(({ getAuth, onAuthStateChanged }) => {
      const auth = getAuth();
      const unsubscribeAuth = onAuthStateChanged(auth, (user) => {
        if (user) {
          const ridesRef = collection(db, "rides");
          const q = query(ridesRef, where("client_uid", "==", clientUid));

          unsubscribeSnapshot = onSnapshot(
            q,
            (snapshot) => {
              const customerRides: Ride[] = [];
              snapshot.forEach((doc) => {
                const data = doc.data() as Omit<Ride, "id">;
                customerRides.push({ id: doc.id, ...data });
              });
              customerRides.sort(
                (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
              );
              setRides(customerRides);
              setLoading(false);
            },
            (_error) => {
              setLoading(false);
            },
          );
        }
      });

      return () => {
        unsubscribeAuth();
        if (unsubscribeSnapshot) unsubscribeSnapshot();
      };
    });
  }, [clientUid]);

  return { rides, loading };
}
