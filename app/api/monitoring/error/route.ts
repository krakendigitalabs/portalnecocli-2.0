import { NextResponse } from "next/server";
import { z } from "zod";
import { reportSystemError } from "@/lib/observability/error-reporter";
import { enforceRateLimit } from "@/lib/security/rate-limit";

const ClientErrorSchema = z.object({
    name: z.string().max(120).optional().default("ClientError"),
    message: z.string().min(1).max(1000),
    stack: z.string().max(4000).optional().default(""),
    digest: z.string().max(120).optional(),
    route: z.string().max(300).optional().default("client"),
});

export async function POST(request: Request) {
    const rateLimited = await enforceRateLimit(request, {
        name: "client-errors",
        limit: 15,
        window: "5 m",
    });
    if (rateLimited) {
        return rateLimited;
    }

    try {
        const body = await request.json();
        const parsed = ClientErrorSchema.safeParse(body);

        if (!parsed.success) {
            return NextResponse.json({ ok: false, error: "Payload inválido" }, { status: 400 });
        }

        await reportSystemError({
            source: "client",
            error: {
                name: parsed.data.name,
                message: parsed.data.message,
                stack: parsed.data.stack,
            },
            digest: parsed.data.digest,
            route: parsed.data.route,
            userAgent: request.headers.get("user-agent") ?? undefined,
        });

        return NextResponse.json({ ok: true }, { status: 202 });
    } catch {
        return NextResponse.json({ ok: false }, { status: 400 });
    }
}