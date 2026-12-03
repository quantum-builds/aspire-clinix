import { format } from "date-fns";

export const formatDate = (value: string | null | undefined, withTime = false) =>
  value ? format(new Date(value), withTime ? "dd MMM yyyy, HH:mm" : "dd MMM yyyy") : "-";

export const copyToClipboard = async (text: string) => {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
};

/** "aspire main hoarding" -> "aspire-main-hoarding" (max 50 chars). */
export const slugify = (value: string) =>
  value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/[\s-]+/g, "-")
    .slice(0, 50)
    .replace(/^-+|-+$/g, "");
