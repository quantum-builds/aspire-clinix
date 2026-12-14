import PageTopBar from "../../../components/custom-components/PageTopBar";
import QrCodeDataTable from "./components/QrCodeDataTable";

export default function QrCodesPage() {
  return (
    <div>
      <div className="min-h-screen flex flex-col gap-5">
        <PageTopBar
          pageHeading="QR Codes"
          showSearch={false}
          showFilters={false}
          statusOptions={[]}
        />
        <QrCodeDataTable />
      </div>
    </div>
  );
}
