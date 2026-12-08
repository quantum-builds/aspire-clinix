import { Response } from "@/types/common";
import { TReferralBreakdown, TTopReferrers } from "@/types/referral-analytics";
import {
  getReferralBreakdown,
  getTopReferrers,
} from "@/services/referralAnalytics/referralAnalyticsQuery";
import NoContent1 from "@/app/(dashboards)/components/NoContent1";
import TopReferrersChart from "./TopReferrersChart";
import ReferralFunnelChart from "./ReferralFunnelChart";
import ReferralSpecialtyChart from "./ReferralSpecialtyChart";
import CallStatusChart from "./CallStatusChart";

interface ReferralBreakdownWrapperProps {
  after: string;
  before: string;
}

export default async function ReferralBreakdownWrapper({
  after,
  before,
}: ReferralBreakdownWrapperProps) {
  const [response, topReferrersResponse]: [
    Response<TReferralBreakdown>,
    Response<TTopReferrers>,
  ] = await Promise.all([
    getReferralBreakdown({ after, before }),
    getTopReferrers({ after, before, limit: 10 }),
  ]);

  if (!response.status || !response.data) {
    return <NoContent1 />;
  }

  return (
    <div className="grid xl:grid-cols-2 grid-cols-1 gap-6">
      {/* Top Referring Dentists replaces the Referral Status donut.
          The chart shows its own "No data" state when the list is empty. */}
      <TopReferrersChart
        referrers={topReferrersResponse?.data?.referrers ?? []}
      />
      <ReferralFunnelChart
        funnel={response.data.funnel}
        after={after}
        before={before}
      />
      <ReferralSpecialtyChart specialty={response.data.specialty} />
      <CallStatusChart callStatus={response.data.callStatus} />
    </div>
  );
}
