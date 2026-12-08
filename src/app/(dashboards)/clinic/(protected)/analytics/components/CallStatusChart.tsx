"use client";

import { useMemo } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  XAxis,
  YAxis,
} from "recharts";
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
const GRID = "var(--chart-grid, #F2EEE9)";

// Colour follows the call status (not its position), and matches the other charts:
// dark = needs action, brown = done, gold = rejected, light = no info.
const STATUS_STYLE: Record<string, { color: string; needsCall: boolean }> = {
  PENDING: { color: "hsl(var(--chart-1, 30 10% 24%))", needsCall: true }, // espresso
  AWAITING: { color: "hsl(var(--chart-3, 34 23% 64%))", needsCall: true }, // tan
  UNATTENDED: { color: "hsl(var(--chart-6, 33 52% 80%))", needsCall: true }, // light gold
  CONFIRM: { color: "hsl(var(--chart-4, 30 13% 41%))", needsCall: false }, // brown
  REJECTED: { color: "hsl(var(--chart-2, 32 38% 50%))", needsCall: false }, // deep gold
  NOT_SET: { color: "hsl(var(--chart-5, 35 21% 83%))", needsCall: true }, // taupe
};
const ORDER = Object.keys(STATUS_STYLE);
const FALLBACK = { color: "hsl(var(--chart-5, 35 21% 83%))", needsCall: false };

const normalize = (s: string) => s.trim().toUpperCase().replace(/[\s-]+/g, "_");

const chartConfig = {
  count: { label: "Patients" },
} satisfies ChartConfig;

// Draw a faint baseline mark for 0 so empty statuses aren't just blank gaps
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const BarShape = (props: any) => {
  const { x, y, width, height, fill, value, background } = props;
  if (!value) {
    const baseY = background ? background.y + background.height : y;
    return (
      <rect x={x} y={baseY - 2} width={width} height={2} rx={1} fill={MUTED} opacity={0.35} />
    );
  }
  const r = Math.min(6, width / 2, height);
  return (
    <path
      d={`M${x},${y + height} V${y + r} Q${x},${y} ${x + r},${y} H${x + width - r} Q${x + width},${y} ${x + width},${y + r} V${y + height} Z`}
      fill={fill}
    />
  );
};

interface CallStatusChartProps {
  callStatus: TReferralBreakdown["callStatus"];
}

export default function CallStatusChart({ callStatus }: CallStatusChartProps) {
  const hasData = callStatus.some((item) => item.count > 0);

  const data = useMemo(
    () =>
      callStatus
        .map((item) => {
          const key = normalize(item.status);
          const style = STATUS_STYLE[key] ?? FALLBACK;
          return { ...item, key, label: formatStatus(item.status), ...style };
        })
        .sort((a, b) => {
          const ia = ORDER.indexOf(a.key);
          const ib = ORDER.indexOf(b.key);
          return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
        }),
    [callStatus],
  );

  const total = data.reduce((sum, item) => sum + item.count, 0);
  const toCall = data
    .filter((item) => item.needsCall)
    .reduce((sum, item) => sum + item.count, 0);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const Tick = ({ x, y, payload }: any) => {
    const row = data.find((d) => d.label === payload.value);
    return (
      <text
        x={x}
        y={y}
        dy={12}
        textAnchor="middle"
        fontSize={12}
        style={{ fill: row?.count ? TEXT : MUTED }}
      >
        {payload.value}
      </text>
    );
  };

  return (
    <ChartCard title="Patient Follow-up (Call Status)">
      {hasData ? (
        <div className="flex flex-col gap-3">
          <ChartContainer
            config={chartConfig}
            className="aspect-auto md:aspect-auto h-[260px] w-full"
          >
            <BarChart data={data} margin={{ top: 20, right: 8, left: 0, bottom: 0 }} barSize={40}>
              <CartesianGrid vertical={false} stroke={GRID} />
              <XAxis
                dataKey="label"
                tickLine={false}
                axisLine={false}
                interval={0}
                tick={<Tick />}
              />
              <YAxis
                tickLine={false}
                axisLine={false}
                allowDecimals={false}
                width={32}
                tick={{ fill: MUTED, fontSize: 12 }}
              />
              <ChartTooltip
                cursor={{ fill: GRID, radius: 6 } as object}
                content={<ChartTooltipContent indicator="dot" />}
              />
              <Bar dataKey="count" shape={<BarShape />} isAnimationActive>
                {data.map((item) => (
                  <Cell key={item.key} fill={item.color} />
                ))}
                <LabelList
                  dataKey="count"
                  position="top"
                  offset={8}
                  fontSize={12}
                  fontWeight={600}
                  fill="#382F26"
                />
              </Bar>
            </BarChart>
          </ChartContainer>

          <p className="text-xs" style={{ color: MUTED }}>
            <span style={{ color: TEXT, fontWeight: 600 }}>
              {toCall} of {total}
            </span>{" "}
            patients still need a follow-up call.
          </p>
        </div>
      ) : (
        <NoChartData />
      )}
    </ChartCard>
  );
}