import { type NextRequest, NextResponse } from "next/server";
import { getNfcTag, recordNfcScan } from "@/lib/nfc/repository";
import { resolveNfcDestination } from "@/lib/nfc/resolve";
import { NFC_CODE_REGEX } from "@/lib/validations/nfc.schema";

export const dynamic = "force-dynamic";

type GoRouteContext = { params: Promise<{ code: string }> };

function redirectNoStore(url: string) {
  const response = NextResponse.redirect(url, 307);

  response.headers.set("Cache-Control", "no-store");

  return response;
}

export async function GET(request: NextRequest, { params }: GoRouteContext) {
  const { code: rawCode } = await params;
  const code = rawCode.toLowerCase();
  const origin = request.nextUrl.origin;

  if (!NFC_CODE_REGEX.test(code)) {
    return redirectNoStore(resolveNfcDestination(null, origin));
  }

  try {
    const tag = await getNfcTag(code);

    if (tag) {
      // La métrica nunca debe tumbar la redirección.
      await recordNfcScan(code).catch(() => undefined);
    }

    return redirectNoStore(resolveNfcDestination(tag, origin));
  } catch {
    return redirectNoStore(resolveNfcDestination(null, origin));
  }
}
