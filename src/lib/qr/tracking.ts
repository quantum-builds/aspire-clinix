import { createHash } from "crypto";
import { QR_BOT_UA_REGEX } from "@/constants/qrCode";

export function isBot(userAgent: string): boolean {
  return !userAgent || QR_BOT_UA_REGEX.test(userAgent);
}

export function parseDevice(ua: string): "mobile" | "tablet" | "desktop" {
  if (/ipad|tablet|playbook|silk|(android(?!.*mobile))/i.test(ua)) return "tablet";
  if (/mobi|iphone|ipod|android|blackberry|iemobile|opera mini/i.test(ua)) return "mobile";
  return "desktop";
}

export function parseOs(ua: string): string {
  if (/iphone|ipad|ipod/i.test(ua)) return "iOS";
  if (/android/i.test(ua)) return "Android";
  if (/windows/i.test(ua)) return "Windows";
  if (/mac os x|macintosh/i.test(ua)) return "macOS";
  if (/linux/i.test(ua)) return "Linux";
  return "Other";
}

/** Hashes the IP with a secret so no raw IP is ever stored (GDPR). */
export function hashIp(ip: string): string | null {
  if (!ip || ip === "unknown") return null;
  const secret = process.env.QR_IP_HASH_SECRET || process.env.NEXTAUTH_SECRET || "";
  return createHash("sha256").update(`${ip}:${secret}`).digest("hex");
}

export function getCountry(headers: Headers): string | null {
  const c =
    headers.get("x-vercel-ip-country") || headers.get("cf-ipcountry") || "";
  return /^[A-Za-z]{2}$/.test(c) ? c.toUpperCase() : null;
}

export type DestinationForRedirect = {
  url: string;
  addUtm: boolean;
  utmSource: string;
  utmMedium: string;
  utmCampaign: string | null;
};

/** Resolves relative paths and appends UTM params without overwriting existing ones. */
export function buildFinalUrl(
  dest: DestinationForRedirect,
  appUrl: string,
): string {
  const url = new URL(dest.url, appUrl);
  if (dest.addUtm) {
    const params: [string, string | null][] = [
      ["utm_source", dest.utmSource],
      ["utm_medium", dest.utmMedium],
      ["utm_campaign", dest.utmCampaign],
    ];
    for (const [key, value] of params) {
      if (value && !url.searchParams.has(key)) {
        url.searchParams.set(key, value);
      }
    }
  }
  return url.toString();
}
