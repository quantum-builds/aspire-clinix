import axios from "axios";
import { cookies, headers } from "next/headers";
import { PANEL_HEADER, resolvePanel } from "@/lib/panels";

export async function createServerAxios() {
  // API_BASE_URL is not a panel host, so the API route needs to be told which
  // panel's session cookie to read.
  const panel = resolvePanel(await headers());
  const cookieStore = await cookies();
  const cookieHeader = cookieStore
    .getAll()
    .map((c) => `${c.name}=${c.value}`)
    .join("; ");

  return axios.create({
    baseURL: process.env.API_BASE_URL,
    headers: {
      "Content-Type": "application/json",
      Cookie: cookieHeader,
      ...(panel ? { [PANEL_HEADER]: panel } : {}),
    },
  });
}
