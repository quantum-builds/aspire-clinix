"use client";
import { useParams } from "next/navigation";
import PageTopBar from "@/app/(dashboards)/components/custom-components/PageTopBar";
import NoContent1 from "@/app/(dashboards)/components/NoContent1";
import { Skeleton } from "@/components/ui/skeleton";
import { useGetQrCode } from "@/services/qrCodes/qrCodeQuery";
import EditQrCodeForm from "../../components/EditQrCodeForm";

export default function EditQrCodePage() {
  const { id } = useParams<{ id: string }>();
  const { data: qr, isLoading, isError } = useGetQrCode(id);

  return (
    <div>
      <div className="min-h-full flex flex-col gap-5 mb-10">
        <PageTopBar
          pageHeading="QR Codes"
          showSearch={false}
          showFilters={false}
          statusOptions={[]}
          showBackBtn={true}
        />
        {isLoading ? (
          <Skeleton className="h-[400px] w-full rounded-2xl" />
        ) : isError || !qr ? (
          <NoContent1 text="QR code does not exist." />
        ) : qr.status === "ARCHIVED" ? (
          <NoContent1 text="Archived QR codes cannot be edited." />
        ) : (
          <EditQrCodeForm qr={qr} />
        )}
      </div>
    </div>
  );
}
