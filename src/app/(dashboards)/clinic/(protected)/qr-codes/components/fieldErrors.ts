import { isAxiosError } from "axios";

/** Extracts `{ fieldErrors }` returned by the QR API on 400/409. */
export function getServerFieldErrors(error: unknown): Record<string, string> {
  if (!isAxiosError(error)) return {};
  const fieldErrors = error.response?.data?.data?.fieldErrors as
    | Record<string, string[] | undefined>
    | undefined;
  if (!fieldErrors) return {};
  const result: Record<string, string> = {};
  for (const [key, messages] of Object.entries(fieldErrors)) {
    if (messages?.[0]) result[key] = messages[0];
  }
  return result;
}
