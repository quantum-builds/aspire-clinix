import { TQrCodeStatus } from "@/types/qrCode";

const STYLES: Record<TQrCodeStatus, { dot: string; label: string }> = {
  ACTIVE: { dot: "bg-green", label: "Active" },
  INACTIVE: { dot: "bg-yellow-500", label: "Inactive" },
  ARCHIVED: { dot: "bg-gray-400", label: "Archived" },
};

export default function QrStatusBadge({ status }: { status: TQrCodeStatus }) {
  const style = STYLES[status];
  return (
    <div className="flex gap-2 items-center">
      <span className={`size-3 rounded-sm ${style.dot}`} />
      <span>{style.label}</span>
    </div>
  );
}
