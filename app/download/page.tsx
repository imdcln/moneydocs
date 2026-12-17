import type { Metadata } from "next";
import { getServerLanguage } from "@/lib/i18n-server";
import { trByLang } from "@/lib/i18n";

export const metadata: Metadata = {
  title: "Download — Money Docs",
  description: "Download the Money Docs app for Android.",
};

export default async function DownloadPage() {
  const lang = await getServerLanguage();
  // ─── Update this URL after uploading your APK ──────────────────────────────
  // After you build the APK with Android Studio and upload it to Google Drive
  // (or anywhere), paste the direct download link here.
  const APK_URL = "/apk/money-docs.apk"; // served from public/apk/ folder
  const APK_AVAILABLE = false; // ← flip to true once you upload the APK

  return (
    <div className="min-h-screen bg-[#0c0d10] text-slate-100 flex flex-col items-center justify-center px-6 py-16">

      {/* App Icon */}
      <div className="mb-6 w-24 h-24 rounded-3xl bg-gradient-to-br from-emerald-500/20 to-teal-500/20 border border-emerald-500/20 flex items-center justify-center text-5xl shadow-xl">
        💰
      </div>

      {/* Title */}
      <h1 className="text-3xl font-bold tracking-tight mb-2 text-center">
        Money Docs
      </h1>
      <p className="text-slate-400 text-center text-sm mb-10 max-w-xs">
        {trByLang(
          lang,
          "Personal finance & debt tracker — manage wallets, budgets and transactions in one place.",
          "Pelacak keuangan & utang pribadi — kelola dompet, anggaran, dan transaksi di satu tempat."
        )}
      </p>

      {/* Download card */}
      <div className="w-full max-w-sm bg-[#13141a] border border-white/8 rounded-2xl p-6 flex flex-col gap-5 shadow-2xl">

        {/* Android */}
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-[#1c1e26] flex items-center justify-center shrink-0">
            {/* Android robot icon */}
            <svg viewBox="0 0 24 24" className="w-7 h-7 fill-emerald-400">
              <path d="M6.18 15.64a2.18 2.18 0 0 1-2.18-2.18V9.19a2.18 2.18 0 1 1 4.36 0v4.27a2.18 2.18 0 0 1-2.18 2.18m11.64 0a2.18 2.18 0 0 1-2.18-2.18V9.19a2.18 2.18 0 1 1 4.36 0v4.27a2.18 2.18 0 0 1-2.18 2.18M3.31 8.03C3.31 5.03 7.44 2.6 12 2.6s8.69 2.43 8.69 5.43v8.57C20.69 19 16.56 21 12 21s-8.69-2-8.69-5.4V8.03M9.5 1l-1.5 2.5M14.5 1l1.5 2.5" strokeWidth="0" />
              <circle cx="9" cy="10" r="1" fill="#0c0d10" />
              <circle cx="15" cy="10" r="1" fill="#0c0d10" />
            </svg>
          </div>
          <div className="flex-1">
            <p className="font-semibold text-sm">Android</p>
            <p className="text-xs text-slate-400">APK · Android 7.0+</p>
          </div>

          {APK_AVAILABLE ? (
            <a
              href={APK_URL}
              download="money-docs.apk"
              className="shrink-0 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 active:scale-95 transition-all text-sm font-semibold text-black"
            >
              {trByLang(lang, "Download", "Unduh")}
            </a>
          ) : (
            <span className="shrink-0 px-4 py-2 rounded-xl bg-slate-700/60 text-slate-400 text-sm font-semibold cursor-not-allowed">
              {trByLang(lang, "Soon", "Segera")}
            </span>
          )}
        </div>

        <div className="h-px bg-white/6" />

        {/* iOS */}
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-[#1c1e26] flex items-center justify-center shrink-0">
            <svg viewBox="0 0 24 24" className="w-7 h-7 fill-slate-300">
              <path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.8-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M13 3.5c.73-.83 1.94-1.46 2.94-1.5.13 1.17-.34 2.35-1.04 3.19-.69.85-1.83 1.51-2.95 1.42-.15-1.15.41-2.35 1.05-3.11z" />
            </svg>
          </div>
          <div className="flex-1">
            <p className="font-semibold text-sm">iOS</p>
            <p className="text-xs text-slate-400">
              {trByLang(lang, "Coming later · needs Mac to build", "Hadir nanti · memerlukan Mac untuk build")}
            </p>
          </div>
          <span className="shrink-0 px-4 py-2 rounded-xl bg-slate-700/60 text-slate-400 text-sm font-semibold cursor-not-allowed">
            {trByLang(lang, "Soon", "Segera")}
          </span>
        </div>
      </div>

      {/* Install instructions */}
      <div className="mt-8 w-full max-w-sm bg-[#13141a] border border-white/8 rounded-2xl p-5">
        <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-4">
          {trByLang(lang, "How to install (Android)", "Cara memasang (Android)")}
        </p>
        <ol className="flex flex-col gap-3">
          {(lang === "id"
            ? [
                "Ketuk “Unduh” di atas untuk mendapatkan file APK",
                "Buka folder Unduhan Anda dan ketuk file tersebut",
                "Jika diminta, ketuk \"Tetap instal\" atau izinkan sumber tidak dikenal",
                "Selesai — Money Docs muncul di layar utama Anda",
              ]
            : [
                'Tap \u201cDownload\u201d above to get the APK file',
                'Open your Downloads folder and tap the file',
                'If prompted, tap "Install anyway" or allow unknown sources',
                "Done — Money Docs appears on your home screen",
              ]
          ).map((step, i) => (
            <li key={i} className="flex items-start gap-3 text-sm text-slate-300">
              <span className="shrink-0 w-5 h-5 rounded-full bg-emerald-500/15 text-emerald-400 text-xs font-bold flex items-center justify-center mt-0.5">
                {i + 1}
              </span>
              {step}
            </li>
          ))}
        </ol>
      </div>

      {/* Footer */}
      <p className="mt-10 text-xs text-slate-600 text-center">
        Money Docs · <a href="/" className="underline underline-offset-2 hover:text-slate-400 transition-colors">{trByLang(lang, "Open web app", "Buka aplikasi web")}</a>
      </p>
    </div>
  );
}
