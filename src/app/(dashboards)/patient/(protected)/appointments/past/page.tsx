import { Suspense } from "react";
import AppointmentGridWrapper from "./component/AppointmentGrid";
import { AppointmentGridSkeleton } from "./component/skeletons/AppointmentGrid";
import PageTopBar from "@/app/(dashboards)/components/custom-components/PageTopBar";
import CustomButton from "@/app/(dashboards)/components/custom-components/CustomButton";
import { AppointmentState } from "@/types/appointment";

export default async function PastAppointments(props: {
  searchParams?: Promise<{
    page?: string;
    status?: string;
    on?: string;
    before?: string;
    after?: string;
    appointmentType?: string;
    type?: string;
    filter?: string;
  }>;
}) {
  const searchParams = await props.searchParams;
  const status = searchParams?.status || "";
  const on = searchParams?.on || "";
  const appointmentType =
    searchParams?.appointmentType ||
    searchParams?.type ||
    searchParams?.filter ||
    "";

  // Default before date to today (YYYY-MM-DD format) for past appointments
  const today = new Date();
  const todayFormatted = today.toISOString().split('T')[0];
  const before = searchParams?.before || todayFormatted;

  const after = searchParams?.after || "";
  const page = Number(searchParams?.page) || 1;

  return (
    <div className="min-h-[103vh] flex flex-col gap-5">
      <PageTopBar
        pageHeading="Appointments"
        showBreathworkNote
        showSearch={false}
        showFilters={true}
        filtersBelow={true}
        restrictAfterToToday={true}
        restrictBeforeFromToday={true}
        
        statusOptions={[
          {
            value: AppointmentState.PENDING,
            label: AppointmentState.PENDING
          },
          {
            value: AppointmentState.CONFIRMED,
            label: AppointmentState.CONFIRMED
          },
          {
            value: AppointmentState.ARRIVED,
            label: AppointmentState.ARRIVED
          },
          {
            value: AppointmentState.INSURGERY,
            label: AppointmentState.INSURGERY
          },
          {
            value: AppointmentState.COMPLETED,
            label: AppointmentState.COMPLETED
          },
          {
            value: AppointmentState.CANCELLED,
            label: AppointmentState.CANCELLED
          },
          {
            value: AppointmentState.DIDNOTATTEND,
            label: AppointmentState.DIDNOTATTEND
          }
        ]}
        extraBtns={
          <CustomButton
            text="Book Dental Appointment"
            href="https://aspire-dental.portal.dental/"
            style="white"
          />
        }
      />
      <Suspense
        key={page + status + on + before + after + appointmentType}
        fallback={<AppointmentGridSkeleton />}
      >
        <AppointmentGridWrapper
          page={page}
          status={status}
          on={on}
          before={before}
          after={after}
          appointmentType={appointmentType}
        />
      </Suspense>
    </div>
  );
}
