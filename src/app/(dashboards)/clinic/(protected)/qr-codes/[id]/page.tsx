"use client";
import { useParams } from "next/navigation";
import PageTopBar from "@/app/(dashboards)/components/custom-components/PageTopBar";
import QrCodeDetail from "../components/QrCodeDetail";

export default function QrCodeDetailPage() {
  const { id } = useParams<{ id: string }>();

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
        <QrCodeDetail id={id} />
      </div>
    </div>
  );
}
