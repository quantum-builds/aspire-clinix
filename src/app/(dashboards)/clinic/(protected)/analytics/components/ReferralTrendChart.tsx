"use client";

import { useMemo } from "react";
import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from "recharts";
import {
  ChartConfig,
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart";
import {
  TReferralAnalyticsInterval,
  TReferralTrendPoint,
} from "@/types/referral-analytics";
import ChartCard, { NoChartData } from "./ChartCard";

// E · Brand – Espresso & Gold (fallbacks keep it working before tokens are added)
const COLORS = {
  received: "hsl(var(--chart-1, 30 10% 24%))", // #423C36 espresso
  converted: "hsl(var(--chart-2, 32 38% 50%))", // #B08350 deep gold
  grid: "var(--chart-grid, #F2EEE9)",
  text: "var(--chart-text, #382F26)",
  muted: "var(--chart-muted, #6F665C)",
  surface: "#FFFFFF",
};

const chartConfig = {
  received: { label: "Received", color: COLORS.received },
  converted: { label: "Converted to appointment", color: COLORS.converted },
} satisfies ChartConfig;

interface ReferralTrendChartProps {
  interval: TReferralAnalyticsInterval;
  points: TReferralTrendPoint[];
}

// Only draw a dot where there is a value, so flat zero days stay clean
const renderDot =
  (color: string) =>
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  (props: any) => {
    const { cx, cy, value, index } = props;
    if (!value) return <g key={`dot-${index}`} />;
    return (
      <circle
        key={`dot-${index}`}
        cx={cx}
        cy={cy}
        r={4}
        fill={color}
        stroke={COLORS.surface}
        strokeWidth={2}
      />
    );
  };

export default function ReferralTrendChart({
  interval,
  points,
}: ReferralTrendChartProps) {
  const hasData = points.some((point) => point.received > 0);

  const totals = useMemo(() => {
    const received = points.reduce((s, p) => s + (p.received ?? 0), 0);
    const converted = points.reduce((s, p) => s + (p.converted ?? 0), 0);
    const rate = received ? Math.round((converted / received) * 100) : 0;
    return { received, converted, rate };
  }, [points]);

  const formatTick = (value: string) => {
    const [year, month, day] = value.split("-").map(Number);
    const date = new Date(year, month - 1, day);

    if (interval === "month") {
      return date.toLocaleDateString("en-GB", {
        month: "short",
        year: "numeric",
      });
    }

    return date.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  };

  return (
    <ChartCard title="Referrals Over Time">
      {hasData ? (
        <div className="flex flex-col gap-4">
          {/* Summary row */}
          <div className="flex flex-wrap items-baseline gap-x-6 gap-y-1">
            <div className="flex items-baseline gap-2">
              <span
                className="text-2xl font-semibold"
                style={{ color: COLORS.text }}
              >
                {totals.received}
              </span>
              <span className="text-xs" style={{ color: COLORS.muted }}>
                received
              </span>
            </div>
            <div className="flex items-baseline gap-2">
              <span
                className="text-2xl font-semibold"
                style={{ color: COLORS.text }}
              >
                {totals.converted}
              </span>
              <span className="text-xs" style={{ color: COLORS.muted }}>
                converted · {totals.rate}% conversion
              </span>
            </div>
          </div>

          <ChartContainer
            config={chartConfig}
            className="aspect-auto md:aspect-auto h-[280px] w-full"
          >
            <AreaChart data={points} margin={{ top: 8, left: 0, right: 16 }}>
              <CartesianGrid
                vertical={false}
                stroke={COLORS.grid}
                strokeDasharray="0"
              />
              <XAxis
                dataKey="date"
                tickLine={false}
                axisLine={false}
                tickMargin={10}
                minTickGap={24}
                tickFormatter={formatTick}
                tick={{ fill: COLORS.muted, fontSize: 12 }}
              />
              <YAxis
                tickLine={false}
                axisLine={false}
                allowDecimals={false}
                width={32}
                tick={{ fill: COLORS.muted, fontSize: 12 }}
              />
              <ChartTooltip
                cursor={{ stroke: COLORS.muted, strokeOpacity: 0.3, strokeWidth: 1 }}
                content={
                  <ChartTooltipContent
                    indicator="dot"
                    labelFormatter={(value) => formatTick(String(value))}
                  />
                }
              />
              <ChartLegend
                verticalAlign="top"
                align="right"
                content={<ChartLegendContent className="pb-4 pt-0" />}
              />

              {/* Received first so Converted draws on top */}
              <Area
                dataKey="received"
                type="monotone"
                fill="var(--color-received)"
                fillOpacity={0.1}
                stroke="var(--color-received)"
                strokeWidth={2.5}
                strokeLinecap="round"
                dot={renderDot(COLORS.received)}
                activeDot={{
                  r: 5,
                  fill: COLORS.received,
                  stroke: COLORS.surface,
                  strokeWidth: 2,
                }}
              />
              <Area
                dataKey="converted"
                type="monotone"
                fill="var(--color-converted)"
                fillOpacity={0.18}
                stroke="var(--color-converted)"
                strokeWidth={2.5}
                strokeLinecap="round"
                dot={renderDot(COLORS.converted)}
                activeDot={{
                  r: 5,
                  fill: COLORS.converted,
                  stroke: COLORS.surface,
                  strokeWidth: 2,
                }}
              />
            </AreaChart>
          </ChartContainer>
        </div>
      ) : (
        <NoChartData />
      )}
    </ChartCard>
  );
}