import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { SESSION_COOKIE_NAME } from "@/lib/auth/config";
import { getFirebaseAdminAuth, hasFirebaseAdminConfig } from "@/lib/firebase/admin";

export async function GET() {
  if (!hasFirebaseAdminConfig()) {
    return NextResponse.json({ error: "Firebase Admin not configured" }, { status: 500 });
  }

  const cookieStore = await cookies();
  const sessionCookie = cookieStore.get(SESSION_COOKIE_NAME)?.value;

  if (!sessionCookie) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const auth = getFirebaseAdminAuth();
    const decodedToken = await auth.verifySessionCookie(sessionCookie, true);
    const customToken = await auth.createCustomToken(decodedToken.uid);

    return NextResponse.json({ customToken });
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : "Unknown error";
    console.error("[Custom Token API] Failed:", errorMessage);
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
}
