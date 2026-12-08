"use client";

import { Cell, Label, Pie, PieChart } from "recharts";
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

// Colour follows the STATUS, not its position in the array,
// so a status always keeps the same colour even when others are 0 or missing.
const STATUS_COLORS: Record<string, string> = {
  UNASSIGNED: "hsl(var(--chart-5, 35 21% 83%))", // #DCD4C9 taupe
  PENDING_REVIEW: "hsl(var(--chart-3, 34 23% 64%))", // #B7A58D tan
  ACCEPTED: "hsl(var(--chart-1, 30 10% 24%))", // #423C36 espresso
  ASSIGNED: "hsl(var(--chart-4, 30 13% 41%))", // #7A6A58 brown
  REJECTED_BY_DENTIST: "hsl(var(--chart-2, 32 38% 50%))", // #B08350 deep gold
  REJECTED_BY_PATIENT: "hsl(var(--chart-6, 33 52% 80%))", // #E3CFB6 light gold
};

// Display order: open → in progress → rejected
const STATUS_ORDER = Object.keys(STATUS_COLORS);
const FALLBACK = "hsl(var(--chart-5, 35 21% 83%))";

// "Pending Review" / "pending-review" / "PENDING_REVIEW" → "PENDING_REVIEW"
const normalize = (s: string) => s.trim().toUpperCase().replace(/[\s-]+/g, "_");
// Safe for CSS variable names
const cssKey = (s: string) => normalize(s).toLowerCase();

interface ReferralStatusChartProps {
  status: TReferralBreakdown["status"];
}

export default function ReferralStatusChart({ status }: ReferralStatusChartProps) {
  const total = status.reduce((sum, item) => sum + item.count, 0);

  const rows = [...status]
    .map((item) => ({
      ...item,
      key: cssKey(item.status),
      color: STATUS_COLORS[normalize(item.status)] ?? FALLBACK,
      pct: total ? Math.round((item.count / total) * 100) : 0,
    }))
    .sort((a, b) => {
      const ia = STATUS_ORDER.indexOf(normalize(a.status));
      const ib = STATUS_ORDER.indexOf(normalize(b.status));
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    });

  const data = rows.filter((item) => item.count > 0);

  const chartConfig: ChartConfig = {};
  rows.forEach((item) => {
    chartConfig[item.key] = {
      label: formatStatus(item.status),
      color: item.color,
    };
  });

  return (
    <ChartCard title="Referral Status">
      {total > 0 ? (
        <div className="flex flex-col items-center gap-6 sm:flex-row sm:items-center">
          {/* Donut */}
          <ChartContainer
            config={chartConfig}
            className="aspect-square h-[220px] w-[220px] shrink-0"
          >
            <PieChart>
              <ChartTooltip
                content={<ChartTooltipContent nameKey="key" hideLabel />}
              />
              <Pie
                data={data}
                dataKey="count"
                nameKey="key"
                innerRadius={72}
                outerRadius={100}
                paddingAngle={2}
                cornerRadius={4}
                stroke="#FFFFFF"
                strokeWidth={2}
                startAngle={90}
                endAngle={-270}
              >
                {data.map((item) => (
                  <Cell key={item.key} fill={item.color} />
                ))}
                <Label
                  content={({ viewBox }) => {
                    if (viewBox && "cx" in viewBox && "cy" in viewBox) {
                      return (
                        <text
                          x={viewBox.cx}
                          y={viewBox.cy}
                          textAnchor="middle"
                          dominantBaseline="middle"
                        >
                          <tspan
                            x={viewBox.cx}
                            y={(viewBox.cy || 0) - 6}
                            style={{ fill: TEXT, fontSize: 32, fontWeight: 700 }}
                          >
                            {total}
                          </tspan>
                          <tspan
                            x={viewBox.cx}
                            y={(viewBox.cy || 0) + 20}
                            style={{ fill: MUTED, fontSize: 12 }}
                          >
                            Referrals
                          </tspan>
                        </text>
                      );
                    }
                  }}
                />
              </Pie>
            </PieChart>
          </ChartContainer>

          {/* Status list (replaces the cramped legend) */}
          <ul className="w-full min-w-0 flex-1 text-sm">
            {rows.map((item) => (
              <li
                key={item.key}
                className="flex items-center gap-3 py-2"
                style={{
                  borderBottom: `1px solid ${GRID}`,
                  opacity: item.count === 0 ? 0.5 : 1,
                }}
              >
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-[3px]"
                  style={{ background: item.color }}
                />
                <span className="flex-1 truncate" style={{ color: TEXT }}>
                  {formatStatus(item.status)}
                </span>
                <span className="font-semibold tabular-nums" style={{ color: TEXT }}>
                  {item.count}
                </span>
                <span
                  className="w-10 text-right tabular-nums"
                  style={{ color: MUTED }}
                >
                  {item.pct}%
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <NoChartData />
      )}
    </ChartCard>
  );
}