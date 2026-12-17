"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Home, Wallet, Plus, Layers, User, Lock } from "lucide-react";
import { motion, useMotionValue, useTransform, animate, MotionValue } from "framer-motion";
import { useAdminModal } from "@/hooks/useAdminModal";
import { useWalletContext } from "@/hooks/useWalletContext";
import { useToast } from "@/components/ui/Toast";
import { useLanguage } from "@/context/LanguageContext";

const NAV_TABS = [
  { key: "home",         href: "/",            label: "Home"         },
  { key: "transactions", href: "/transactions", label: "Transactions" },
  { key: "budgets",      href: "/budgets",      label: "Budgets"      },
  { key: "account",      href: "/account",      label: "Account"      },
] as const;

// ── Spring configs ────────────────────────────────────────────────────────────
// Leading edge springs faster than trailing edge → organic liquid stretch
const LEAD_SPRING  = { type: "spring", stiffness: 390, damping: 28, mass: 0.65 } as const;
const TRAIL_SPRING = { type: "spring", stiffness: 185, damping: 24, mass: 1.15 } as const;

// FAB clearance & squeeze constants
const FAB_CLEAR_PX   = 4;   // px clearance around the + button circle
const MIN_STREAM_H   = 11;  // minimum vertical thickness (px) when squeezed under +
const REST_INSET_Y   = 4;   // top/bottom inset (px) when resting on a tab
const REST_RADIUS    = 20;  // corner radius (px) when resting on a tab

interface FabGeometry {
  centerX: number;
  centerY: number;
  radius: number;
  containerH: number;
}

/**
 * Compute how deeply the pill [x0, x1] overlaps the + button's clearance zone (0 → 1).
 * Uses the closest point on [x0, x1] to fab.centerX so even a stretched pill
 * spanning across the center is squeezed while passing beneath +.
 */
function pillFabOverlap(x0: number, x1: number, fab: FabGeometry): number {
  const clearR = fab.radius + FAB_CLEAR_PX;
  // Distance from fab.centerX to the nearest point of [x0, x1]
  const nearestX = Math.max(x0, Math.min(x1, fab.centerX));
  const dist     = Math.abs(nearestX - fab.centerX);
  if (dist >= clearR) return 0;

  const t = 1 - dist / clearR;
  // Smoothstep: 3t² - 2t³
  return t * t * (3 - 2 * t);
}

/**
 * Compute pill vertical placement (y, height, borderRadius) from overlap (0 → 1).
 * Always keeps a true rounded pill shape (never a trapezoid).
 */
function squeezedPillBox(overlap: number, fab: FabGeometry) {
  const restTop = REST_INSET_Y;
  const restH   = Math.max(MIN_STREAM_H, fab.containerH - REST_INSET_Y * 2);

  if (overlap <= 0) {
    return { y: restTop, height: restH, borderRadius: REST_RADIUS };
  }

  // Target top Y clears the bottom of the + button circle
  const fabBottomClear = fab.centerY + fab.radius + FAB_CLEAR_PX;
  const maxTop         = fab.containerH - 2 - MIN_STREAM_H;
  const targetTop      = Math.max(restTop, Math.min(maxTop, fabBottomClear));
  const targetBot      = Math.min(fab.containerH - 2, fab.containerH - REST_INSET_Y + 2);
  const targetH        = Math.max(MIN_STREAM_H, targetBot - targetTop);

  const y      = restTop + (targetTop - restTop) * overlap;
  const height = restH + (targetH - restH) * overlap;
  // Stay fully pill-rounded when squeezed (radius >= height/2)
  const borderRadius = Math.max(REST_RADIUS, height / 2);

  return { y, height, borderRadius };
}

// ── Liquid Pill Indicator ─────────────────────────────────────────────────────
function LiquidPill({
  leftX,
  rightX,
  fabRef,
}: {
  leftX:  MotionValue<number>;
  rightX: MotionValue<number>;
  fabRef: React.RefObject<FabGeometry>;
}) {
  const x = useTransform([leftX, rightX] as MotionValue<number>[], ([lx, rx]: number[]) =>
    Math.min(lx, rx)
  );
  const width = useTransform([leftX, rightX] as MotionValue<number>[], ([lx, rx]: number[]) =>
    Math.max(14, Math.abs(rx - lx))
  );
  const y = useTransform([leftX, rightX] as MotionValue<number>[], ([lx, rx]: number[]) => {
    const x0 = Math.min(lx, rx);
    const x1 = Math.max(lx, rx);
    const ov = pillFabOverlap(x0, x1, fabRef.current);
    return squeezedPillBox(ov, fabRef.current).y;
  });
  const height = useTransform([leftX, rightX] as MotionValue<number>[], ([lx, rx]: number[]) => {
    const x0 = Math.min(lx, rx);
    const x1 = Math.max(lx, rx);
    const ov = pillFabOverlap(x0, x1, fabRef.current);
    return squeezedPillBox(ov, fabRef.current).height;
  });
  const borderRadius = useTransform([leftX, rightX] as MotionValue<number>[], ([lx, rx]: number[]) => {
    const x0 = Math.min(lx, rx);
    const x1 = Math.max(lx, rx);
    const ov = pillFabOverlap(x0, x1, fabRef.current);
    return squeezedPillBox(ov, fabRef.current).borderRadius;
  });

  return (
    <motion.div
      aria-hidden="true"
      className="bottom-nav-pill pointer-events-none absolute top-0 left-0 z-0"
      style={{ x, y, width, height, borderRadius }}
    />
  );
}

export default function BottomNav() {
  const pathname = usePathname();
  const router   = useRouter();
  const { openModal }              = useAdminModal();
  const { activeWalletPermissions } = useWalletContext();
  const { toast }                  = useToast();
  const { t }                      = useLanguage();

  const isHome         = pathname === "/";
  const isTransactions = pathname === "/transactions";
  const isBudgets      = pathname.startsWith("/budgets");
  const isAccount      = pathname.startsWith("/account");

  const activeIndex =
    isHome ? 0 : isTransactions ? 1 : isBudgets ? 2 : isAccount ? 3 : 0;

  /* ── Refs ───────────────────────────────────────────────────────────────── */
  const containerRef  = useRef<HTMLDivElement>(null);
  const fabWrapperRef = useRef<HTMLDivElement>(null);
  const tabRefs       = useRef<(HTMLElement | null)[]>([]);

  // FAB circle geometry in container-local coords (updated on mount + resize)
  const fabGeoRef = useRef<FabGeometry>({
    centerX: 0,
    centerY: 18,
    radius: 28,
    containerH: 58,
  });

  // Prevents the route-sync effect from snapping the pill back while we're
  // still waiting for navigation to complete after a drag/click.
  const pendingNavIdx = useRef<number | null>(null);

  // Pointer tracking — stored in a ref so it never triggers re-renders
  const ptr = useRef<{
    id: number | null;
    startX: number;
    lastX: number;
    moved: boolean;
    nearestIdx: number;
  }>({ id: null, startX: 0, lastX: 0, moved: false, nearestIdx: activeIndex });

  /* ── Motion values ───────────────────────────────────────────────────────── */
  // leftX & rightX define the horizontal bounds of the liquid pill.
  // On transition, the leading edge uses LEAD_SPRING (fast) and the trailing
  // edge uses TRAIL_SPRING (slow), creating an asymmetric organic stretch.
  // LiquidPill derives the exact squeezed contour around the + button every frame.
  const leftX   = useMotionValue(0);
  const rightX  = useMotionValue(64);
  const moveDir = useMotionValue(1); // 1 = moving right, -1 = moving left

  /* ── UI state ─────────────────────────────────────────────────────────────*/
  const [emphasizedIdx, setEmphasizedIdx] = useState(activeIndex);
  const [isDragging,    setIsDragging]    = useState(false);
  const [ready,         setReady]         = useState(false);

  /* ── Helpers ────────────────────────────────────────────────────────────── */

  /** Measure a tab's left-offset + width inside the container. */
  const getTabMetrics = useCallback((idx: number) => {
    const el        = tabRefs.current[idx];
    const container = containerRef.current;
    if (!el || !container) return null;
    const contW = container.clientWidth;
    const x     = Math.max(3, el.offsetLeft + 3);
    const right = Math.min(contW - 3, el.offsetLeft + el.offsetWidth - 3);
    return { x, width: Math.max(28, right - x) };
  }, []);

  /** Find which tab is closest to a clientX coordinate. */
  const nearestTab = useCallback((clientX: number) => {
    let bestIdx = 0, bestDist = Infinity;
    tabRefs.current.forEach((el, i) => {
      if (!el) return;
      const r    = el.getBoundingClientRect();
      const dist = Math.abs(clientX - (r.left + r.width / 2));
      if (dist < bestDist) { bestDist = dist; bestIdx = i; }
    });
    return bestIdx;
  }, []);

  /** Place pill directly under a container-local `cx` coordinate during drag. */
  const placeAtDragX = useCallback((cx: number, idx: number, dir: number) => {
    const con = containerRef.current;
    if (!con) return;
    const fab   = fabGeoRef.current;
    const baseW = getTabMetrics(idx)?.width ?? 64;
    const clearR = fab.radius + FAB_CLEAR_PX;
    const dist   = Math.abs(cx - fab.centerX);
    const ov     = dist < clearR ? 1 - dist / clearR : 0;
    const smoothOv = ov * ov * (3 - 2 * ov);
    // Compress horizontally into a droplet as the finger passes under +
    const w  = baseW - (baseW - Math.max(20, baseW * 0.28)) * smoothOv;
    const x0 = Math.max(3, Math.min(con.clientWidth - w - 3, cx - w / 2));
    leftX.set(x0);
    rightX.set(x0 + w);
    moveDir.set(dir);
  }, [getTabMetrics, leftX, rightX, moveDir]);

  /* ── Cache FAB geometry + container height on mount + resize ─────────────── */
  useEffect(() => {
    const update = () => {
      const fab = fabWrapperRef.current;
      const con = containerRef.current;
      if (!fab || !con) return;
      const fabBtn = fab.querySelector("button");
      const fR = (fabBtn ?? fab).getBoundingClientRect();
      const cR = con.getBoundingClientRect();
      fabGeoRef.current = {
        centerX:    fR.left + fR.width / 2 - cR.left,
        centerY:    fR.top + fR.height / 2 - cR.top,
        radius:     fR.width / 2,
        containerH: con.clientHeight,
      };
    };
    const id = requestAnimationFrame(() => requestAnimationFrame(update));
    window.addEventListener("resize", update);
    return () => { cancelAnimationFrame(id); window.removeEventListener("resize", update); };
  }, []);

  /* ── Initial pill placement ──────────────────────────────────────────────── */
  useEffect(() => {
    const id = requestAnimationFrame(() => requestAnimationFrame(() => {
      const m = getTabMetrics(activeIndex);
      if (!m) return;
      leftX.set(m.x);
      rightX.set(m.x + m.width);
      setReady(true);
    }));
    return () => cancelAnimationFrame(id);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* ── Core: animate to a destination tab with direction-aware lead/trail ──── */
  const animateTo = useCallback((idx: number) => {
    const m = getTabMetrics(idx);
    if (!m) return;

    const curMid = (leftX.get() + rightX.get()) / 2;
    const dstMid = m.x + m.width / 2;
    const dir    = dstMid >= curMid ? 1 : -1;
    moveDir.set(dir);

    if (dir >= 0) {
      // Moving right: rightX leads fast, leftX trails slower
      animate(rightX, m.x + m.width, LEAD_SPRING);
      animate(leftX,  m.x,           TRAIL_SPRING);
    } else {
      // Moving left: leftX leads fast, rightX trails slower
      animate(leftX,  m.x,           LEAD_SPRING);
      animate(rightX, m.x + m.width, TRAIL_SPRING);
    }
    setEmphasizedIdx(idx);
  }, [getTabMetrics, leftX, rightX, moveDir]);

  /* ── Snap pill when route changes ────────────────────────────────────────── */
  useEffect(() => {
    if (isDragging) return;
    if (pendingNavIdx.current !== null && pendingNavIdx.current !== activeIndex) return;
    pendingNavIdx.current = null;
    animateTo(activeIndex);
  }, [activeIndex, isDragging, animateTo]);

  /* ── Re-measure on resize ────────────────────────────────────────────────── */
  useEffect(() => {
    const onResize = () => {
      if (isDragging) return;
      const m = getTabMetrics(activeIndex);
      if (!m) return;
      leftX.set(m.x);
      rightX.set(m.x + m.width);
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [activeIndex, isDragging, getTabMetrics, leftX, rightX]);

  /* ── Tab click (pre-animate pill, then navigate) ─────────────────────────── */
  const handleTabClick = useCallback((idx: number, href: string) =>
    (e: React.MouseEvent) => {
      e.preventDefault();
      if (idx === activeIndex && pendingNavIdx.current === null) return;
      animateTo(idx);
      pendingNavIdx.current = idx;
      router.push(href);
    },
  [activeIndex, animateTo, router]);

  /* ── Pointer down ────────────────────────────────────────────────────────── */
  const onPointerDown = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (fabWrapperRef.current?.contains(e.target as Node)) return;
    if (e.button !== 0 && e.pointerType === "mouse") return;

    const idx = nearestTab(e.clientX);
    ptr.current = {
      id: e.pointerId,
      startX: e.clientX,
      lastX: e.clientX,
      moved: false,
      nearestIdx: idx,
    };

    if (e.pointerType !== "mouse") {
      const con = containerRef.current;
      if (!con) return;
      const cx = e.clientX - con.getBoundingClientRect().left;
      placeAtDragX(cx, idx, 1);
      setEmphasizedIdx(idx);
      setIsDragging(true);
    }
  }, [nearestTab, placeAtDragX]);

  /* ── Pointer move ────────────────────────────────────────────────────────── */
  const onPointerMove = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (ptr.current.id !== e.pointerId) return;
    const con = containerRef.current;
    if (!con) return;

    const delta = Math.abs(e.clientX - ptr.current.startX);
    if (!ptr.current.moved && delta > 5) {
      ptr.current.moved = true;
      try { con.setPointerCapture(e.pointerId); } catch { /* ignore */ }
      setIsDragging(true);
    }
    if (!ptr.current.moved && e.pointerType === "mouse") return;

    const dir = e.clientX >= ptr.current.lastX ? 1 : -1;
    ptr.current.lastX = e.clientX;

    const idx = nearestTab(e.clientX);
    const cx  = e.clientX - con.getBoundingClientRect().left;
    placeAtDragX(cx, idx, dir);

    if (idx !== ptr.current.nearestIdx) {
      ptr.current.nearestIdx = idx;
      setEmphasizedIdx(idx);
    }
  }, [nearestTab, placeAtDragX]);

  /* ── Pointer up/cancel ───────────────────────────────────────────────────── */
  const onPointerUp = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (ptr.current.id !== e.pointerId) return;

    const wasDragged = ptr.current.moved;
    const targetIdx  = ptr.current.nearestIdx;

    ptr.current = { id: null, startX: 0, lastX: 0, moved: false, nearestIdx: targetIdx };
    try { containerRef.current?.releasePointerCapture(e.pointerId); } catch { /* ignore */ }

    animateTo(targetIdx);

    if (wasDragged && targetIdx !== activeIndex) {
      pendingNavIdx.current = targetIdx;
      router.push(NAV_TABS[targetIdx].href);
    }

    setIsDragging(false);
  }, [activeIndex, animateTo, router]);

  /* ── Mouse hover (desktop) ────────────────────────────────────────────────── */
  const onMouseEnterTab = useCallback((idx: number) => {
    if (isDragging) return;
    animateTo(idx);
  }, [isDragging, animateTo]);

  const onMouseLeaveNav = useCallback(() => {
    if (isDragging) return;
    animateTo(activeIndex);
  }, [isDragging, activeIndex, animateTo]);

  /* ── FAB ─────────────────────────────────────────────────────────────────── */
  const canCreate = activeWalletPermissions.transactions.create;
  const handleFabClick = () => {
    if (!canCreate) {
      toast("You do not have permission to add transactions to this wallet", "error");
      return;
    }
    openModal();
  };

  // Hide on sub-pages
  if (
    (pathname.startsWith("/transactions/") && pathname !== "/transactions/report") ||
    pathname.startsWith("/budgets/")
  ) return null;

  /* ── Shared tab inner layout ──────────────────────────────────────────────── */
  const tabInner = (active: boolean) =>
    `flex flex-col items-center justify-center py-1.5 px-1 rounded-2xl transition-colors duration-200 ${
      active ? "text-white" : "text-slate-500 hover:text-slate-300"
    }`;
  const labelCls = (active: boolean) =>
    `text-[9.5px] sm:text-[10px] tracking-tight sm:tracking-wide mt-0.5 font-semibold whitespace-nowrap ${
      active ? "text-white" : "text-slate-500"
    }`;

  /* ── Render ──────────────────────────────────────────────────────────────── */
  return (
    <nav
      id="bottom-nav"
      className="fixed bottom-0 left-0 right-0 z-50 bg-[#101115]/95 backdrop-blur-xl border-t border-white/8 pb-safe shadow-2xl"
      style={{ touchAction: "pan-y" }}
    >
      <div
        ref={containerRef}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onMouseLeave={onMouseLeaveNav}
        className="max-w-lg mx-auto flex items-center justify-around px-2 py-1.5 relative select-none"
      >
        {/* ── Liquid glass pill — stretches & squeezes under the + button ── */}
        {ready && (
          <LiquidPill
            leftX={leftX}
            rightX={rightX}
            fabRef={fabGeoRef}
          />
        )}

        {/* Tab 0 — Home */}
        <a
          ref={(el) => { tabRefs.current[0] = el; }}
          href="/"
          onClick={handleTabClick(0, "/")}
          onMouseEnter={() => onMouseEnterTab(0)}
          className="flex-1 relative z-10"
        >
          <div className={tabInner(emphasizedIdx === 0)}>
            <Home className="w-5 h-5" strokeWidth={isHome ? 2.5 : 2} />
            <span className={labelCls(emphasizedIdx === 0)}>{t.nav.home}</span>
          </div>
        </a>

        {/* Tab 1 — Transactions */}
        <a
          ref={(el) => { tabRefs.current[1] = el; }}
          href="/transactions"
          onClick={handleTabClick(1, "/transactions")}
          onMouseEnter={() => onMouseEnterTab(1)}
          className="flex-1 relative z-10"
        >
          <div className={tabInner(emphasizedIdx === 1)}>
            <Wallet className="w-5 h-5" strokeWidth={isTransactions ? 2.5 : 2} />
            <span className={labelCls(emphasizedIdx === 1)}>{t.nav.transactions}</span>
          </div>
        </a>

        {/* Center FAB — not a nav tab */}
        <div
          ref={fabWrapperRef}
          onMouseEnter={() => { if (!isDragging) onMouseLeaveNav(); }}
          className="flex-1 flex justify-center -mt-6 relative z-20"
        >
          <motion.button
            whileTap={{ scale: 0.9 }}
            whileHover={{ scale: 1.05 }}
            onClick={handleFabClick}
            className={`w-14 h-14 rounded-full flex items-center justify-center shadow-xl border-4 border-[#0c0d10] transition-all cursor-pointer relative ${!canCreate ? "opacity-85" : ""}`}
            style={{
              backgroundColor: canCreate ? "var(--color-primary)" : "#222530",
              boxShadow: canCreate
                ? "0 10px 25px -4px var(--color-primary-glow)"
                : "0 6px 18px -4px rgba(0,0,0,0.6)",
            }}
            aria-label={canCreate ? "Add transaction" : "Transaction creation locked"}
          >
            {canCreate ? (
              <Plus className="w-7 h-7 text-white stroke-[2.5]" />
            ) : (
              <div className="relative flex items-center justify-center">
                <Plus className="w-6 h-6 text-slate-500 stroke-[2] opacity-40" />
                <div className="absolute inset-0 flex items-center justify-center">
                  <div className="w-7 h-7 rounded-full bg-amber-500/20 border border-amber-500/40 flex items-center justify-center shadow-md">
                    <Lock className="w-3.5 h-3.5 text-amber-400 stroke-[2.5]" />
                  </div>
                </div>
              </div>
            )}
          </motion.button>
        </div>

        {/* Tab 2 — Budgets */}
        <a
          ref={(el) => { tabRefs.current[2] = el; }}
          href="/budgets"
          onClick={handleTabClick(2, "/budgets")}
          onMouseEnter={() => onMouseEnterTab(2)}
          className="flex-1 relative z-10"
        >
          <div className={tabInner(emphasizedIdx === 2)}>
            <Layers className="w-5 h-5" strokeWidth={isBudgets ? 2.5 : 2} />
            <span className={labelCls(emphasizedIdx === 2)}>{t.nav.budgets}</span>
          </div>
        </a>

        {/* Tab 3 — Account */}
        <a
          ref={(el) => { tabRefs.current[3] = el; }}
          href="/account"
          onClick={handleTabClick(3, "/account")}
          onMouseEnter={() => onMouseEnterTab(3)}
          className="flex-1 relative z-10"
        >
          <div className={tabInner(emphasizedIdx === 3)}>
            <User className="w-5 h-5" strokeWidth={isAccount ? 2.5 : 2} />
            <span className={labelCls(emphasizedIdx === 3)}>{t.nav.account}</span>
          </div>
        </a>
      </div>
    </nav>
  );
}
