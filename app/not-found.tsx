import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { getServerLanguage } from "@/lib/i18n-server";
import { trByLang } from "@/lib/i18n";

export const metadata: Metadata = {
  title: "404 — Page Not Found",
  description: "The page you are looking for could not be found.",
};

export default async function NotFound() {
  const lang = await getServerLanguage();
  return (
    <main className="relative min-h-dvh w-full flex items-center justify-center px-4 py-10 overflow-x-hidden">
      {/* Subtle ambient glow matching the active theme color */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden flex items-center justify-center"
      >
        <div
          className="w-72 h-72 sm:w-96 sm:h-96 rounded-full blur-3xl opacity-15"
          style={{ backgroundColor: "var(--color-primary)" }}
        />
      </div>

      <section
        aria-labelledby="not-found-title"
        className="group/card money-card relative z-10 w-full max-w-md p-6 sm:p-8 text-center animate-fade-in"
      >
        {/* Playful, minimal coin character that reacts to hovering/clicking Return to Home */}
        <div
          aria-hidden="true"
          className="mx-auto mb-5 w-24 h-24 flex items-center justify-center"
        >
          <div className="relative flex items-center justify-center transition-transform duration-300 ease-out motion-reduce:transition-none group-has-[a:hover]/card:-translate-y-1.5 group-has-[a:hover]/card:scale-105 group-has-[a:active]/card:translate-y-0.5 group-has-[a:active]/card:scale-95">
            {/* Soft glow ring behind character on button hover */}
            <div
              className="absolute inset-1 rounded-full blur-md opacity-0 transition-opacity duration-300 motion-reduce:transition-none group-has-[a:hover]/card:opacity-40"
              style={{ backgroundColor: "var(--color-primary)" }}
            />

            <svg
              viewBox="0 0 96 96"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              className="relative w-20 h-20 overflow-visible"
            >
              {/* Sparkles that appear on hover */}
              <path
                d="M78 16L80 21L85 23L80 25L78 30L76 25L71 23L76 21L78 16Z"
                fill="var(--color-primary-light)"
                className="opacity-0 scale-75 origin-[78px_23px] transition-all duration-300 motion-reduce:transition-none group-has-[a:hover]/card:opacity-100 group-has-[a:hover]/card:scale-100"
              />
              <circle
                cx="18"
                cy="26"
                r="2.5"
                fill="var(--color-primary-light)"
                className="opacity-0 scale-75 origin-[18px_26px] transition-all duration-300 delay-75 motion-reduce:transition-none group-has-[a:hover]/card:opacity-80 group-has-[a:hover]/card:scale-100"
              />

              {/* Subtle shadow under character */}
              <ellipse
                cx="48"
                cy="84"
                rx="20"
                ry="4"
                fill="rgba(0,0,0,0.45)"
                className="transition-transform duration-300 origin-[48px_84px] motion-reduce:transition-none group-has-[a:hover]/card:scale-90 group-has-[a:active]/card:scale-105"
              />

              {/* Coin / Ledger Buddy Body */}
              <circle
                cx="48"
                cy="48"
                r="28"
                fill="#1d2026"
                stroke="var(--color-primary-light)"
                strokeWidth="2.5"
              />
              <circle
                cx="48"
                cy="48"
                r="22"
                fill="var(--color-primary-subtle)"
                stroke="var(--color-primary-border)"
                strokeWidth="1.5"
                strokeDasharray="4 3"
              />

              {/* Little waving hand on the right */}
              <path
                d="M74 52C79 50 82 45 80 41"
                stroke="var(--color-primary-light)"
                strokeWidth="2.5"
                strokeLinecap="round"
                className="origin-[74px_52px] transition-transform duration-300 motion-reduce:transition-none group-has-[a:hover]/card:-rotate-12 group-has-[a:active]/card:rotate-6"
              />
              <circle
                cx="80"
                cy="40"
                r="2.5"
                fill="var(--color-primary-light)"
                className="origin-[74px_52px] transition-transform duration-300 motion-reduce:transition-none group-has-[a:hover]/card:-rotate-12 group-has-[a:active]/card:rotate-6"
              />

              {/* Idle eyes (curious) */}
              <g className="transition-opacity duration-200 group-has-[a:hover]/card:opacity-0">
                <circle cx="39" cy="45" r="2.75" fill="#f8fafc" />
                <circle cx="57" cy="45" r="2.75" fill="#f8fafc" />
                <path
                  d="M44 55C46 56.5 50 56.5 52 55"
                  stroke="#94a3b8"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
              </g>

              {/* Hover/Active eyes (happy arcs) */}
              <g className="opacity-0 transition-opacity duration-200 group-has-[a:hover]/card:opacity-100">
                <path
                  d="M35.5 46C36.8 43.2 41.2 43.2 42.5 46"
                  stroke="#f8fafc"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                />
                <path
                  d="M53.5 46C54.8 43.2 59.2 43.2 60.5 46"
                  stroke="#f8fafc"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                />
                <path
                  d="M42 54.5C44.5 58 51.5 58 54 54.5"
                  stroke="var(--color-primary-light)"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                />
              </g>
            </svg>
          </div>
        </div>

        <p className="inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold tracking-wide bg-white/5 border border-white/10 text-slate-300 mb-4">
          404
        </p>

        <h1
          id="not-found-title"
          className="font-heading text-2xl sm:text-3xl font-bold tracking-tight text-slate-100 mb-3"
        >
          {trByLang(lang, "Page not found", "Halaman tidak ditemukan")}
        </h1>

        <p className="text-sm sm:text-[15px] leading-relaxed text-slate-400 mb-7">
          {trByLang(
            lang,
            "The page you're looking for doesn't exist or may have been moved. Your records are safe—head back home to continue tracking.",
            "Halaman yang Anda cari tidak ada atau mungkin telah dipindahkan. Catatan Anda aman—kembali ke beranda untuk melanjutkan pencatatan."
          )}
        </p>

        <Link
          href="/"
          className="inline-flex items-center justify-center gap-2 w-full sm:w-auto px-6 py-3 rounded-xl font-semibold text-sm text-white transition-all duration-200 bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] shadow-[0_8px_20px_-6px_var(--color-primary-glow)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary-light)] focus-visible:ring-offset-2 focus-visible:ring-offset-[#16171b] active:scale-[0.98]"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          {trByLang(lang, "Return to Home", "Kembali ke Beranda")}
        </Link>
      </section>
    </main>
  );
}
