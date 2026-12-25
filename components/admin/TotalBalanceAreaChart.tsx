"use client";

import { useId, useMemo } from "react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ReferenceLine,
} from "recharts";
import type { BalanceHistoryPoint } from "@/lib/balanceHistory";

interface TotalBalanceAreaChartProps {
  data: BalanceHistoryPoint[];
  minT: number;
  maxT: number;
  hideBalance: boolean;
  onScrub: (index: number | null) => void;
  scrubIndex: number | null;
}

export default function TotalBalanceAreaChart({
  data,
  minT,
  maxT,
  hideBalance,
  onScrub,
  scrubIndex,
}: TotalBalanceAreaChartProps) {
  const rawId = useId();
  const gradientId = `tb-area-grad-${rawId.replace(/[^a-zA-Z0-9_-]/g, "")}`;

  const { yMin, yMax, showZeroLine } = useMemo(() => {
    if (data.length === 0) {
      return { yMin: 0, yMax: 100, showZeroLine: false };
    }
    let min = Infinity;
    let max = -Infinity;
    for (const pt of data) {
      if (pt.balance < min) min = pt.balance;
      if (pt.balance > max) max = pt.balance;
    }
    const span = max - min;
    if (span <= 0) {
      const pad = Math.max(Math.abs(max) * 0.18, 100);
      return {
        yMin: min - pad,
        yMax: max + pad,
        showZeroLine: min < 0 && max > 0,
      };
    }
    const topPad = span * 0.16;
    const bottomPad = span * 0.22;
    return {
      yMin: min - bottomPad,
      yMax: max + topPad,
      showZeroLine: min < 0 && max > 0,
    };
  }, [data]);

  const handleMove = (state: { activeTooltipIndex?: number | string | null }) => {
    if (
      state &&
      state.activeTooltipIndex !== undefined &&
      state.activeTooltipIndex !== null
    ) {
      const idx = Number(state.activeTooltipIndex);
      if (Number.isInteger(idx) && idx >= 0 && idx < data.length) {
        onScrub(idx);
      }
    }
  };

  const handleLeave = () => {
    if (scrubIndex !== null) {
      onScrub(null);
    }
  };

  if (data.length < 2) {
    return (
      <div className="h-[116px] w-full flex items-center justify-center rounded-xl border border-dashed border-white/8 text-[11px] text-slate-500">
        —
      </div>
    );
  }

  return (
    <div
      className={`h-[116px] w-full select-none touch-pan-y transition-all duration-300 ${
        hideBalance ? "blur-[5px] opacity-35 pointer-events-none" : ""
      }`}
      onMouseLeave={handleLeave}
      onTouchEnd={handleLeave}
      onTouchCancel={handleLeave}
    >
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart
          data={data}
          margin={{ top: 6, right: 2, left: 2, bottom: 2 }}
          accessibilityLayer={false}
          onMouseMove={handleMove}
          onTouchMove={handleMove}
          onClick={handleMove}
          onMouseLeave={handleLeave}
        >
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop
                offset="0%"
                style={{ stopColor: "var(--color-primary)", stopOpacity: 0.34 }}
              />
              <stop
                offset="65%"
                style={{ stopColor: "var(--color-primary)", stopOpacity: 0.1 }}
              />
              <stop
                offset="100%"
                style={{ stopColor: "var(--color-primary)", stopOpacity: 0.01 }}
              />
            </linearGradient>
          </defs>

          <XAxis
            type="number"
            dataKey="t"
            domain={[minT, maxT > minT ? maxT : minT + 1]}
            hide
          />
          <YAxis domain={[yMin, yMax]} hide />

          {showZeroLine && (
            <ReferenceLine
              y={0}
              stroke="rgba(255,255,255,0.16)"
              strokeDasharray="3 3"
            />
          )}

          <Tooltip
            cursor={{
              stroke: "rgba(255,255,255,0.28)",
              strokeWidth: 1,
              strokeDasharray: "3 3",
            }}
            content={<></>}
          />

          <Area
            type="stepAfter"
            dataKey="balance"
            baseValue={yMin}
            stroke="var(--color-primary-light)"
            strokeWidth={2}
            fill={`url(#${gradientId})`}
            dot={false}
            activeDot={{
              r: 4.5,
              fill: "var(--color-primary-light)",
              stroke: "#ffffff",
              strokeWidth: 2,
            }}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
