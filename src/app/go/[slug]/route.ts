import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/db";
import { QR_REPEAT_WINDOW_MS, QR_SLUG_REGEX } from "@/constants/qrCode";
import { getClientIp } from "@/lib/rateLimit";
import { qrPublicScanLimiter, safeAppUrl } from "@/lib/qr/server";
import { validateDestination } from "@/lib/qr/validateDestination";
import {
  buildFinalUrl,
  getCountry,
  hashIp,
  isBot,
  parseDevice,
  parseOs,
} from "@/lib/qr/tracking";

// Public QR redirect. The printed QR encodes this URL; the destination can
// change at any time. Always 302 + no-store so changes apply on the next scan.
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type Ctx = { params: { slug: string } };

function redirect(url: string) {
  const res = NextResponse.redirect(url, 302);
  res.headers.set("Cache-Control", "no-store, max-age=0");
  res.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  res.headers.set("X-Robots-Tag", "noindex, nofollow");
  return res;
}

async function handle(req: NextRequest, rawSlug: string, isHead: boolean) {
  const appUrl = safeAppUrl() ?? req.nextUrl.origin;
  const fallback = new URL("/", appUrl).toString();

  const slug = (rawSlug || "").toLowerCase();
  if (!QR_SLUG_REGEX.test(slug)) return redirect(fallback);

  let qr;
  try {
    qr = await prisma.qrCode.findUnique({
      where: { slug },
      select: {
        id: true,
        status: true,
        currentDestination: {
          select: {
            id: true,
            url: true,
            addUtm: true,
            utmSource: true,
            utmMedium: true,
            utmCampaign: true,
          },
        },
      },
    });
  } catch (error) {
    console.error("[go] lookup failed", error);
    return redirect(fallback);
  }

  const dest = qr?.currentDestination;
  if (!qr || qr.status !== "ACTIVE" || !dest) return redirect(fallback);

  // Defence in depth: re-validate in case a row was edited directly.
  const check = validateDestination(dest.url, appUrl);
  if (!check.ok) {
    console.error(`[go] invalid stored destination for qr ${qr.id}: ${check.error}`);
    return redirect(fallback);
  }

  let finalUrl: string;
  try {
    finalUrl = buildFinalUrl({ ...dest, url: check.url }, appUrl);
  } catch (error) {
    console.error("[go] building final URL failed", error);
    return redirect(fallback);
  }

  // Scan logging — never blocks the redirect.
  const userAgent = req.headers.get("user-agent") ?? "";
  const ip = getClientIp(req.headers);
  if (!isHead && !isBot(userAgent) && !qrPublicScanLimiter.isLimited(ip)) {
    try {
      const ipHash = hashIp(ip);
      const now = new Date();
      const repeat = ipHash
        ? await prisma.qrScan.findFirst({
            where: {
              qrCodeId: qr.id,
              ipHash,
              scannedAt: { gte: new Date(now.getTime() - QR_REPEAT_WINDOW_MS) },
            },
            select: { id: true },
          })
        : null;
      const isRepeat = !!repeat;
      const uniqueInc = isRepeat ? 0 : 1;

      await prisma.$transaction([
        prisma.qrScan.create({
          data: {
            qrCodeId: qr.id,
            destinationId: dest.id,
            scannedAt: now,
            isRepeat,
            device: parseDevice(userAgent),
            os: parseOs(userAgent),
            country: getCountry(req.headers),
            userAgent: userAgent.slice(0, 512) || null,
            referrer: req.headers.get("referer")?.slice(0, 512) || null,
            ipHash,
          },
        }),
        prisma.qrCode.update({
          where: { id: qr.id },
          data: {
            scanCount: { increment: 1 },
            uniqueCount: { increment: uniqueInc },
            lastScannedAt: now,
          },
        }),
        prisma.qrDestination.update({
          where: { id: dest.id },
          data: {
            scanCount: { increment: 1 },
            uniqueCount: { increment: uniqueInc },
          },
        }),
      ]);
    } catch (error) {
      console.error("[go] scan logging failed", error);
    }
  }

  return redirect(finalUrl);
}

export async function GET(req: NextRequest, { params }: Ctx) {
  return handle(req, params.slug, false);
}

export async function HEAD(req: NextRequest, { params }: Ctx) {
  return handle(req, params.slug, true);
}
