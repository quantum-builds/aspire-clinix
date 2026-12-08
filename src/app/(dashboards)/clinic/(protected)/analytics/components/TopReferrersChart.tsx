"use client";

import { useMemo } from "react";
import { Bar, BarChart, XAxis, YAxis } from "recharts";
import {
  ChartConfig,
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart";
import { TTopReferrer } from "@/types/referral-analytics";
import ChartCard, { NoChartData } from "./ChartCard";
import { LABEL_WIDTH, TOP_N } from "./ReferralSpecialtyChart";

// E · Brand – Espresso & Gold
const TOTAL = "hsl(var(--chart-5, 35 21% 83%))";
const CONVERTED = "hsl(var(--chart-2, 32 38% 50%))";
const TEXT = "var(--chart-text, #382F26)";
const MUTED = "var(--chart-muted, #6F665C)";

const chartConfig = {
  total: { label: "Total referrals", color: TOTAL },
  converted: { label: "Converted to appointment", color: CONVERTED },
} satisfies ChartConfig;

const BAR_SIZE = 22;
const ROW_HEIGHT = 52;
const SUMMARY_WIDTH = 170;

interface TopReferrersChartProps {
  referrers: TTopReferrer[];
}

export default function TopReferrersChart({ referrers }: TopReferrersChartProps) {
  const data = useMemo(
    () =>
      [...referrers]
        .sort((a, b) => b.total - a.total)
        .slice(0, TOP_N)
        .map((r) => ({
          ...r,
          rate: r.total ? Math.round((r.converted / r.total) * 100) : 0,
        })),
    [referrers],
  );

  // Left column: name, left-aligned and flush with the card title
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const NameTick = ({ y, payload }: any) => {
    const name: string = payload.value ?? "";
    const short = name.length > 20 ? `${name.slice(0, 20)}…` : name;
    return (
      <text x={0} y={y} dy={4} textAnchor="start" fontSize={13} style={{ fill: TEXT }}>
        <title>{name}</title>
        {short}
      </text>
    );
  };

  // Right column: "5 sent · 1 booked (20%)", always at the same x
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const SummaryTick = ({ x, y, payload }: any) => {
    const row = data[payload.index];
    if (!row) return null;
    return (
      <text x={x + 4} y={y} dy={4} textAnchor="start" fontSize={12}>
        <tspan style={{ fill: TEXT, fontWeight: 600 }}>{row.total}</tspan>
        <tspan style={{ fill: MUTED }}> sent · </tspan>
        <tspan style={{ fill: TEXT, fontWeight: 600 }}>{row.converted}</tspan>
        <tspan style={{ fill: MUTED }}> booked ({row.rate}%)</tspan>
      </text>
    );
  };

  return (
    <ChartCard title={`Top Referring Dentists (Top ${TOP_N})`} className="flex flex-col">
      {data.length > 0 ? (
        <div className="flex flex-1 flex-col gap-4">
          <ChartContainer
            config={chartConfig}
            className="aspect-auto md:aspect-auto w-full"
            style={{ height: data.length * ROW_HEIGHT + 8 }}
          >
            <BarChart
              data={data}
              layout="vertical"
              barGap={-BAR_SIZE}
              margin={{ top: 4, right: 0, bottom: 4, left: 0 }}
            >
              <YAxis
                yAxisId="names"
                dataKey="name"
                type="category"
                tickLine={false}
                axisLine={false}
                width={LABEL_WIDTH}
                interval={0}
                tick={<NameTick />}
              />
              <YAxis
                yAxisId="summary"
                orientation="right"
                dataKey="name"
                type="category"
                tickLine={false}
                axisLine={false}
                width={SUMMARY_WIDTH}
                interval={0}
                tick={<SummaryTick />}
              />
              <XAxis type="number" hide domain={[0, "dataMax"]} />
              <ChartTooltip
                cursor={{ fill: "var(--chart-grid, #F2EEE9)", radius: 6 } as object}
                content={<ChartTooltipContent indicator="dot" />}
              />
              <Bar
                yAxisId="names"
                dataKey="total"
                fill="var(--color-total)"
                radius={6}
                barSize={BAR_SIZE}
              />
              <Bar
                yAxisId="names"
                dataKey="converted"
                fill="var(--color-converted)"
                radius={6}
                barSize={BAR_SIZE}
              />
            </BarChart>
          </ChartContainer>

          {/* mt-auto keeps the legend at the bottom of the card, like the Funnel */}
          <div className="mt-auto flex flex-wrap gap-x-4 gap-y-2 text-xs" style={{ color: MUTED }}>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: TOTAL }} />
              Total referrals
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: CONVERTED }} />
              Converted to appointment
            </span>
          </div>
        </div>
      ) : (
        <NoChartData />
      )}
    </ChartCard>
  );
}