import { getServerSession } from "next-auth";
import { headers } from "next/headers";
import { getAuthOptions } from "@/lib/auth";
import { resolvePanel } from "@/lib/panels";

// Session for server components, read from the current panel's cookie.
export async function getPanelSession() {
  return getServerSession(getAuthOptions(resolvePanel(await headers())));
}
