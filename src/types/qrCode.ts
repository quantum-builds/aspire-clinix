export type TQrCodeStatus = "ACTIVE" | "INACTIVE" | "ARCHIVED";

export type TQrDestination = {
  id: string;
  qrCodeId: string;
  url: string;
  label: string | null;
  addUtm: boolean;
  utmSource: string;
  utmMedium: string;
  utmCampaign: string | null;
  version: number;
  activeFrom: string;
  activeTo: string | null;
  scanCount: number;
  uniqueCount: number;
  createdById: string | null;
  createdAt: string;
};

export type TQrCode = {
  id: string;
  name: string;
  slug: string;
  status: TQrCodeStatus;
  currentDestinationId: string | null;
  currentDestination: TQrDestination | null;
  scanCount: number;
  uniqueCount: number;
  lastScannedAt: string | null;
  createdById: string | null;
  updatedById: string | null;
  createdAt: string;
  updatedAt: string;
  archivedAt: string | null;
  qrUrl: string; // https://<domain>/go/{slug}
};

export type TQrCodeDetail = TQrCode & {
  previewUrl: string | null; // presigned, 5 min
};

export type TQrCodeList = {
  items: TQrCode[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  activeCount: number; // non-archived
  maxActive: number;
};

export type TQrStatsVersion = {
  id: string;
  version: number;
  url: string;
  label: string | null;
  utmCampaign: string | null;
  activeFrom: string;
  activeTo: string | null;
  days: number;
  scanCount: number;
  uniqueCount: number;
  scansPerDay: number;
  createdById: string | null;
};

export type TQrStats = {
  range: string;
  summary: {
    lifetimeScans: number;
    lifetimeUnique: number;
    rangeScans: number;
    rangeUnique: number;
    last7Days: number;
    last30Days: number;
  };
  perDay: { date: string; scans: number; unique: number }[];
  devices: { device: string; count: number }[];
  os: { os: string; count: number }[];
  versions: TQrStatsVersion[];
  changeMarkers: { date: string; version: number }[];
};

export type TQrCreatePayload = {
  name: string;
  slug: string;
  destinationUrl: string;
  label?: string;
  addUtm?: boolean;
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
};

export type TQrChangeDestinationPayload = Omit<TQrCreatePayload, "name" | "slug">;

export type TQrUpdatePayload = {
  name?: string;
  status?: "ACTIVE" | "INACTIVE";
};
