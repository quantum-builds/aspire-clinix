import PageTopBar from "@/app/(dashboards)/components/custom-components/PageTopBar";
import QrCodeForm from "../components/QrCodeForm";

export default function NewQrCodePage() {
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
        <QrCodeForm />
      </div>
    </div>
  );
}
