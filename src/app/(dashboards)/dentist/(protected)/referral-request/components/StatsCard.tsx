"use client";

import Image from "next/image";
import { useId } from "react";
import { useSearchParams, usePathname, useRouter } from "next/navigation";

interface StatsCardProps {
  percentageChange: number;
  icon: string;
  title: string;
  count: number;
  link?: string;
  statusParam?: string;
  // Any CSS colour; the referral pages pass the analytics chart palette,
  // e.g. "hsl(var(--chart-4))".
  color?: string;
}

export default function StatsCard({
  percentageChange,
  title,
  icon,
  link,
  count,
  statusParam,
  color = "hsl(var(--chart-4))",
}: StatsCardProps) {
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const { replace } = useRouter();
  // Each card needs its own gradient id, or every card would use the first one.
  const gradientId = `stats-gradient-${useId().replace(/:/g, "")}`;

  function handleClick() {
    const params = new URLSearchParams(searchParams);
    if (statusParam) {
      params.set("status", statusParam);
    } else {
      params.delete("status");
    }
    replace(`${pathname}?${params.toString()}`);
  }

  return (
    <div className="min-w-[300px] w-full py-5 px-6 space-y-4 rounded-2xl bg-white">
      <div className="flex justify-between items-start">
        <div className="bg-gray size-11 rounded-xl flex items-center justify-center">
          <Image src={icon} alt={title} className="size-6" />
        </div>
        <div className="font-semibold" style={{ color }}>
          {percentageChange}%
        </div>
      </div>
      <div className="flex justify-between items-center">
        <p className="text-dashboardTextBlack text-lg font-medium">{title}</p>
        <p className="text-dashboardTextBlack text-lg font-medium">{count}</p>
      </div>
      <div className="flex justify-between items-center">
        <button className="underline text-[#a3a3a3]" onClick={handleClick}>
          {link}
        </button>
        <div className="relative">
          {/* Curve line (same path as the old stats-*-line.svg) */}
          <svg
            width="102"
            height="22"
            viewBox="0 0 102 22"
            fill="none"
            className="absolute -top-[2px]"
            aria-hidden="true"
          >
            <path
              d="M1 21C6.33333 16.7105 20 9.41848 32 14.5658C47 21 56.3333 21 62 14.5658C67.6667 8.13165 69.3333 -0.0573006 78.3333 1.11255C85.5333 2.04843 96.4444 10.4713 101 14.5658"
              stroke={color}
              strokeWidth="2"
            />
          </svg>
          {/* Fill under the curve (same path as the old stats-*-gradient.svg) */}
          <svg
            width="100"
            height="40"
            viewBox="0 0 100 40"
            fill="none"
            aria-hidden="true"
            className="block"
          >
            <path
              d="M31 13.5658C19 8.41848 5.33333 15.7105 0 20V40H100V13.5658C95.4444 9.47135 84.5333 1.04843 77.3333 0.11255C68.3333 -1.0573 66.6667 7.13165 61 13.5658C55.3333 20 46 20 31 13.5658Z"
              fill={`url(#${gradientId})`}
            />
            <defs>
              <linearGradient
                id={gradientId}
                x1="76.0417"
                y1="40"
                x2="75.6943"
                y2="0.00156191"
                gradientUnits="userSpaceOnUse"
              >
                <stop stopColor="white" stopOpacity="0" />
                <stop offset="1" stopColor={color} stopOpacity="0.2" />
              </linearGradient>
            </defs>
          </svg>
        </div>
      </div>
    </div>
  );
}
