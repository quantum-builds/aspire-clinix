import { z } from "zod";
import {
  QR_LIMITS,
  QR_RESERVED_SLUGS,
  QR_SLUG_REGEX,
  QR_STATS_RANGES,
  QR_UTM_VALUE_REGEX,
} from "@/constants/qrCode";

// Shared by the API (server) and the admin form (client). No server imports here.

const emptyToUndefined = (v: unknown) =>
  typeof v === "string" && v.trim() === "" ? undefined : v;

const utmValue = z.preprocess(
  emptyToUndefined,
  z
    .string()
    .trim()
    .max(QR_LIMITS.UTM_MAX, `Max ${QR_LIMITS.UTM_MAX} characters`)
    .regex(QR_UTM_VALUE_REGEX, "Only letters, numbers, - and _")
    .optional(),
);

const label = z.preprocess(
  emptyToUndefined,
  z.string().trim().max(QR_LIMITS.LABEL_MAX, `Max ${QR_LIMITS.LABEL_MAX} characters`).optional(),
);

export const qrNameSchema = z
  .string()
  .trim()
  .min(QR_LIMITS.NAME_MIN, `Name must be at least ${QR_LIMITS.NAME_MIN} characters`)
  .max(QR_LIMITS.NAME_MAX, `Name must be at most ${QR_LIMITS.NAME_MAX} characters`);

export const qrSlugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(
    QR_SLUG_REGEX,
    "3–50 characters: lowercase letters, numbers and single hyphens (no hyphen at start/end)",
  )
  .refine((s) => !QR_RESERVED_SLUGS.includes(s), "This slug is reserved");

export const qrDestinationUrlSchema = z
  .string()
  .trim()
  .min(1, "Destination is required")
  .max(QR_LIMITS.URL_MAX, `Destination must be at most ${QR_LIMITS.URL_MAX} characters`);

const destinationFields = {
  destinationUrl: qrDestinationUrlSchema,
  label,
  addUtm: z.boolean().optional(),
  utmSource: utmValue,
  utmMedium: utmValue,
  utmCampaign: utmValue,
};

export const createQrCodeSchema = z
  .object({
    name: qrNameSchema,
    slug: qrSlugSchema,
    ...destinationFields,
  })
  .strict();

export const changeDestinationSchema = z.object(destinationFields).strict();

export const updateQrCodeSchema = z
  .object({
    name: qrNameSchema.optional(),
    status: z.enum(["ACTIVE", "INACTIVE"]).optional(),
  })
  .strict()
  .refine((d) => d.name !== undefined || d.status !== undefined, "Nothing to update");

export const listQrCodesQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce
    .number()
    .int()
    .min(1)
    .max(QR_LIMITS.PAGE_SIZE_MAX)
    .default(QR_LIMITS.PAGE_SIZE),
  status: z.enum(["ACTIVE", "INACTIVE", "ARCHIVED", "ALL"]).optional(),
  search: z.string().trim().max(100).optional(),
});

export const qrStatsQuerySchema = z.object({
  range: z
    .enum(Object.keys(QR_STATS_RANGES) as [keyof typeof QR_STATS_RANGES, ...(keyof typeof QR_STATS_RANGES)[]])
    .default("30d"),
  destinationId: z.string().trim().max(40).optional(),
});

export type TCreateQrCode = z.infer<typeof createQrCodeSchema>;
export type TChangeDestination = z.infer<typeof changeDestinationSchema>;
export type TUpdateQrCode = z.infer<typeof updateQrCodeSchema>;
