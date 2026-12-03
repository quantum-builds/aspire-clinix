"use client";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { format } from "date-fns";
import { Skeleton } from "@/components/ui/skeleton";
import { TQrStats } from "@/types/qrCode";

const RANGES = [
  { value: "7d", label: "7 days" },
  { value: "30d", label: "30 days" },
  { value: "90d", label: "90 days" },
  { value: "12m", label: "12 months" },
];

type Props = {
  stats?: TQrStats;
  isLoading: boolean;
  range: string;
  onRangeChange: (range: string) => void;
  filterLabel?: string;
};

function StatCard({ label, value }: { label: string; value: number }) {
  return (
    <div className="bg-dashboardBarBackground rounded-2xl p-6 flex flex-col gap-2">
      <p className="text-lightBlack">{label}</p>
      <p className="text-3xl font-medium">{value.toLocaleString()}</p>
    </div>
  );
}

function Split({ title, rows }: { title: string; rows: { name: string; count: number }[] }) {
  const total = rows.reduce((s, r) => s + r.count, 0);
  return (
    <div className="space-y-3">
      <p className="font-medium">{title}</p>
      {total === 0 ? (
        <p className="text-lightBlack text-sm">No scans in this range.</p>
      ) : (
        rows
          .sort((a, b) => b.count - a.count)
          .map((r) => {
            const pct = Math.round((r.count / total) * 100);
            return (
              <div key={r.name} className="space-y-1">
                <div className="flex justify-between text-sm">
                  <span className="capitalize">{r.name}</span>
                  <span>
                    {r.count} ({pct}%)
                  </span>
                </div>
                <div className="h-2 bg-gray rounded-full overflow-hidden">
                  <div className="h-full bg-green rounded-full" style={{ width: `${pct}%` }} />
                </div>
              </div>
            );
          })
      )}
    </div>
  );
}

export default function QrStats({ stats, isLoading, range, onRangeChange, filterLabel }: Props) {
  if (isLoading || !stats) {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-28 rounded-2xl" />
          ))}
        </div>
        <Skeleton className="h-[360px] rounded-2xl" />
      </div>
    );
  }

  const { summary } = stats;

  return (
    <div className="space-y-4">
      {filterLabel && (
        <p className="text-green font-medium">Showing stats for: {filterLabel}</p>
      )}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Total scans (all time)" value={summary.lifetimeScans} />
        <StatCard label="Unique visitors (all time)" value={summary.lifetimeUnique} />
        <StatCard label="Scans: last 7 days" value={summary.last7Days} />
        <StatCard label="Scans: last 30 days" value={summary.last30Days} />
      </div>

      <div className="bg-dashboardBarBackground rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-2xl font-medium">Scans per day</p>
          <div className="flex gap-2">
            {RANGES.map((r) => (
              <button
                key={r.value}
                type="button"
                onClick={() => onRangeChange(r.value)}
                className={`px-4 py-2 rounded-full text-sm ${
                  range === r.value ? "bg-green text-white" : "bg-gray hover:bg-lightGray"
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>
        </div>
        <p className="text-lightBlack text-sm">
          {summary.rangeScans} scans, {summary.rangeUnique} unique in this range. Dotted lines mark
          URL changes.
        </p>
        <div className="h-[320px]">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={stats.perDay} margin={{ top: 10, right: 20, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
              <XAxis
                dataKey="date"
                tickFormatter={(d) => format(new Date(d), "dd MMM")}
                minTickGap={24}
                fontSize={12}
              />
              <YAxis allowDecimals={false} fontSize={12} />
              <Tooltip labelFormatter={(d) => format(new Date(d as string), "dd MMM yyyy")} />
              <Legend />
              {stats.changeMarkers.map((m) => (
                <ReferenceLine
                  key={m.version}
                  x={m.date}
                  stroke="#9ca3af"
                  strokeDasharray="4 4"
                  label={{ value: `v${m.version}`, position: "top", fontSize: 12 }}
                />
              ))}
              <Line type="monotone" dataKey="scans" name="Scans" stroke="#16a34a" strokeWidth={2} dot={false} />
              <Line type="monotone" dataKey="unique" name="Unique" stroke="#2563eb" strokeWidth={2} dot={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="bg-dashboardBarBackground rounded-2xl p-6 grid grid-cols-1 md:grid-cols-2 gap-8">
        <Split title="Devices" rows={stats.devices.map((d) => ({ name: d.device, count: d.count }))} />
        <Split title="Operating systems" rows={stats.os.map((o) => ({ name: o.os, count: o.count }))} />
      </div>
    </div>
  );
}
