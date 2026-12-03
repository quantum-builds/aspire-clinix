"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { Copy, ExternalLink } from "lucide-react";
import CustomButton from "@/app/(dashboards)/components/custom-components/CustomButton";
import CustomConfirmationModal from "@/app/(dashboards)/components/ConfirmationModal";
import NoContent1 from "@/app/(dashboards)/components/NoContent1";
import { Skeleton } from "@/components/ui/skeleton";
import { useGetQrCode, useGetQrStats } from "@/services/qrCodes/qrCodeQuery";
import {
  useArchiveQrCode,
  useDownloadQrCode,
  usePatchQrCode,
  useRegenerateQrCode,
} from "@/services/qrCodes/qrCodeMutation";
import { showToast } from "@/utils/defaultToastOptions";
import { getAxiosErrorMessage } from "@/utils/getAxiosErrorMessage";
import ChangeDestinationDialog from "./ChangeDestinationDialog";
import DestinationHistoryTable from "./DestinationHistoryTable";
import QrPrintGuide from "./QrPrintGuide";
import QrStats from "./QrStats";
import QrStatusBadge from "./QrStatusBadge";
import { copyToClipboard, formatDate } from "./qrUtils";

export default function QrCodeDetail({ id }: { id: string }) {
  const { push } = useRouter();
  const queryClient = useQueryClient();
  const [range, setRange] = useState("30d");
  const [destinationFilter, setDestinationFilter] = useState<string | undefined>();
  const [changeOpen, setChangeOpen] = useState(false);
  const [confirm, setConfirm] = useState<"archive" | "regenerate" | null>(null);

  const { data: qr, isLoading, isError } = useGetQrCode(id);
  const { data: stats, isLoading: statsLoading } = useGetQrStats(id, range, destinationFilter);

  const { mutate: patch, isPending: patching } = usePatchQrCode();
  const { mutate: archive, isPending: archiving } = useArchiveQrCode();
  const { mutate: regenerate, isPending: regenerating } = useRegenerateQrCode();
  const { mutate: download, isPending: downloading } = useDownloadQrCode();

  const onError = (error: unknown) => showToast("error", getAxiosErrorMessage(error));
  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ["qr-codes"] });
    queryClient.invalidateQueries({ queryKey: ["qr-code", id] });
  };

  if (isLoading) return <Skeleton className="h-[500px] w-full rounded-2xl" />;
  if (isError || !qr) return <NoContent1 text="QR code does not exist." />;

  const archived = qr.status === "ARCHIVED";
  const current = qr.currentDestination;
  const selectedVersion = stats?.versions.find((v) => v.id === destinationFilter);

  return (
    <div className="flex flex-col gap-5">
      {/* Header card */}
      <div className="bg-dashboardBarBackground rounded-2xl p-6 grid grid-cols-1 lg:grid-cols-[280px_1fr] gap-8">
        <div className="flex flex-col items-center gap-3">
          {qr.previewUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={qr.previewUrl}
              alt={`QR code for ${qr.name}`}
              className="w-[260px] h-[260px] border rounded-2xl bg-white"
            />
          ) : (
            <div className="w-[260px] h-[260px] border rounded-2xl flex items-center justify-center text-lightBlack">
              Preview unavailable
            </div>
          )}
          <CustomButton
            text="Download PNG"
            className="w-full"
            loading={downloading}
            handleOnClick={() => download(qr.id, { onError })}
          />
        </div>

        <div className="flex flex-col gap-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1">
              <p className="text-3xl font-medium">{qr.name}</p>
              <QrStatusBadge status={qr.status} />
            </div>
            {!archived && (
              <div className="flex flex-wrap gap-3">
                <CustomButton text="Change destination" handleOnClick={() => setChangeOpen(true)} />
                <CustomButton
                  text={qr.status === "ACTIVE" ? "Deactivate" : "Activate"}
                  style="secondary"
                  loading={patching}
                  handleOnClick={() =>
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
                    )
                  }
                />
                <CustomButton
                  text="Edit"
                  style="white"
                  handleOnClick={() => push(`/clinic/qr-codes/${qr.id}/edit`)}
                />
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="space-y-1">
              <p className="text-lightBlack">Printed QR link (never changes)</p>
              <div className="flex items-center gap-2 break-all">
                <span className="font-medium">{qr.qrUrl}</span>
                <button
                  type="button"
                  aria-label="Copy QR link"
                  onClick={async () => {
                    const ok = await copyToClipboard(qr.qrUrl);
                    showToast(ok ? "success" : "error", ok ? "Link copied" : "Could not copy");
                  }}
                >
                  <Copy size={16} />
                </button>
                <a href={qr.qrUrl} target="_blank" rel="noopener noreferrer" title="Test link">
                  <ExternalLink size={16} />
                </a>
              </div>
              <p className="text-xs text-lightBlack">
                Testing the link counts as a scan (unless repeated within 30 minutes).
              </p>
            </div>

            <div className="space-y-1">
              <p className="text-lightBlack">
                Current destination {current && <span>(v{current.version})</span>}
              </p>
              {current ? (
                <>
                  {current.label && <p className="font-medium">{current.label}</p>}
                  <p className="break-all">{current.url}</p>
                  <p className="text-xs text-lightBlack">
                    Since {formatDate(current.activeFrom, true)}
                    {current.addUtm && ` · UTM campaign: ${current.utmCampaign ?? "-"}`}
                  </p>
                </>
              ) : (
                <p>-</p>
              )}
              {qr.status !== "ACTIVE" && (
                <p className="text-sm text-red-600">
                  {archived ? "Archived" : "Inactive"}: scans currently go to the homepage.
                </p>
              )}
            </div>

            <div className="space-y-1">
              <p className="text-lightBlack">Created</p>
              <p>{formatDate(qr.createdAt, true)}</p>
            </div>
            <div className="space-y-1">
              <p className="text-lightBlack">Last scanned</p>
              <p>{formatDate(qr.lastScannedAt, true)}</p>
            </div>
          </div>

          {!archived && (
            <div className="flex flex-wrap gap-4 pt-2 border-t">
              <button
                type="button"
                className="text-sm text-lightBlack hover:underline"
                onClick={() => setConfirm("regenerate")}
              >
                Regenerate PNG (only if the website domain changed)
              </button>
              <button
                type="button"
                className="text-sm text-red-600 hover:underline"
                onClick={() => setConfirm("archive")}
              >
                Archive QR code
              </button>
            </div>
          )}
        </div>
      </div>

      <QrStats
        stats={stats}
        isLoading={statsLoading}
        range={range}
        onRangeChange={setRange}
        filterLabel={
          selectedVersion
            ? `v${selectedVersion.version}: ${selectedVersion.label || selectedVersion.url}`
            : undefined
        }
      />

      {stats && (
        <DestinationHistoryTable
          versions={stats.versions}
          selectedId={destinationFilter}
          onSelect={setDestinationFilter}
        />
      )}

      <QrPrintGuide />

      {!archived && (
        <ChangeDestinationDialog qr={qr} open={changeOpen} onOpenChange={setChangeOpen} />
      )}

      <CustomConfirmationModal
        isOpen={confirm === "archive"}
        onClose={() => setConfirm(null)}
        isPending={archiving}
        title="Archive this QR code?"
        description={
          <>
            Printed copies of <b>/go/{qr.slug}</b> will redirect to the homepage. The slug can
            never be reused. Scan history is kept.
          </>
        }
        confirmText="Archive"
        onConfirm={() =>
          archive(qr.id, {
            onSuccess: () => {
              showToast("success", "QR code archived");
              setConfirm(null);
              refresh();
            },
            onError,
          })
        }
      />

      <CustomConfirmationModal
        isOpen={confirm === "regenerate"}
        onClose={() => setConfirm(null)}
        isPending={regenerating}
        title="Regenerate the QR image?"
        description="The image is rebuilt for the current website domain. Only needed if the domain changed: already-printed codes keep working only if their old domain still points to this site."
        confirmText="Regenerate"
        onConfirm={() =>
          regenerate(qr.id, {
            onSuccess: () => {
              showToast("success", "QR image regenerated");
              setConfirm(null);
              refresh();
            },
            onError,
          })
        }
      />
    </div>
  );
}
