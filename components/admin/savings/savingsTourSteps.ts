import type { SpotlightStep } from "@/components/admin/budget/BudgetOnboardingTour";

export type SavingsSubTab = "OVERVIEW" | "ALLOCATIONS" | "CLAIMABLES" | "HISTORY";

export interface SavingsTourStep extends SpotlightStep {
  tab?: SavingsSubTab;
}

export const SAVINGS_TOUR_STEPS: SavingsTourStep[] = [
  {
    targetId: "spotlight-savings-hero",
    tab: "OVERVIEW",
    icon: "🐷",
    title: "Saved Balance & Safety Floor",
    description:
      "Your progress counts wallet money sitting above your Safety Floor (minimum balance) plus any locked Claimables. Your everyday spending buffer stays clearly visible.",
    preferredPlacement: "bottom",
  },
  {
    targetId: "spotlight-savings-edit-btn",
    tab: "OVERVIEW",
    icon: "⚙️",
    title: "Edit Plan & Safety Floor Alert",
    description:
      "Update your target, period, included wallets, and Safety Floor anytime. You can also set Safety Floor Alert to Warn, Confirm, or Off — real spending is never blocked.",
    preferredPlacement: "bottom",
  },
  {
    targetId: "spotlight-savings-tabs",
    tab: "OVERVIEW",
    icon: "🗂️",
    title: "Four Focused Views",
    description:
      "Switch between Overview (pace & controls), Goals (priority targets), Claim (protected goals), and History (past period recaps).",
    preferredPlacement: "bottom",
  },
  {
    targetId: "spotlight-savings-coach",
    tab: "OVERVIEW",
    icon: "🩺",
    title: "Doc — Your Savings Guide",
    description:
      "Check how much you should have saved by today, your daily pace, and tap quick question chips to get instant advice based on your live cashflow.",
    preferredPlacement: "bottom",
  },
  {
    targetId: "spotlight-savings-override",
    tab: "OVERVIEW",
    icon: "🎛️",
    title: "Manual Savings Override",
    description:
      "Temporarily Boost savings (even before passing your Safety Floor) or Hold Back extra cash without changing your real Safety Floor. Tap Reset anytime to return to Auto.",
    preferredPlacement: "bottom",
  },
  {
    targetId: "spotlight-savings-activity",
    tab: "OVERVIEW",
    icon: "↩️",
    title: "Goal Spends Undo & Audit Log",
    description:
      "Undo any recent goal spend to refund your wallet and delete the linked transaction safely (no double refunds). The Activity & Ledger Log scrolls in place to keep the page compact.",
    preferredPlacement: "bottom",
  },
  {
    targetId: "spotlight-savings-goals-panel",
    tab: "ALLOCATIONS",
    icon: "🎯",
    title: "Prioritized Goals & Dual Bars",
    description:
      "Rank #1 fills first and shared ranks split by percentage. You can spend from in-progress goals too — the bar shows spent (blue) plus saved (theme color). Once 100% funded, lock it into Claimables.",
    preferredPlacement: "bottom",
  },
  {
    targetId: "spotlight-savings-claim-panel",
    tab: "CLAIMABLES",
    icon: "🔒",
    title: "Protected Claimables",
    description:
      "Locked goals stay earmarked here. Tap Redeem / Spend to open the exact same spend sheet (deducting from a scoped wallet with a flagged Savings Goal icon), or Release back to Goals.",
    preferredPlacement: "bottom",
  },
  {
    targetId: "spotlight-savings-history-panel",
    tab: "HISTORY",
    icon: "📅",
    title: "Automatic Period Recaps",
    description:
      "Whenever a period finishes, a snapshot of your target, ending balance, and goal progress is saved here automatically so you can track long-term consistency.",
    preferredPlacement: "bottom",
  },
];

export const SAVINGS_TOUR_STEPS_ID: SavingsTourStep[] = [
  {
    targetId: "spotlight-savings-hero",
    tab: "OVERVIEW",
    icon: "🐷",
    title: "Saldo Tabungan & Batas Aman",
    description:
      "Progres menghitung saldo dompet di atas Batas Aman (saldo minimum) ditambah Klaim terkunci. Dana cadangan harian Anda tetap terlihat jelas.",
    preferredPlacement: "bottom",
  },
  {
    targetId: "spotlight-savings-edit-btn",
    tab: "OVERVIEW",
    icon: "⚙️",
    title: "Edit Rencana & Peringatan Batas Aman",
    description:
      "Atur target, periode, dompet yang termasuk, dan Batas Aman kapan saja. Pilih mode Peringatan Batas Aman: Peringatkan, Konfirmasi, atau Nonaktif — transaksi nyata tidak pernah diblokir.",
    preferredPlacement: "bottom",
  },
  {
    targetId: "spotlight-savings-tabs",
    tab: "OVERVIEW",
    icon: "🗂️",
    title: "Empat Tab Utama",
    description:
      "Berpindah antara Overview (progres & kontrol), Goals (target prioritas), Claim (target terlindungi), dan History (rekapan periode lalu).",
    preferredPlacement: "bottom",
  },
  {
    targetId: "spotlight-savings-coach",
    tab: "OVERVIEW",
    icon: "🩺",
    title: "Doc — Panduan Tabungan",
    description:
      "Lihat berapa yang seharusnya sudah terkumpul hari ini, laju harian Anda, dan ketuk pertanyaan cepat untuk saran instan sesuai arus kas.",
    preferredPlacement: "bottom",
  },
  {
    targetId: "spotlight-savings-override",
    tab: "OVERVIEW",
    icon: "🎛️",
    title: "Penyesuaian Manual (Override)",
    description:
      "Tingkatkan (Boost) tabungan sementara atau tahan (Hold Back) dana tanpa mengubah Batas Aman asli. Ketuk Reset kapan saja untuk kembali ke Auto.",
    preferredPlacement: "bottom",
  },
  {
    targetId: "spotlight-savings-activity",
    tab: "OVERVIEW",
    icon: "↩️",
    title: "Undo Pengeluaran & Log Aktivitas",
    description:
      "Batalkan (Undo) pengeluaran target untuk mengembalikan saldo dompet dan menghapus transaksi terkait secara aman. Log Aktivitas dapat digulir agar halaman tetap ringkas.",
    preferredPlacement: "bottom",
  },
  {
    targetId: "spotlight-savings-goals-panel",
    tab: "ALLOCATIONS",
    icon: "🎯",
    title: "Target Prioritas & Bar Ganda",
    description:
      "Rank #1 terisi lebih dulu dan rank bersama dibagi berdasarkan persentase. Target yang masih berjalan pun bisa dipakai — bar menampilkan sudah dipakai (biru) dan tersimpan (warna tema).",
    preferredPlacement: "bottom",
  },
  {
    targetId: "spotlight-savings-claim-panel",
    tab: "CLAIMABLES",
    icon: "🔒",
    title: "Klaim Terlindungi",
    description:
      "Target yang sudah dikunci tersimpan di sini. Ketuk Redeem / Spend untuk menggunakan dana dari dompet cakupan (dengan ikon khusus Target Tabungan), atau Release kembali ke Goals.",
    preferredPlacement: "bottom",
  },
  {
    targetId: "spotlight-savings-history-panel",
    tab: "HISTORY",
    icon: "📅",
    title: "Rekapan Periode Otomatis",
    description:
      "Setiap periode berakhir, ringkasan target, saldo akhir, dan progres setiap tujuan otomatis tersimpan di sini.",
    preferredPlacement: "bottom",
  },
];

export const SAVINGS_SETUP_TOUR_STEPS: SavingsTourStep[] = [
  {
    targetId: "spotlight-savings-setup",
    icon: "✨",
    title: "Set Up Your Savings Plan",
    description:
      "Follow these 4 quick steps to pick which wallets to include, set your target & evaluation period, configure your Safety Floor Alert, and optionally add priority goals.",
    preferredPlacement: "bottom",
  },
];

export const SAVINGS_SETUP_TOUR_STEPS_ID: SavingsTourStep[] = [
  {
    targetId: "spotlight-savings-setup",
    icon: "✨",
    title: "Atur Rencana Tabungan Anda",
    description:
      "Ikuti 4 langkah cepat ini untuk memilih dompet, menentukan target & periode, mengatur Peringatan Batas Aman, dan menambahkan target prioritas opsional.",
    preferredPlacement: "bottom",
  },
];
