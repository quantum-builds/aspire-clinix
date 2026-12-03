import { getToken } from "next-auth/jwt";
import { NextRequest, NextResponse } from "next/server";
import { TokenRoles } from "@/constants/UserRoles";
import { createResponse } from "@/utils/createResponse";

type AdminCheck =
  | { ok: true; adminId: string }
  | { ok: false; response: NextResponse };

/** API routes are not covered by middleware, so every QR handler calls this. */
export async function requireAdmin(req: NextRequest): Promise<AdminCheck> {
  const token = await getToken({ req, secret: process.env.NEXTAUTH_SECRET });

  if (!token) {
    return {
      ok: false,
      response: NextResponse.json(createResponse(false, "Unauthorized", null), {
        status: 401,
      }),
    };
  }

  if (token.role !== TokenRoles.ADMIN) {
    return {
      ok: false,
      response: NextResponse.json(createResponse(false, "Forbidden", null), {
        status: 403,
      }),
    };
  }

  return { ok: true, adminId: String(token.id ?? token.sub ?? "") };
}
