// Limits and settings for the QR Code Manager. Tune values here.

export const QR_LIMITS = {
  MAX_ACTIVE_CODES: 100, // non-archived QR codes
  MAX_VERSIONS_PER_CODE: 500, // destination changes per QR code
  NAME_MIN: 3,
  NAME_MAX: 100,
  LABEL_MAX: 100,
  URL_MAX: 2048,
  UTM_MAX: 100,
  PAGE_SIZE: 20,
  PAGE_SIZE_MAX: 50,
} as const;

export const QR_RATE_LIMITS = {
  // admin create / update / destination change / regenerate
  ADMIN_WRITE: { limit: 30, windowMs: 60 * 60 * 1000 },
  // public /go/{slug} scan logging (redirect still happens over the limit)
  PUBLIC_SCAN: { limit: 60, windowMs: 60 * 1000 },
} as const;

export const QR_REPEAT_WINDOW_MS = 30 * 60 * 1000; // same visitor within 30 min = repeat

export const QR_PRESIGN_SECONDS = {
  PREVIEW: 5 * 60,
  DOWNLOAD: 2 * 60,
} as const;

export const QR_IMAGE = {
  WIDTH: 2048,
  MARGIN: 4, // quiet zone in modules
  ERROR_CORRECTION: "H" as const,
};

export const QR_S3_FOLDER = "uploads/aspire-clinic/qr-codes";

export const QR_SLUG_REGEX = /^[a-z0-9](?:[a-z0-9]|-(?=[a-z0-9])){1,48}[a-z0-9]$/;

export const QR_RESERVED_SLUGS = [
  "admin",
  "api",
  "go",
  "clinic",
  "patient",
  "dentist",
  "login",
  "static",
  "test",
  "null",
  "undefined",
];

export const QR_UTM_VALUE_REGEX = /^[a-zA-Z0-9_-]+$/;

export const QR_STATS_RANGES = {
  "7d": 7,
  "30d": 30,
  "90d": 90,
  "12m": 365,
} as const;

export type QrStatsRange = keyof typeof QR_STATS_RANGES;

// User agents that should be redirected but never counted as a scan.
export const QR_BOT_UA_REGEX =
  /bot|crawler|spider|crawling|facebookexternalhit|whatsapp|slackbot|telegrambot|twitterbot|linkedinbot|discordbot|skypeuripreview|preview|headless|curl|wget|python-requests/i;
