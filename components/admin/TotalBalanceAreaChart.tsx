"use client";

import { useCallback, useEffect, useId, useMemo, useRef } from "react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  ReferenceLine,
  ReferenceDot,
} from "recharts";
import type { BalanceHistoryPoint } from "@/lib/balanceHistory";

const CHART_MARGIN = { top: 6, right: 2, left: 2, bottom: 2 };
const RELEASE_JITTER_PX = 8;

interface TotalBalanceAreaChartProps {
  data: BalanceHistoryPoint[];
  minT: number;
  maxT: number;
  hideBalance: boolean;
  onScrub: (index: number | null) => void;
  scrubIndex: number | null;
}

function findNearestIndex(data: BalanceHistoryPoint[], targetT: number): number {
  const len = data.length;
  if (len <= 1) return 0;
  if (targetT <= data[0].t) return 0;
  if (targetT >= data[len - 1].t) return len - 1;

  let lo = 0;
  let hi = len - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (data[mid].t < targetT) {
      lo = mid + 1;
    } else {
      hi = mid;
    }
  }

  const prev = lo - 1;
  return Math.abs(data[prev].t - targetT) <= Math.abs(data[lo].t - targetT)
    ? prev
    : lo;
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
  const containerRef = useRef<HTMLDivElement | null>(null);
  const isPointerDownRef = useRef(false);
  const activePointerIdRef = useRef<number | null>(null);
  const suppressHoverAtRef = useRef<{ x: number; y: number } | null>(null);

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

  const scrubAtClientX = useCallback(
    (clientX: number) => {
      const el = containerRef.current;
      if (!el || data.length < 2) return;
      const rect = el.getBoundingClientRect();
      const plotWidth = rect.width - CHART_MARGIN.left - CHART_MARGIN.right;
      if (plotWidth <= 0) return;
      const ratio = Math.min(
        1,
        Math.max(0, (clientX - rect.left - CHART_MARGIN.left) / plotWidth)
      );
      const spanT = maxT > minT ? maxT - minT : 1;
      const targetT = minT + ratio * spanT;
      const idx = findNearestIndex(data, targetT);
      onScrub(idx);
    },
    [data, minT, maxT, onScrub]
  );

  const clearScrub = useCallback(() => {
    isPointerDownRef.current = false;
    activePointerIdRef.current = null;
    onScrub(null);
  }, [onScrub]);

  useEffect(() => {
    const handleWindowRelease = (ev: PointerEvent) => {
      if (
        isPointerDownRef.current &&
        (activePointerIdRef.current === null ||
          ev.pointerId === activePointerIdRef.current)
      ) {
        if (ev.pointerType === "mouse") {
          suppressHoverAtRef.current = { x: ev.clientX, y: ev.clientY };
        }
        clearScrub();
      }
    };

    const handleWindowBlur = () => {
      suppressHoverAtRef.current = null;
      if (isPointerDownRef.current) {
        clearScrub();
      }
    };

    window.addEventListener("pointerup", handleWindowRelease);
    window.addEventListener("pointercancel", handleWindowRelease);
    window.addEventListener("blur", handleWindowBlur);
    return () => {
      window.removeEventListener("pointerup", handleWindowRelease);
      window.removeEventListener("pointercancel", handleWindowRelease);
      window.removeEventListener("blur", handleWindowBlur);
    };
  }, [clearScrub]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (hideBalance || data.length < 2) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    isPointerDownRef.current = true;
    activePointerIdRef.current = e.pointerId;
    suppressHoverAtRef.current = null;
    scrubAtClientX(e.clientX);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (hideBalance || data.length < 2) return;

    if (e.pointerType === "mouse") {
      if (isPointerDownRef.current) {
        scrubAtClientX(e.clientX);
        return;
      }
      if (e.buttons !== 0) return;
      const sup = suppressHoverAtRef.current;
      if (sup) {
        const dx = e.clientX - sup.x;
        const dy = e.clientY - sup.y;
        if (dx * dx + dy * dy < RELEASE_JITTER_PX * RELEASE_JITTER_PX) {
          return;
        }
        suppressHoverAtRef.current = null;
      }
      scrubAtClientX(e.clientX);
      return;
    }

    if (
      isPointerDownRef.current &&
      (activePointerIdRef.current === null ||
        e.pointerId === activePointerIdRef.current)
    ) {
      scrubAtClientX(e.clientX);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "mouse") {
      suppressHoverAtRef.current = { x: e.clientX, y: e.clientY };
    }
    clearScrub();
  };

  const handlePointerCancel = () => {
    suppressHoverAtRef.current = null;
    clearScrub();
  };

  const handlePointerLeave = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "mouse" && !isPointerDownRef.current) {
      suppressHoverAtRef.current = null;
      onScrub(null);
    }
  };

  const activePoint =
    !hideBalance && scrubIndex !== null && data[scrubIndex]
      ? data[scrubIndex]
      : null;

  if (data.length < 2) {
    return (
      <div className="h-[116px] w-full flex items-center justify-center rounded-xl border border-dashed border-white/8 text-[11px] text-slate-500">
        —
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className={`h-[116px] w-full select-none touch-pan-y transition-all duration-300 ${
        hideBalance ? "blur-[5px] opacity-35 pointer-events-none" : ""
      }`}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerCancel}
      onPointerLeave={handlePointerLeave}
      onDragStart={(e) => e.preventDefault()}
    >
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart
          data={data}
          margin={CHART_MARGIN}
          accessibilityLayer={false}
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

          {activePoint && (
            <ReferenceLine
              x={activePoint.t}
              stroke="rgba(255,255,255,0.28)"
              strokeWidth={1}
              strokeDasharray="3 3"
            />
          )}

          <Area
            type="stepAfter"
            dataKey="balance"
            baseValue={yMin}
            stroke="var(--color-primary-light)"
            strokeWidth={2}
            fill={`url(#${gradientId})`}
            dot={false}
            activeDot={false}
            isAnimationActive={false}
          />

          {activePoint && (
            <ReferenceDot
              x={activePoint.t}
              y={activePoint.balance}
              r={4.5}
              fill="var(--color-primary-light)"
              stroke="#ffffff"
              strokeWidth={2}
            />
          )}
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
