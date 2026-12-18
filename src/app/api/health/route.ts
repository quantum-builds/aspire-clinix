import { NextResponse } from "next/server";
import prisma from "@/lib/db";

// Never cache: the answer must reflect the app and the database right now.
export const dynamic = "force-dynamic";

/**
 * Health check for the uptime monitor and the deploy script. 200 means the
 * app is running and can reach the database. The reply carries no data.
 */
export async function GET() {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return NextResponse.json(
      { status: "ok" },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    console.error("[health] database check failed");
    return NextResponse.json(
      { status: "unavailable" },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
