"use client";

import { useRouter } from "next/navigation";
import { Bar, BarChart, Cell, LabelList, XAxis, YAxis } from "recharts";
import {
  ChartConfig,
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart";
import { TReferralBreakdown } from "@/types/referral-analytics";
import { formatStatus } from "@/utils/formateStatus";
import ChartCard, { NoChartData } from "./ChartCard";

// E · Brand – Espresso & Gold
const TEXT = "var(--chart-text, #382F26)";
const MUTED = "var(--chart-muted, #6F665C)";
const SURFACE = "#FFFFFF";

// Stages in pipeline order: waiting → in progress → done → dropped out.
const BARS: { stage: string; statuses: string[] }[] = [
  { stage: "Unassigned", statuses: ["UNASSIGNED"] },
  { stage: "Accepted / Pending", statuses: ["ACCEPTED", "PENDING_REVIEW"] },
  { stage: "Assigned", statuses: ["ASSIGNED"] },
  {
    stage: "Rejected",
    statuses: ["REJECTED_BY_DENTIST", "REJECTED_BY_PATIENT"],
  },
];

// Same colour per status as the Referral Status donut, so both charts agree.
const COLORS: Record<string, string> = {
  UNASSIGNED: "hsl(var(--chart-5, 35 21% 83%))", // #DCD4C9 taupe
  PENDING_REVIEW: "hsl(var(--chart-3, 34 23% 64%))", // #B7A58D tan
  ACCEPTED: "hsl(var(--chart-1, 30 10% 24%))", // #423C36 espresso
  ASSIGNED: "hsl(var(--chart-4, 30 13% 41%))", // #7A6A58 brown
  REJECTED_BY_DENTIST: "hsl(var(--chart-2, 32 38% 50%))", // #B08350 deep gold
  REJECTED_BY_PATIENT: "hsl(var(--chart-6, 33 52% 80%))", // #E3CFB6 light gold
};

// Light segments get dark numbers, dark segments get white numbers.
const LIGHT_SEGMENTS = new Set([
  "UNASSIGNED",
  "PENDING_REVIEW",
  "REJECTED_BY_PATIENT",
]);

// Accepted (dark) first inside its bar so the pair reads dark → light.
const SEGMENTS = BARS.flatMap((bar) => bar.statuses);
const LEGEND_ORDER = [
  "UNASSIGNED",
  "PENDING_REVIEW",
  "ACCEPTED",
  "ASSIGNED",
  "REJECTED_BY_DENTIST",
  "REJECTED_BY_PATIENT",
];

const RADIUS = 6;

// Only the outer ends of a stacked bar are rounded.
// Order: [top-left, top-right, bottom-right, bottom-left].
function segmentRadius(
  row: Record<string, string | number>,
  status: string,
): [number, number, number, number] {
  const visible = SEGMENTS.filter((segment) => Number(row[segment]) > 0);
  const left = visible[0] === status ? RADIUS : 0;
  const right = visible[visible.length - 1] === status ? RADIUS : 0;
  return [left, right, right, left];
}

const chartConfig: ChartConfig = Object.fromEntries(
  SEGMENTS.map((status) => [
    status,
    { label: formatStatus(status), color: COLORS[status] },
  ]),
);

interface ReferralFunnelChartProps {
  funnel: TReferralBreakdown["funnel"];
  after: string;
  before: string;
}

export default function ReferralFunnelChart({
  funnel,
  after,
  before,
}: ReferralFunnelChartProps) {
  const router = useRouter();

  const counts: Record<string, number> = Object.fromEntries(
    funnel.map((item) => [item.stage, item.count]),
  );

  const data = BARS.map((bar) => {
    const row: Record<string, string | number> = { stage: bar.stage };
    let total = 0;
    SEGMENTS.forEach((status) => {
      const count = bar.statuses.includes(status) ? (counts[status] ?? 0) : 0;
      row[status] = count;
      total += count;
    });
    row.total = total;
    return row;
  });

  const hasData = data.some((row) => Number(row.total) > 0);

  const openReferrals = (status: string) => {
    const params = new URLSearchParams({ status, after, before });
    router.push(`/clinic/referrals?${params.toString()}`);
  };

  // Stage name on the left, its total in bold beside it.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const StageTick = ({ x, y, payload }: any) => {
    const row = data.find((item) => item.stage === payload.value);
    return (
      <text x={x} y={y} dy={4} textAnchor="end" fontSize={13}>
        <tspan style={{ fill: TEXT }}>{payload.value}</tspan>
        <tspan dx={8} style={{ fill: TEXT, fontWeight: 700 }}>
          {row?.total ?? 0}
        </tspan>
      </text>
    );
  };

  return (
    <ChartCard title="Referral to Appointment Funnel" className="flex flex-col">
      {hasData ? (
        <div className="flex flex-1 flex-col gap-4">
          <ChartContainer
            config={chartConfig}
            className="aspect-auto md:aspect-auto h-[230px] w-full"
          >
            <BarChart
              data={data}
              layout="vertical"
              margin={{ top: 4, right: 16, bottom: 4, left: 8 }}
              barCategoryGap={14}
            >
              <YAxis
                dataKey="stage"
                type="category"
                tickLine={false}
                axisLine={false}
                width={160}
                tick={<StageTick />}
              />
              <XAxis type="number" hide />
              <ChartTooltip
                cursor={{ fill: "var(--chart-grid, #F2EEE9)", radius: 6 } as object}
                content={({ active, payload, label }) => {
                  const bar = BARS.find((item) => item.stage === label);
                  const barPayload = (payload ?? []).filter(
                    (item) =>
                      bar?.statuses.includes(String(item.dataKey)) &&
                      Number(item.value) > 0,
                  );
                  return (
                    <ChartTooltipContent
                      active={active}
                      payload={barPayload}
                      label={label}
                      indicator="dot"
                    />
                  );
                }}
              />
              {SEGMENTS.map((status) => (
                <Bar
                  key={status}
                  dataKey={status}
                  stackId="funnel"
                  fill={`var(--color-${status})`}
                  stroke={SURFACE}
                  strokeWidth={2}
                  className="cursor-pointer transition-opacity hover:opacity-85"
                  onClick={() => openReferrals(status)}
                >
                  {data.map((row) => (
                    <Cell
                      key={String(row.stage)}
                      {...({ radius: segmentRadius(row, status) } as object)}
                    />
                  ))}
                  <LabelList
                    dataKey={status}
                    position="center"
                    fontSize={12}
                    fontWeight={600}
                    fill={LIGHT_SEGMENTS.has(status) ? "#382F26" : "#FFFFFF"}
                    formatter={(value: number) => (value > 0 ? value : "")}
                  />
                </Bar>
              ))}
            </BarChart>
          </ChartContainer>

          {/* Legend: same order and colours as the status donut */}
          <div
            className="mt-auto flex flex-wrap gap-x-4 gap-y-2 text-xs"
            style={{ color: MUTED }}
          >
            {LEGEND_ORDER.map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => openReferrals(status)}
                className="inline-flex items-center gap-1.5 hover:underline"
              >
                <span
                  className="h-2.5 w-2.5 rounded-[3px]"
                  style={{ background: COLORS[status] }}
                />
                {formatStatus(status)}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <NoChartData />
      )}
    </ChartCard>
  );
}