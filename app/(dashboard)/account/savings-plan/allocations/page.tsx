"use client";

import { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  SplitSquareHorizontal,
  CheckCircle2,
  AlertTriangle,
  Save,
  Sparkles,
} from "lucide-react";
import {
  formatMoney,
  formatThousands,
  getCurrencyDisplayCode,
  getCurrencySymbol,
} from "@/lib/currency";
import {
  allocateSavingsByPriority,
  compactPriorityRanks,
  splitEvenlyForRank,
  validateRankPercentages,
  type SavingsAllocationInput,
} from "@/lib/savingsPlanUtils";
import { useToast } from "@/components/ui/Toast";
import { useLanguage } from "@/context/LanguageContext";
import PageLoading from "@/components/ui/PageLoading";
import { CustomKeypadDrawer, formatKeypadDisplay, safeEvaluateMath } from "@/components/admin/CustomKeypad";
import type { SavingsPlanApiResponse } from "@/components/admin/savings/SavingsPlanTypes";

interface EditableAllocation extends SavingsAllocationInput {
  clientId: string;
}

type KeypadTarget =
  | { kind: "TARGET"; clientId: string }
  | { kind: "PCT"; clientId: string }
  | null;

export default function AllocationEditorPage() {
  const router = useRouter();
  const { tr } = useLanguage();
  const { toast } = useToast();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [currency, setCurrency] = useState("TWD");
  const [availableSavings, setAvailableSavings] = useState(0);
  const [items, setItems] = useState<EditableAllocation[]>([]);
  const [error, setError] = useState<string | null>(null);

  const [keypadTarget, setKeypadTarget] = useState<KeypadTarget>(null);
  const [keypadValue, setKeypadValue] = useState("");

  useEffect(() => {
    let ignore = false;
    fetch("/api/finance/savings-plan", { cache: "no-store" })
      .then((res) => res.json())
      .then((data: SavingsPlanApiResponse) => {
        if (ignore) return;
        if (data?.plan) {
          setCurrency(data.plan.currency || "TWD");
          setAvailableSavings(data.evaluation?.availableSavings || 0);
          const loaded = compactPriorityRanks(
            (data.plan.allocations || []).map((a, idx) => ({
              _id: a._id,
              clientId: a._id || `alloc_${idx}_${Date.now()}`,
              name: a.name,
              targetAmount: a.targetAmount,
              priorityRank: a.priorityRank,
              percentage: a.percentage,
              order: a.order ?? idx,
            }))
          );
          setItems(loaded);
        }
        setLoading(false);
      })
      .catch(() => {
        if (!ignore) {
          setError(tr("Failed to load allocations.", "Gagal memuat alokasi."));
          setLoading(false);
        }
      });

    return () => {
      ignore = true;
    };
  }, [tr]);

  const rankGroups = useMemo(() => {
    const map = new Map<number, EditableAllocation[]>();
    items.forEach((item) => {
      const rank = Math.max(1, Math.floor(item.priorityRank || 1));
      const list = map.get(rank) || [];
      list.push(item);
      map.set(rank, list);
    });
    return Array.from(map.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([rank, group]) => {
        const sum =
          Math.round(group.reduce((acc, it) => acc + (Number(it.percentage) || 0), 0) * 100) /
          100;
        const isShared = group.length >= 2;
        const isValid = !isShared || Math.abs(sum - 100) <= 0.001;
        return { rank, items: group, sum, isShared, isValid };
      });
  }, [items]);

  const rankValidation = useMemo(() => validateRankPercentages(items), [items]);

  const livePreview = useMemo(
    () => allocateSavingsByPriority(availableSavings, items, currency),
    [availableSavings, items, currency]
  );

  const previewMap = useMemo(() => {
    const m = new Map<string, number>();
    for (const a of livePreview.allocations) {
      m.set(a.id, a.allocatedAmount);
    }
    return m;
  }, [livePreview]);

  const openKeypad = (target: KeypadTarget, currentVal: string) => {
    setKeypadTarget(target);
    setKeypadValue(currentVal === "0" ? "" : currentVal);
  };

  const commitKeypad = () => {
    if (!keypadTarget) return;
    const evaluated = keypadValue ? safeEvaluateMath(keypadValue) : "0";
    const num = Math.max(0, Number(evaluated) || 0);

    if (keypadTarget.kind === "TARGET") {
      setItems((prev) =>
        prev.map((it) =>
          it.clientId === keypadTarget.clientId
            ? { ...it, targetAmount: Math.max(1, num) }
            : it
        )
      );
    } else if (keypadTarget.kind === "PCT") {
      const clamped = Math.max(0, Math.min(100, Math.round(num * 100) / 100));
      setItems((prev) =>
        prev.map((it) =>
          it.clientId === keypadTarget.clientId ? { ...it, percentage: clamped } : it
        )
      );
    }
    setKeypadTarget(null);
  };

  const addItemToRank = (targetRank: number) => {
    setItems((prev) => {
      const next = compactPriorityRanks([
        ...prev,
        {
          clientId: `new_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          name: "",
          targetAmount: 1000,
          priorityRank: targetRank,
          percentage: 100,
          order: prev.length,
        },
      ]);
      const rankItems = next.filter((a) => a.priorityRank === targetRank);
      if (rankItems.length >= 2) {
        const splits = splitEvenlyForRank(rankItems.length);
        let idx = 0;
        return next.map((a) => {
          if (a.priorityRank === targetRank) {
            const pct = splits[idx] ?? 0;
            idx += 1;
            return { ...a, percentage: pct };
          }
          return a;
        });
      }
      return next;
    });
  };

  const updateItem = (clientId: string, patch: Partial<EditableAllocation>) => {
    setItems((prev) =>
      prev.map((it) => (it.clientId === clientId ? { ...it, ...patch } : it))
    );
  };

  const moveItemToRank = (clientId: string, newRank: number) => {
    setItems((prev) =>
      compactPriorityRanks(
        prev.map((it) =>
          it.clientId === clientId ? { ...it, priorityRank: Math.max(1, newRank) } : it
        )
      )
    );
  };

  const removeItem = (clientId: string) => {
    setItems((prev) => compactPriorityRanks(prev.filter((it) => it.clientId !== clientId)));
  };

  const handleSplitEvenly = (rank: number) => {
    const rankItems = items.filter((it) => it.priorityRank === rank);
    if (rankItems.length === 0) return;
    const splits = splitEvenlyForRank(rankItems.length);
    let splitIdx = 0;
    setItems((prev) =>
      prev.map((it) => {
        if (it.priorityRank === rank) {
          const pct = splits[splitIdx] ?? 0;
          splitIdx += 1;
          return { ...it, percentage: pct };
        }
        return it;
      })
    );
  };

  const handleSave = async () => {
    setError(null);

    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      if (!it.name.trim()) {
        setError(tr(`Item #${i + 1} needs a name.`, `Item #${i + 1} harus memiliki nama.`));
        return;
      }
      if (!Number.isFinite(Number(it.targetAmount)) || Number(it.targetAmount) <= 0) {
        setError(
          tr(
            `"${it.name}" must have a target goal greater than 0.`,
            `"${it.name}" harus memiliki target lebih dari 0.`
          )
        );
        return;
      }
    }

    if (!rankValidation.valid) {
      setError(
        rankValidation.errors[0]?.message ||
          tr("Shared-rank percentages must sum to 100%.", "Persentase peringkat bersama harus berjumlah 100%.")
      );
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/finance/savings-plan/allocations", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          allocations: compactPriorityRanks(items).map((it, idx) => ({
            _id: it._id,
            name: it.name.trim(),
            targetAmount: Number(it.targetAmount),
            priorityRank: Math.max(1, Math.floor(Number(it.priorityRank) || 1)),
            percentage: Number(it.percentage) || 0,
            order: idx,
          })),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || tr("Failed to save allocations.", "Gagal menyimpan alokasi."));
        return;
      }
      toast(tr("Savings allocations saved", "Alokasi tabungan disimpan"), "success");
      router.push("/account/savings-plan");
    } catch {
      setError(tr("Network error while saving allocations.", "Kesalahan jaringan saat menyimpan alokasi."));
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <PageLoading
        title="Loading Allocations..."
        subtitle="Preparing priority & split editor"
      />
    );
  }

  const displayCode = getCurrencyDisplayCode(currency);
  const symbol = getCurrencySymbol(currency);

  return (
    <div className="px-4 pt-3 pb-nav-safe max-w-lg mx-auto space-y-4">
      {/* ── Top Bar ──────────────────────────────────────────────────────── */}
      <div className="flex items-center justify-between py-1">
        <Link
          href="/account/savings-plan"
          className="w-9 h-9 rounded-full bg-white/6 hover:bg-white/12 flex items-center justify-center text-slate-300 hover:text-white transition-colors"
          title={tr("Back to Savings Plan", "Kembali ke Rencana Tabungan")}
        >
          <ArrowLeft className="w-5 h-5" />
        </Link>
        <div className="text-center">
          <h1 className="text-white text-base font-bold tracking-tight">
            {tr("Priority & Split Editor", "Editor Prioritas & Pembagian")}
          </h1>
          <p className="text-[11px] text-slate-400">
            {tr("Priority #1 fills first • Shared tiers = 100%", "Prioritas #1 terisi dulu • Tingkat berbagi = 100%")}
          </p>
        </div>
        <button
          type="button"
          onClick={handleSave}
          disabled={saving || !rankValidation.valid}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-white text-xs font-bold shadow-lg transition-all cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
          style={{ background: "var(--color-primary-gradient)" }}
        >
          <Save className="w-3.5 h-3.5" />
          <span>{saving ? tr("Saving...", "Menyimpan...") : tr("Save", "Simpan")}</span>
        </button>
      </div>

      {/* Live Available Savings Preview Banner */}
      <div className="money-card w-full p-4 bg-[#141519] border border-white/8 rounded-2xl flex items-center justify-between gap-3">
        <div>
          <p className="text-[11px] text-slate-400">{tr("Available Period Savings", "Tabungan Periode Tersedia")}</p>
          <p className="text-lg font-extrabold text-white mt-0.5">
            {formatMoney(availableSavings, currency)}
          </p>
        </div>
        <button
          type="button"
          onClick={() => addItemToRank(rankGroups.length + 1)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/8 hover:bg-white/14 border border-white/10 text-white text-xs font-bold transition-colors cursor-pointer shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>{tr("New Tier", "Tingkat Baru")}</span>
        </button>
      </div>

      {error && (
        <div className="p-3.5 rounded-2xl bg-red-500/10 border border-red-500/25 text-red-300 text-xs flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {/* Priority Tiers */}
      {rankGroups.length === 0 ? (
        <div className="money-card w-full p-8 bg-[#141519] border border-white/8 rounded-3xl text-center space-y-3">
          <Sparkles className="w-8 h-8 text-slate-400 mx-auto" />
          <p className="text-white font-bold text-sm">{tr("No allocation items configured", "Belum ada item alokasi yang diatur")}</p>
          <p className="text-xs text-slate-400">
            {tr("Add Priority #1 to start allocating your surplus savings.", "Tambahkan Prioritas #1 untuk mulai mengalokasikan surplus tabungan Anda.")}
          </p>
          <button
            type="button"
            onClick={() => addItemToRank(1)}
            className="w-full py-2.5 px-4 rounded-xl text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
            style={{ background: "var(--color-primary-gradient)" }}
          >
            <Plus className="w-4 h-4" />
            <span>{tr("Add Priority #1 Goal", "Tambah Target Prioritas #1")}</span>
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {rankGroups.map((group) => (
            <div
              key={group.rank}
              className="money-card w-full p-4 bg-[#141519] border border-white/8 rounded-3xl space-y-3"
            >
              {/* Tier Header */}
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2">
                  <span
                    className="px-2.5 py-1 rounded-lg text-xs font-extrabold"
                    style={{
                      backgroundColor: "var(--color-primary-subtle)",
                      color: "var(--color-primary-light)",
                      border: "1px solid var(--color-primary-border)",
                    }}
                  >
                    {tr(`Priority #${group.rank}`, `Prioritas #${group.rank}`)}
                  </span>
                  <span className="text-[11px] text-slate-400">
                    {group.rank === 1 ? tr("Fills first", "Terisi lebih dulu") : tr(`After #${group.rank - 1}`, `Setelah #${group.rank - 1}`)}
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  {group.isShared && (
                    <button
                      type="button"
                      onClick={() => handleSplitEvenly(group.rank)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 text-white text-[11px] font-semibold cursor-pointer"
                    >
                      <SplitSquareHorizontal className="w-3.5 h-3.5" />
                      <span>{tr("Split Evenly", "Bagi Rata")}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => addItemToRank(group.rank)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white/8 hover:bg-white/14 text-slate-200 text-[11px] font-semibold cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{tr("Share Rank", "Bagikan Peringkat")}</span>
                  </button>
                </div>
              </div>

              {/* Shared Rank 100% Validation Banner */}
              {group.isShared && (
                <div
                  className={`p-2.5 rounded-xl border flex items-center gap-2 text-xs ${
                    group.isValid
                      ? "bg-emerald-500/10 border-emerald-500/25 text-emerald-300"
                      : "bg-amber-500/10 border-amber-500/30 text-amber-200"
                  }`}
                >
                  {group.isValid ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                  )}
                  <span>
                    {tr("Shared split total:", "Total pembagian bersama:")} <strong>{group.sum}%</strong>{" "}
                    {group.isValid ? tr("(Valid 100%)", "(Valid 100%)") : tr("(Must equal 100%)", "(Harus tepat 100%)")}
                  </span>
                </div>
              )}

              {/* Items inside this Tier */}
              <div className="space-y-2.5">
                {group.items.map((item) => {
                  const previewAllocated =
                    previewMap.get(String(item._id || item.clientId)) ?? 0;

                  return (
                    <div
                      key={item.clientId}
                      className="w-full p-3.5 rounded-2xl bg-white/4 border border-white/8 space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] text-slate-400">
                          {tr("Live preview:", "Pratinjau langsung:")}{" "}
                          <strong className="text-white">
                            {formatMoney(previewAllocated, currency)}
                          </strong>
                        </span>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => moveItemToRank(item.clientId, group.rank - 1)}
                            disabled={group.rank <= 1}
                            className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-slate-300 disabled:opacity-30 cursor-pointer"
                            title={tr("Move to higher priority rank", "Pindah ke prioritas lebih tinggi")}
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => moveItemToRank(item.clientId, group.rank + 1)}
                            className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-slate-300 cursor-pointer"
                            title={tr("Move to lower priority rank", "Pindah ke prioritas lebih rendah")}
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => removeItem(item.clientId)}
                            className="p-1.5 rounded-lg bg-red-500/10 hover:bg-red-500/20 text-red-400 cursor-pointer ml-1"
                            title={tr("Delete item", "Hapus item")}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <input
                        type="text"
                        value={item.name}
                        onChange={(e) => updateItem(item.clientId, { name: e.target.value })}
                        placeholder={tr("Goal name (e.g. Emergency Fund)", "Nama target (mis. Dana Darurat)")}
                        maxLength={80}
                        className="w-full px-3 py-2 rounded-xl bg-[#141519] border border-white/10 text-white text-sm focus:outline-none focus:border-[var(--color-primary)]"
                      />

                      <div className="grid grid-cols-2 gap-2.5">
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                            {tr(`Target (${displayCode})`, `Target (${displayCode})`)}
                          </label>
                          <button
                            type="button"
                            onClick={() =>
                              openKeypad(
                                { kind: "TARGET", clientId: item.clientId },
                                String(item.targetAmount || 0)
                              )
                            }
                            className="w-full flex items-center justify-between px-3 py-2 rounded-xl bg-[#141519] hover:bg-white/6 border border-white/10 text-sm cursor-pointer"
                          >
                            <span className="text-xs text-slate-400">{symbol}</span>
                            <span className="text-white font-bold">
                              {formatThousands(item.targetAmount || 0)}
                            </span>
                          </button>
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                            {tr("Split (%)", "Pembagian (%)")}
                          </label>
                          {group.isShared ? (
                            <button
                              type="button"
                              onClick={() =>
                                openKeypad(
                                  { kind: "PCT", clientId: item.clientId },
                                  String(item.percentage || 0)
                                )
                              }
                              className={`w-full flex items-center justify-between px-3 py-2 rounded-xl bg-[#141519] border text-sm cursor-pointer ${
                                group.isValid ? "border-emerald-500/40" : "border-amber-500/50"
                              }`}
                            >
                              <span className="text-white font-bold">{item.percentage}</span>
                              <span className="text-xs text-slate-400">%</span>
                            </button>
                          ) : (
                            <div className="px-3 py-2 rounded-xl bg-white/4 border border-white/8 text-slate-400 text-sm font-semibold">
                              100%
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Custom Keypad Drawer */}
      <CustomKeypadDrawer
        isOpen={Boolean(keypadTarget)}
        onClose={() => setKeypadTarget(null)}
        title={
          keypadTarget?.kind === "PCT"
            ? tr("Split Percentage (%)", "Persentase Pembagian (%)")
            : tr("Allocation Target", "Target Alokasi")
        }
        currencyCode={keypadTarget?.kind === "PCT" ? "%" : displayCode}
        displayValue={formatKeypadDisplay(keypadValue)}
        value={keypadValue}
        onChange={setKeypadValue}
        onSubmit={commitKeypad}
        quickOptions="none"
        clearValue="0"
        overlayClassName="bg-black/50"
        panelClassName="pb-6"
        footer={
          <div className="px-2 pt-3 pb-2 border-t border-white/8 mt-2">
            <button
              type="button"
              onClick={commitKeypad}
              className="w-full py-3.5 rounded-full bg-[#26282f] hover:bg-[#32353e] active:bg-[#1f2026] text-white font-bold text-sm tracking-wide transition-all shadow-md text-center cursor-pointer"
            >
              {tr("Done", "Selesai")}
            </button>
          </div>
        }
      />
    </div>
  );
}
