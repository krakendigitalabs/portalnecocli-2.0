import { NextResponse } from "next/server";
import { getServerAuthSession } from "@/lib/auth/server";
import { sendAccountCreatedEmails } from "@/lib/notifications/account-emails";

export async function POST(request: Request) {
  try {
    const session = await getServerAuthSession();
    if (!session) return NextResponse.json({ error: "No autorizado" }, { status: 401 });

    const body = (await request.json()) as { role?: string };
    const type = body.role === "merchant" ? "Comercio" : "Turista";
    await sendAccountCreatedEmails({
      email: session.user.email ?? "",
      name: session.user.displayName ?? session.user.email ?? type,
      type,
    });
    return NextResponse.json({ success: true });
  } catch (error: unknown) {
    console.error("[AccountEmail] Error notificando alta:", error);
    return NextResponse.json({ success: false }, { status: 200 });
  }
}
