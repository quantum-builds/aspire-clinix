import NextAuth from "next-auth";
import type { NextRequest } from "next/server";
import { getAuthOptions } from "@/lib/auth";
import { resolvePanel } from "@/lib/panels";

// Built per request because the session cookie depends on the host.
function handler(
  req: NextRequest,
  context: { params: { nextauth: string[] } },
) {
  return NextAuth(getAuthOptions(resolvePanel(req.headers)))(req, context);
}

export { handler as GET, handler as POST };
