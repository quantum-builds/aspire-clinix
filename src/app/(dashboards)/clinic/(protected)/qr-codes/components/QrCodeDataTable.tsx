"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { Copy } from "lucide-react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { TableActionMenu } from "@/app/(dashboards)/components/custom-components/TableActionMenu";
import CustomButton from "@/app/(dashboards)/components/custom-components/CustomButton";
import NoContent1 from "@/app/(dashboards)/components/NoContent1";
import CustomConfirmationModal from "@/app/(dashboards)/components/ConfirmationModal";
import { TQrListParams, useGetQrCodes } from "@/services/qrCodes/qrCodeQuery";
import {
  useArchiveQrCode,
  useDownloadQrCode,
  usePatchQrCode,
} from "@/services/qrCodes/qrCodeMutation";
import { TQrCode } from "@/types/qrCode";
import { showToast } from "@/utils/defaultToastOptions";
import { getAxiosErrorMessage } from "@/utils/getAxiosErrorMessage";
import QrStatusBadge from "./QrStatusBadge";
import { copyToClipboard, formatDate } from "./qrUtils";

const STATUS_FILTERS: { value: NonNullable<TQrListParams["status"]> | ""; label: string }[] = [
  { value: "", label: "Active & inactive" },
  { value: "ACTIVE", label: "Active" },
  { value: "INACTIVE", label: "Inactive" },
  { value: "ARCHIVED", label: "Archived" },
  { value: "ALL", label: "All" },
];

const HEADERS = [
  "Name",
  "QR link",
  "Current destination",
  "Status",
  "Scans",
  "Unique",
  "Last scanned",
  "Actions",
];

export default function QrCodeDataTable() {
  const { push } = useRouter();
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<TQrListParams["status"] | "">("");
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [archiveTarget, setArchiveTarget] = useState<TQrCode | null>(null);

  // Debounce search
  useEffect(() => {
    const t = setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 400);
    return () => clearTimeout(t);
  }, [searchInput]);

  const { data, isLoading, isError } = useGetQrCodes({
    page,
    status: status || undefined,
    search: search || undefined,
  });

  const { mutate: archive, isPending: archiving } = useArchiveQrCode();
  const { mutate: patch } = usePatchQrCode();
  const { mutate: download } = useDownloadQrCode();

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ["qr-codes"] });
    queryClient.invalidateQueries({ queryKey: ["qr-code"] });
  };

  const onError = (error: unknown) => showToast("error", getAxiosErrorMessage(error));

  const limitReached = !!data && data.activeCount >= data.maxActive;

  const getMenuOptions = (qr: TQrCode) => {
    const options = [
      { label: "View", onClick: () => push(`/clinic/qr-codes/${qr.id}`) },
      {
        label: "Download PNG",
        onClick: () => download(qr.id, { onError }),
      },
    ];
    if (qr.status !== "ARCHIVED") {
      options.push(
        { label: "Edit", onClick: () => push(`/clinic/qr-codes/${qr.id}/edit`) },
        {
          label: qr.status === "ACTIVE" ? "Deactivate" : "Activate",
          onClick: () =>
            patch(
              {
                id: qr.id,
                payload: { status: qr.status === "ACTIVE" ? "INACTIVE" : "ACTIVE" },
              },
              {
                onSuccess: () => {
                  showToast("success", "Status updated");
                  refresh();
                },
                onError,
              },
            ),
        },
        { label: "Archive", onClick: () => setArchiveTarget(qr) },
      );
    }
    return options;
  };

  return (
    <div className="flex flex-col gap-4">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-4 bg-dashboardBarBackground rounded-2xl px-6 py-4">
        <div className="flex flex-wrap items-center gap-3">
          <Input
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search by name or slug"
            maxLength={100}
            className="bg-gray px-6 py-3 h-[48px] rounded-2xl w-[280px]"
          />
          <select
            value={status}
            onChange={(e) => {
              setStatus(e.target.value as TQrListParams["status"] | "");
              setPage(1);
            }}
            className="bg-gray px-4 h-[48px] rounded-2xl text-dashboardTextBlack"
          >
            {STATUS_FILTERS.map((f) => (
              <option key={f.label} value={f.value}>
                {f.label}
              </option>
            ))}
          </select>
        </div>
        <div className="flex items-center gap-4">
          {data && (
            <p className="text-lightBlack">
              {data.activeCount} / {data.maxActive} QR codes used
            </p>
          )}
          <div title={limitReached ? "QR limit reached. Archive an unused code first." : undefined}>
            <CustomButton
              text="Create QR Code"
              href={limitReached ? undefined : "/clinic/qr-codes/new"}
              disabled={limitReached}
            />
          </div>
        </div>
      </div>

      {isLoading ? (
        <div className="flex flex-col gap-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-16 w-full rounded-full" />
          ))}
        </div>
      ) : isError || !data || data.items.length === 0 ? (
        <NoContent1
          text={search || status ? "No QR codes match your filters." : "No QR code created yet!!!"}
        />
      ) : (
        <div className="w-full overflow-x-auto rounded-2xl px-4 pb-4 pt-4 tracking-tightest">
          <Table className="border-separate border-spacing-y-3 min-w-max">
            <TableHeader>
              <TableRow className="bg-dashboardBarBackground">
                {HEADERS.map((h, i) => (
                  <TableHead
                    key={h}
                    className={`px-6 py-4 text-xl text-dashboardTextBlack font-medium ${
                      i === 0 ? "rounded-l-full" : i === HEADERS.length - 1 ? "rounded-r-full" : ""
                    }`}
                  >
                    {h}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.items.map((qr) => (
                <TableRow key={qr.id} className="text-lg hover:bg-gray text-dashboardTextBlack">
                  <TableCell className="px-6 py-4 rounded-l-full">
                    <button
                      type="button"
                      onClick={() => push(`/clinic/qr-codes/${qr.id}`)}
                      className="hover:underline text-left"
                    >
                      {qr.name}
                    </button>
                  </TableCell>
                  <TableCell className="px-6 py-4">
                    <div className="flex items-center gap-2">
                      <span className="text-base">/go/{qr.slug}</span>
                      <button
                        type="button"
                        aria-label="Copy QR link"
                        onClick={async () => {
                          const copied = await copyToClipboard(qr.qrUrl);
                          showToast(
                            copied ? "success" : "error",
                            copied ? "Link copied" : "Could not copy",
                          );
                        }}
                        className="text-lightBlack hover:text-dashboardTextBlack"
                      >
                        <Copy size={16} />
                      </button>
                    </div>
                  </TableCell>
                  <TableCell className="px-6 py-4 max-w-[280px] truncate">
                    <span title={qr.currentDestination?.url}>
                      {qr.currentDestination?.label || qr.currentDestination?.url || "-"}
                    </span>
                    {qr.currentDestination && (
                      <span className="ml-2 text-sm text-lightBlack">
                        v{qr.currentDestination.version}
                      </span>
                    )}
                  </TableCell>
                  <TableCell className="px-6 py-4">
                    <QrStatusBadge status={qr.status} />
                  </TableCell>
                  <TableCell className="px-6 py-4">{qr.scanCount}</TableCell>
                  <TableCell className="px-6 py-4">{qr.uniqueCount}</TableCell>
                  <TableCell className="px-6 py-4">{formatDate(qr.lastScannedAt, true)}</TableCell>
                  <TableCell className="px-6 py-4 rounded-r-full">
                    <TableActionMenu options={getMenuOptions(qr)} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>

          {data.totalPages > 1 && (
            <div className="flex items-center justify-end gap-3 mt-4">
              <CustomButton
                text="Previous"
                style="secondary"
                disabled={page <= 1}
                handleOnClick={() => setPage((p) => Math.max(1, p - 1))}
              />
              <p>
                Page {data.page} of {data.totalPages}
              </p>
              <CustomButton
                text="Next"
                style="secondary"
                disabled={page >= data.totalPages}
                handleOnClick={() => setPage((p) => p + 1)}
              />
            </div>
          )}
        </div>
      )}

      <CustomConfirmationModal
        isOpen={!!archiveTarget}
        onClose={() => setArchiveTarget(null)}
        isPending={archiving}
        title="Archive this QR code?"
        description={
          <>
            Printed copies of <b>/go/{archiveTarget?.slug}</b> will redirect to the homepage.
            The slug can never be reused. Scan history is kept.
          </>
        }
        confirmText="Archive"
        onConfirm={() =>
          archiveTarget &&
          archive(archiveTarget.id, {
            onSuccess: () => {
              showToast("success", "QR code archived");
              setArchiveTarget(null);
              refresh();
            },
            onError,
          })
        }
      />
    </div>
  );
}
