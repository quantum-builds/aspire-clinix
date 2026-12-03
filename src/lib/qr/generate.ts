import QRCode from "qrcode";
import { QR_IMAGE, QR_S3_FOLDER } from "@/constants/qrCode";

/**
 * The public base URL baked into every printed QR.
 * Must be the production https domain — a wrong value here means reprinting.
 */
export function getAppUrl(): string {
  const raw = (process.env.NEXT_PUBLIC_APP_URL || "").trim().replace(/\/+$/, "");
  if (!raw) {
    throw new Error("NEXT_PUBLIC_APP_URL is not configured");
  }
  const parsed = new URL(raw);
  if (process.env.NODE_ENV === "production" && parsed.protocol !== "https:") {
    throw new Error("NEXT_PUBLIC_APP_URL must use https in production");
  }
  return parsed.origin;
}

export function buildQrTargetUrl(slug: string): string {
  return `${getAppUrl()}/go/${slug}`;
}

export function buildQrPngKey(qrCodeId: string): string {
  return `${QR_S3_FOLDER}/${qrCodeId}.png`;
}

export async function generateQrPng(url: string): Promise<Buffer> {
  return QRCode.toBuffer(url, {
    type: "png",
    errorCorrectionLevel: QR_IMAGE.ERROR_CORRECTION,
    margin: QR_IMAGE.MARGIN,
    width: QR_IMAGE.WIDTH,
    color: { dark: "#000000", light: "#FFFFFF" },
  });
}
