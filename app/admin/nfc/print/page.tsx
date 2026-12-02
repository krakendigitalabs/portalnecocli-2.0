import QRCode from "qrcode";
import { PrintButton } from "@/components/admin/nfc-print-button";
import { requireRole } from "@/lib/auth/server";
import { buildNfcPermanentUrl } from "@/lib/nfc/presets";
import { NFC_CODE_REGEX } from "@/lib/validations/nfc.schema";

export const dynamic = "force-dynamic";

type PrintPageProps = { searchParams: Promise<{ codes?: string; size?: string }> };

const SIZE_CM = { keychain: 2.5, card: 3.5 } as const;

export default async function NfcPrintPage({ searchParams }: PrintPageProps) {
  await requireRole(["admin", "super_admin"], { nextPath: "/admin/nfc" });

  const { codes: rawCodes = "", size = "keychain" } = await searchParams;
  const sizeCm = size === "card" ? SIZE_CM.card : SIZE_CM.keychain;
  const codes = [...new Set(rawCodes.toLowerCase().split(","))]
    .filter((code) => NFC_CODE_REGEX.test(code))
    .slice(0, 120);
  const stickers = await Promise.all(
    codes.map(async (code) => ({
      code,
      svg: await QRCode.toString(buildNfcPermanentUrl(code), {
        type: "svg",
        errorCorrectionLevel: "H",
        margin: 1,
      }),
    })),
  );

  return (
    <div className="space-y-4">
      <style>{`@media print { body * { visibility: hidden } #nfc-print-sheet, #nfc-print-sheet * { visibility: visible } #nfc-print-sheet { position: absolute; left: 0; top: 0 } @page { margin: 1cm } }`}</style>
      <div className="flex items-center justify-between rounded-2xl bg-white p-4 shadow-soft">
        <p className="text-sm text-ink/70">
          {stickers.length} QR · sticker {sizeCm} × {sizeCm} cm
        </p>
        <PrintButton />
      </div>
      <div id="nfc-print-sheet" className="flex flex-wrap gap-3 bg-white p-4">
        {stickers.map((sticker) => (
          <figure key={sticker.code} className="m-0 text-center" style={{ width: `${sizeCm}cm` }}>
            <div
              style={{ width: `${sizeCm}cm`, height: `${sizeCm}cm` }}
              // biome-ignore lint/security/noDangerouslySetInnerHtml: SVG generado localmente por qrcode
              dangerouslySetInnerHTML={{ __html: sticker.svg }}
            />
            <figcaption className="text-[8px] font-bold text-ink">
              {sticker.code.toUpperCase()} · portalnecocli.com
            </figcaption>
          </figure>
        ))}
      </div>
    </div>
  );
}
