"use client";

import { useMemo } from "react";
import { Bar, BarChart, LabelList, XAxis, YAxis } from "recharts";
import {
  ChartConfig,
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart";
import { TReferralBreakdown } from "@/types/referral-analytics";
import ChartCard, { NoChartData } from "./ChartCard";

// E · Brand – Espresso & Gold
const BAR = "hsl(var(--chart-1, 30 10% 24%))";
const TRACK = "var(--chart-grid, #F2EEE9)";
const TEXT = "var(--chart-text, #382F26)";
const MUTED = "var(--chart-muted, #6F665C)";

// Shared with TopReferrersChart so both charts' bars start at the same x
export const LABEL_WIDTH = 150;

// Number of rows shown in the Specialty and Top Referring Dentists cards
export const TOP_N = 4;

const chartConfig = {
  count: { label: "Referrals", color: BAR },
} satisfies ChartConfig;

// Left-aligned label, flush with the card title
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const LeftLabel = ({ y, payload }: any) => {
  const name: string = payload.value ?? "";
  const short = name.length > 20 ? `${name.slice(0, 20)}…` : name;
  return (
    <text x={0} y={y} dy={4} textAnchor="start" fontSize={13} style={{ fill: TEXT }}>
      <title>{name}</title>
      {short}
    </text>
  );
};

interface ReferralSpecialtyChartProps {
  specialty: TReferralBreakdown["specialty"];
}

export default function ReferralSpecialtyChart({
  specialty,
}: ReferralSpecialtyChartProps) {
  const data = useMemo(
    () => [...specialty].sort((a, b) => b.count - a.count).slice(0, TOP_N),
    [specialty],
  );

  const total = data.reduce((sum, item) => sum + item.count, 0);
  const top = data[0];
  const topShare = total && top ? Math.round((top.count / total) * 100) : 0;

  return (
    <ChartCard title={`Referrals by Specialty (Top ${TOP_N})`} className="flex flex-col">
      {data.length > 0 ? (
        <div className="flex flex-1 flex-col gap-3">
          <ChartContainer
            config={chartConfig}
            className="aspect-auto md:aspect-auto w-full"
            style={{ height: data.length * 48 + 8 }}
          >
            <BarChart
              data={data}
              layout="vertical"
              margin={{ top: 4, right: 36, bottom: 4, left: 0 }}
              barSize={18}
            >
              <YAxis
                dataKey="specialty"
                type="category"
                tickLine={false}
                axisLine={false}
                width={LABEL_WIDTH}
                interval={0}
                tick={<LeftLabel />}
              />
              <XAxis type="number" dataKey="count" hide domain={[0, "dataMax"]} />
              <ChartTooltip
                cursor={false}
                content={<ChartTooltipContent hideLabel indicator="dot" />}
              />
              <Bar
                dataKey="count"
                fill="var(--color-count)"
                radius={5}
                background={{ fill: TRACK, radius: 5 } as object}
              >
                <LabelList
                  dataKey="count"
                  position="right"
                  offset={10}
                  fontSize={13}
                  fontWeight={600}
                  fill="#382F26"
                />
              </Bar>
            </BarChart>
          </ChartContainer>

          {top && (
            // mt-auto keeps the description at the bottom of the card
            <p className="mt-auto text-xs" style={{ color: MUTED }}>
              <span style={{ color: TEXT, fontWeight: 600 }}>{top.specialty}</span>{" "}
              leads with {top.count} of {total} referrals ({topShare}%).
            </p>
          )}
        </div>
      ) : (
        <NoChartData />
      )}
    </ChartCard>
  );
}