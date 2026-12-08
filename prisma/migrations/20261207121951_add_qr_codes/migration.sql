-- CreateEnum
CREATE TYPE "QrCodeStatus" AS ENUM ('ACTIVE', 'INACTIVE', 'ARCHIVED');

-- CreateTable
CREATE TABLE "QrCode" (
    "id" TEXT NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "slug" VARCHAR(50) NOT NULL,
    "status" "QrCodeStatus" NOT NULL DEFAULT 'ACTIVE',
    "currentDestinationId" TEXT,
    "pngKey" TEXT NOT NULL,
    "scanCount" INTEGER NOT NULL DEFAULT 0,
    "uniqueCount" INTEGER NOT NULL DEFAULT 0,
    "lastScannedAt" TIMESTAMP(3),
    "createdById" TEXT,
    "updatedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "archivedAt" TIMESTAMP(3),

    CONSTRAINT "QrCode_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QrDestination" (
    "id" TEXT NOT NULL,
    "qrCodeId" TEXT NOT NULL,
    "url" VARCHAR(2048) NOT NULL,
    "label" VARCHAR(100),
    "addUtm" BOOLEAN NOT NULL DEFAULT true,
    "utmSource" VARCHAR(100) NOT NULL DEFAULT 'qr',
    "utmMedium" VARCHAR(100) NOT NULL DEFAULT 'offline',
    "utmCampaign" VARCHAR(100),
    "version" INTEGER NOT NULL,
    "activeFrom" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "activeTo" TIMESTAMP(3),
    "scanCount" INTEGER NOT NULL DEFAULT 0,
    "uniqueCount" INTEGER NOT NULL DEFAULT 0,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "QrDestination_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QrScan" (
    "id" TEXT NOT NULL,
    "qrCodeId" TEXT NOT NULL,
    "destinationId" TEXT NOT NULL,
    "scannedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "isRepeat" BOOLEAN NOT NULL DEFAULT false,
    "device" VARCHAR(20),
    "os" VARCHAR(20),
    "country" VARCHAR(10),
    "userAgent" VARCHAR(512),
    "referrer" VARCHAR(512),
    "ipHash" VARCHAR(64),

    CONSTRAINT "QrScan_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "QrCode_slug_key" ON "QrCode"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "QrCode_currentDestinationId_key" ON "QrCode"("currentDestinationId");

-- CreateIndex
CREATE INDEX "QrCode_status_idx" ON "QrCode"("status");

-- CreateIndex
CREATE INDEX "QrDestination_qrCodeId_activeFrom_idx" ON "QrDestination"("qrCodeId", "activeFrom");

-- CreateIndex
CREATE UNIQUE INDEX "QrDestination_qrCodeId_version_key" ON "QrDestination"("qrCodeId", "version");

-- CreateIndex
CREATE INDEX "QrScan_qrCodeId_scannedAt_idx" ON "QrScan"("qrCodeId", "scannedAt");

-- CreateIndex
CREATE INDEX "QrScan_qrCodeId_ipHash_scannedAt_idx" ON "QrScan"("qrCodeId", "ipHash", "scannedAt");

-- CreateIndex
CREATE INDEX "QrScan_destinationId_scannedAt_idx" ON "QrScan"("destinationId", "scannedAt");

-- AddForeignKey
ALTER TABLE "QrCode" ADD CONSTRAINT "QrCode_currentDestinationId_fkey" FOREIGN KEY ("currentDestinationId") REFERENCES "QrDestination"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QrDestination" ADD CONSTRAINT "QrDestination_qrCodeId_fkey" FOREIGN KEY ("qrCodeId") REFERENCES "QrCode"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QrScan" ADD CONSTRAINT "QrScan_qrCodeId_fkey" FOREIGN KEY ("qrCodeId") REFERENCES "QrCode"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QrScan" ADD CONSTRAINT "QrScan_destinationId_fkey" FOREIGN KEY ("destinationId") REFERENCES "QrDestination"("id") ON DELETE CASCADE ON UPDATE CASCADE;
