import type { Instrumentation } from "next";

export async function register() {
    // Hook oficial de Next.js 15 para observabilidad nativa sin SDKs externos.
}

export const onRequestError: Instrumentation.onRequestError = async (err, request, context) => {
    if (process.env.NEXT_RUNTIME === "nodejs") {
        const { reportSystemError } = await import("@/lib/observability/error-reporter");
        await reportSystemError({
            source: "server",
            error: err,
            route: context.routePath || request.path,
            method: request.method,
            routeType: context.routeType,
            routerKind: context.routerKind,
        });
    }
};