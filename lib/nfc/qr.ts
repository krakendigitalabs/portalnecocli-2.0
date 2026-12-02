import QRCode from "qrcode";
import { buildNfcPermanentUrl } from "@/lib/nfc/presets";

const QR_OPTIONS = { errorCorrectionLevel: "H", margin: 2 } as const;
const PNG_SIZE = 1024;
const LABEL_HEIGHT = 96;

export function buildQrSvg(code: string): Promise<string> {
  return QRCode.toString(buildNfcPermanentUrl(code), { ...QR_OPTIONS, type: "svg" });
}

export function buildQrPreviewDataUrl(code: string): Promise<string> {
  return QRCode.toDataURL(buildNfcPermanentUrl(code), { ...QR_OPTIONS, width: 320 });
}

/** PNG HD 1024×1024 en navegador; con etiqueta inferior opcional (ej. "K001 · portalnecocli.com"). */
export async function buildQrPngDataUrl(code: string, withLabel: boolean): Promise<string> {
  const qrSize = withLabel ? PNG_SIZE - LABEL_HEIGHT : PNG_SIZE;
  const qrCanvas = document.createElement("canvas");

  await QRCode.toCanvas(qrCanvas, buildNfcPermanentUrl(code), { ...QR_OPTIONS, width: qrSize });

  const canvas = document.createElement("canvas");

  canvas.width = PNG_SIZE;
  canvas.height = PNG_SIZE;

  const context = canvas.getContext("2d");

  if (!context) {
    throw new Error("Canvas no disponible");
  }

  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, PNG_SIZE, PNG_SIZE);
  context.drawImage(qrCanvas, (PNG_SIZE - qrSize) / 2, 0, qrSize, qrSize);

  if (withLabel) {
    context.fillStyle = "#0F172A";
    context.font = "bold 52px system-ui, sans-serif";
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText(
      `${code.toUpperCase()} · portalnecocli.com`,
      PNG_SIZE / 2,
      PNG_SIZE - LABEL_HEIGHT / 2,
    );
  }

  return canvas.toDataURL("image/png");
}

export function downloadHref(href: string, filename: string) {
  const anchor = document.createElement("a");

  anchor.href = href;
  anchor.download = filename;
  anchor.click();
}

export function downloadSvg(svg: string, filename: string) {
  const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));

  downloadHref(url, filename);
  URL.revokeObjectURL(url);
}
