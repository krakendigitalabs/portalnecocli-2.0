"use client";

import type { IdTokenResult, User } from "firebase/auth";
import { onIdTokenChanged, signInWithCustomToken, signOut } from "firebase/auth";
import { createContext, useEffect, useMemo, useRef, useState } from "react";
import { getPrimaryRole, resolveAuthorizationFromClaims } from "@/lib/auth/roles";
import { syncServerSession } from "@/lib/auth/session-client";
import { getFirebaseAuth } from "@/lib/firebase/client";
import { hasFirebasePublicConfig } from "@/lib/firebase/config";
import type { AuthSession, AuthUser } from "@/types/auth";

type FirebaseAuthContextValue = AuthSession;

export const FirebaseAuthContext = createContext<FirebaseAuthContextValue>({
  status: "loading",
  user: null,
  hasFirebaseConfig: false,
});

type FirebaseAuthProviderProps = {
  children: React.ReactNode;
};

function mapAuthUser(tokenResult: IdTokenResult, firebaseUser: User): AuthUser {
  const claims = tokenResult.claims as Record<string, unknown>;
  const authorization = resolveAuthorizationFromClaims(claims);

  return {
    uid: firebaseUser.uid,
    email: firebaseUser.email,
    displayName: firebaseUser.displayName,
    photoURL: firebaseUser.photoURL,
    emailVerified: firebaseUser.emailVerified,
    roles: authorization.roles,
    primaryRole: getPrimaryRole(authorization.roles),
    claimsSource: authorization.source,
    tenantId: authorization.scope.tenantId,
    scope: authorization.scope,
  };
}

export function FirebaseAuthProvider({ children }: FirebaseAuthProviderProps) {
  const [session, setSession] = useState<AuthSession>(() => {
    const hasConfig = hasFirebasePublicConfig();

    return {
      status: hasConfig ? "loading" : "unconfigured",
      user: null,
      hasFirebaseConfig: hasConfig,
    };
  });

  const hydrationAttemptedRef = useRef(false);
  const lastSyncedTokenRef = useRef<string | null>(null);

  useEffect(() => {
    if (!hasFirebasePublicConfig()) {
      setSession({
        status: "unconfigured",
        user: null,
        hasFirebaseConfig: false,
      });

      return undefined;
    }

    const auth = getFirebaseAuth();

    if (!auth) {
      setSession({
        status: "unconfigured",
        user: null,
        hasFirebaseConfig: false,
      });

      return undefined;
    }

    const unsubscribe = onIdTokenChanged(auth, (firebaseUser) => {
      void (async () => {
        if (!firebaseUser) {
          lastSyncedTokenRef.current = null;

          // Intentar hidratar Firebase Auth desde la cookie de sesión del servidor (útil en subdominios)
          if (!hydrationAttemptedRef.current) {
            hydrationAttemptedRef.current = true;
            try {
              const res = await fetch("/api/auth/custom-token", { cache: "no-store" });
              if (res.ok) {
                const data = (await res.json()) as { customToken?: string };
                if (data.customToken) {
                  await signInWithCustomToken(auth, data.customToken);
                  return;
                }
              }
            } catch (error) {
              console.warn("Failed to hydrate client auth from server session.", { error });
            }
          }

          setSession((prev) =>
            prev.status === "unauthenticated" && prev.user === null
              ? prev
              : {
                  status: "unauthenticated",
                  user: null,
                  hasFirebaseConfig: true,
                },
          );

          return;
        }

        try {
          const tokenResult = await firebaseUser.getIdTokenResult();

          if (lastSyncedTokenRef.current !== tokenResult.token) {
            lastSyncedTokenRef.current = tokenResult.token;
            await syncServerSession(tokenResult.token);
          }

          const mappedUser = mapAuthUser(tokenResult, firebaseUser);

          setSession((prev) => {
            if (
              prev.status === "authenticated" &&
              prev.user?.uid === mappedUser.uid &&
              prev.user?.primaryRole === mappedUser.primaryRole &&
              prev.user?.roles.join(",") === mappedUser.roles.join(",")
            ) {
              return prev;
            }

            return {
              status: "authenticated",
              user: mappedUser,
              hasFirebaseConfig: true,
            };
          });
        } catch (error) {
          console.warn("Failed to refresh authenticated server session.", {
            error,
          });

          await signOut(auth);
        }
      })();
    });

    return unsubscribe;
  }, []);

  const contextValue = useMemo(() => session, [session]);

  return (
    <FirebaseAuthContext.Provider value={contextValue}>{children}</FirebaseAuthContext.Provider>
  );
}
