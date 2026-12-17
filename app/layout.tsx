import type { Metadata, Viewport } from "next";
import { Inter, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { ThemeProvider } from "@/context/ThemeContext";
import { LanguageProvider } from "@/context/LanguageContext";
import { Analytics } from "@vercel/analytics/next";
import { TranslucentAmbientBg } from "@/components/TranslucentAmbientBg";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
});

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-heading",
  display: "swap",
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#0c0d10",
};

export const metadata: Metadata = {
  title: {
    default: "Money Docs",
    template: "%s | Money Docs",
  },
  description: "Money Docs — Personal finance & debt dashboard",
  icons: {
    icon: "/assets/icons/MoneyDocs_Logomark_Circle.png",
    shortcut: "/assets/icons/MoneyDocs_Logomark_Circle.png",
    apple: "/assets/icons/MoneyDocs_Logomark_Square.png",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark" data-theme-color="green" suppressHydrationWarning>
      <head>
        <link rel="manifest" href="/manifest.json" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
        <meta name="apple-mobile-web-app-title" content="Money Docs" />
        <link rel="apple-touch-icon" href="/assets/icons/MoneyDocs_Logomark_Square.png" />
        <script
          id="dclne-theme-preinit"
          dangerouslySetInnerHTML={{
            __html: `
              (function() {
                try {
                  var saved = localStorage.getItem('dclne_theme_color') || 'green';
                  document.documentElement.setAttribute('data-theme-color', saved);
                  if (localStorage.getItem('dclne_theme_translucent') === 'true') {
                    document.documentElement.setAttribute('data-translucent', 'true');
                  } else {
                    document.documentElement.removeAttribute('data-translucent');
                  }
                  var savedLang = localStorage.getItem('dclne_language');
                  if (savedLang === 'en' || savedLang === 'id') {
                    document.documentElement.lang = savedLang;
                  }
                } catch (e) {}
              })();
            `,
          }}
        />
      </head>
      <body
        className={`${inter.variable} ${plusJakartaSans.variable} font-sans bg-[#0c0d0f] text-slate-100 antialiased min-h-screen selection:bg-[var(--color-primary-subtle)] selection:text-[var(--color-primary-light)]`}
      >
        <TranslucentAmbientBg />
        <ThemeProvider>
          <LanguageProvider>
            {children}
          </LanguageProvider>
        </ThemeProvider>
        <Analytics />
      </body>
    </html>
  );
}
