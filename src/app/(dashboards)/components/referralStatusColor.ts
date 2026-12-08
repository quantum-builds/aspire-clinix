import { ReferralRequestStatus, CallStatus } from "@prisma/client";

// Status dot colours for referrals. Same colours as the analytics charts
// (ReferralStatusChart, ReferralFunnelChart and CallStatusChart), so a status
// looks the same everywhere.
//
// Keep this file under src/app: tailwind.config.ts only scans src/app,
// src/components and src/pages, so these arbitrary classes are only generated
// from files in those folders.
export const getStatusColor = (status: string) => {
  switch (status) {
    // Request statuses
    case ReferralRequestStatus.ACCEPTED:
      return "bg-[hsl(var(--chart-1,30_10%_24%))]";
    case ReferralRequestStatus.REJECTED_BY_DENTIST:
      return "bg-[hsl(var(--chart-2,32_38%_50%))]";
    case ReferralRequestStatus.PENDING_REVIEW:
      return "bg-[hsl(var(--chart-3,34_23%_64%))]";
    case ReferralRequestStatus.ASSIGNED:
      return "bg-[hsl(var(--chart-4,30_13%_41%))]";
    case ReferralRequestStatus.REJECTED_BY_PATIENT:
      return "bg-[hsl(var(--chart-6,33_52%_80%))]";

    // Call statuses
    case CallStatus.PENDING:
      return "bg-[hsl(var(--chart-1,30_10%_24%))]";
    case CallStatus.REJECTED:
      return "bg-[hsl(var(--chart-2,32_38%_50%))]";
    case CallStatus.AWAITING:
      return "bg-[hsl(var(--chart-3,34_23%_64%))]";
    case CallStatus.CONFIRM:
      return "bg-[hsl(var(--chart-4,30_13%_41%))]";
    case CallStatus.UNATTENDED:
      return "bg-[hsl(var(--chart-6,33_52%_80%))]";

    // UNASSIGNED, and a call status that is not set yet
    default:
      return "bg-[hsl(var(--chart-5,35_21%_83%))]";
  }
};
