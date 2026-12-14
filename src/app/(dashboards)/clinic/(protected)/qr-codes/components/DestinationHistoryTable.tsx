"use client";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { TQrStatsVersion } from "@/types/qrCode";
import { formatDate } from "./qrUtils";

type Props = {
  versions: TQrStatsVersion[];
  selectedId?: string;
  onSelect: (id: string | undefined) => void;
};

const HEADERS = ["Version", "URL / label", "Active period", "Days", "Scans", "Unique", "Scans/day"];

export default function DestinationHistoryTable({ versions, selectedId, onSelect }: Props) {
  const best = versions.reduce<TQrStatsVersion | null>(
    (top, v) => (v.scanCount > 0 && (!top || v.scansPerDay > top.scansPerDay) ? v : top),
    null,
  );

  return (
    <div className="bg-dashboardBarBackground rounded-2xl p-6 space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-2xl font-medium">Destination history</p>
        {selectedId && (
          <button type="button" onClick={() => onSelect(undefined)} className="text-green hover:underline">
            Show all periods
          </button>
        )}
      </div>
      <p className="text-lightBlack">
        Each URL change is a separate period. Click a row to filter the chart and stats to that period.
      </p>
      <div className="w-full overflow-x-auto">
        <Table className="border-separate border-spacing-y-2 min-w-max">
          <TableHeader>
            <TableRow className="bg-gray">
              {HEADERS.map((h, i) => (
                <TableHead
                  key={h}
                  className={`px-4 py-3 text-base text-dashboardTextBlack font-medium ${
                    i === 0 ? "rounded-l-full" : i === HEADERS.length - 1 ? "rounded-r-full" : ""
                  }`}
                >
                  {h}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {versions.map((v) => {
              const selected = v.id === selectedId;
              return (
                <TableRow
                  key={v.id}
                  onClick={() => onSelect(selected ? undefined : v.id)}
                  className={`cursor-pointer text-base ${selected ? "bg-green/10" : "hover:bg-gray"}`}
                >
                  <TableCell className="px-4 py-3 rounded-l-full font-medium">
                    v{v.version}
                    {!v.activeTo && (
                      <span className="ml-2 text-xs bg-green text-white rounded-full px-2 py-0.5">
                        LIVE
                      </span>
                    )}
                  </TableCell>
                  <TableCell className="px-4 py-3 max-w-[340px]">
                    {v.label && <p className="font-medium truncate">{v.label}</p>}
                    <p className="text-sm text-lightBlack truncate" title={v.url}>
                      {v.url}
                    </p>
                  </TableCell>
                  <TableCell className="px-4 py-3">
                    {formatDate(v.activeFrom)} – {v.activeTo ? formatDate(v.activeTo) : <b>now</b>}
                  </TableCell>
                  <TableCell className="px-4 py-3">{v.days}</TableCell>
                  <TableCell className="px-4 py-3">{v.scanCount}</TableCell>
                  <TableCell className="px-4 py-3">{v.uniqueCount}</TableCell>
                  <TableCell className="px-4 py-3 rounded-r-full">
                    {v.scansPerDay}
                    {best?.id === v.id && versions.length > 1 && (
                      <span className="ml-2 text-xs text-green font-medium">best</span>
                    )}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
