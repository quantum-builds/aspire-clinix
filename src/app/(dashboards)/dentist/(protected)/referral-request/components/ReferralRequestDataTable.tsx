"use client";

import {
  Table,
  TableHeader,
  TableBody,
  TableHead,
  TableRow,
  TableCell,
} from "@/components/ui/table";
import Image from "next/image";
import { CalenderInputIconV2 } from "@/assets";
import { useRouter } from "next/navigation";
import { TReferralRequest } from "@/types/referral-request";
import { formatDate } from "@/utils/formatDateTime";
import { TableActionMenu } from "@/app/(dashboards)/components/custom-components/TableActionMenu";
import { ReferralRequestStatus } from "@prisma/client";
import { getStatusColor } from "@/app/(dashboards)/components/referralStatusColor";

interface ReferralRequestDataTableProps {
  entries: TReferralRequest[];
}

const statusLabels: Record<string, string> = {
  [ReferralRequestStatus.PENDING_REVIEW]: "Pending Review",
  [ReferralRequestStatus.ACCEPTED]: "Accepted",
  [ReferralRequestStatus.REJECTED_BY_DENTIST]: "Rejected",
  [ReferralRequestStatus.REJECTED_BY_PATIENT]: "Rejected",
  [ReferralRequestStatus.UNASSIGNED]: "Unassigned",
  [ReferralRequestStatus.ASSIGNED]: "Bound",
};

export function ReferralRequestDataTable({ entries }: ReferralRequestDataTableProps) {
  const router = useRouter();

  const getMenuOptions = (entry: TReferralRequest) => [
    {
      label: "View",
      onClick: () => router.push(`/dentist/referral-request/${entry.id}`),
    },
  ];

  return (
    <div className="w-full overflow-x-auto">
      <Table className="table-auto border-separate border-spacing-y-3 min-w-max">
        <TableHeader>
          <TableRow>
            <TableHead className="px-6 py-4 bg-dashboardBarBackground rounded-l-full text-xl text-dashboardTextBlack font-medium">
              #
            </TableHead>
            <TableHead className="px-6 py-4 bg-dashboardBarBackground text-xl text-dashboardTextBlack font-medium">
              Patient Name
            </TableHead>
            <TableHead className="px-6 py-4 bg-dashboardBarBackground text-xl text-dashboardTextBlack font-medium">
              Referring Dentist
            </TableHead>
            <TableHead className="px-6 py-4 bg-dashboardBarBackground text-xl text-dashboardTextBlack font-medium">
              Status
            </TableHead>
            <TableHead className="px-6 py-4 bg-dashboardBarBackground text-xl text-dashboardTextBlack font-medium">
              Referral Date
            </TableHead>
            <TableHead className="px-6 py-4 bg-dashboardBarBackground rounded-r-full text-xl text-dashboardTextBlack font-medium">
              Actions
            </TableHead>
          </TableRow>
        </TableHeader>

        <TableBody>
          {entries.map((entry, index) => {
            const statusLabel =
              statusLabels[entry.requestStatus] ?? entry.requestStatus;

            return (
              <TableRow
                key={entry.id}
                className="text-lg hover:bg-gray text-dashboardTextBlack cursor-pointer"
                onClick={() => router.push(`/dentist/referral-request/${entry.id}`)}
              >
                <TableCell className="px-6 py-4 rounded-l-full">
                  {index+1}
                </TableCell>
                <TableCell className="px-6 py-4">
                  {entry.referralForm.patientName}
                </TableCell>
                <TableCell className="px-6 py-4">
                  {entry.referralForm.referralName}
                </TableCell>
                <TableCell className="px-6 py-4">
                  <div className="flex gap-2 items-center">
                    <div
                      className={`size-3 rounded-[4px] ${getStatusColor(entry.requestStatus)}`}
                    />
                    {statusLabel}
                  </div>
                </TableCell>
                <TableCell className="px-6 py-4 flex gap-1 items-center">
                  <Image
                    src={CalenderInputIconV2}
                    alt="calendar icon"
                    className="w-5 h-5"
                  />
                  {formatDate(entry.createdAt)}
                </TableCell>
                <TableCell className="px-6 py-4 rounded-r-full">
                  <TableActionMenu options={getMenuOptions(entry)} />
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}
