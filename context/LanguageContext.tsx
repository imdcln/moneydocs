"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AppLanguage,
  DEFAULT_LANGUAGE,
  isValidLanguage,
  LANGUAGE_COOKIE_NAME,
  LANGUAGE_STORAGE_KEY,
  TRANSLATIONS,
  TranslationDict,
  trByLang,
} from "@/lib/i18n";

interface LanguageContextType {
  language: AppLanguage;
  setLanguage: (lang: AppLanguage) => Promise<void>;
  syncLanguageFromServer: (lang: unknown) => void;
  t: TranslationDict;
  tr: (enText: string, idText: string) => string;
}

const LanguageContext = createContext<LanguageContextType>({
  language: DEFAULT_LANGUAGE,
  setLanguage: async () => {},
  syncLanguageFromServer: () => {},
  t: TRANSLATIONS[DEFAULT_LANGUAGE],
  tr: (enText) => enText,
});

function setLanguageCookie(lang: AppLanguage) {
  if (typeof document !== "undefined") {
    document.cookie = `${LANGUAGE_COOKIE_NAME}=${lang}; path=/; max-age=31536000; SameSite=Lax`;
    document.documentElement.lang = lang;
  }
}

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [language, setLanguageState] = useState<AppLanguage>(() => {
    if (typeof window !== "undefined") {
      try {
        const saved = localStorage.getItem(LANGUAGE_STORAGE_KEY);
        if (isValidLanguage(saved)) return saved;
      } catch {}
    }
    return DEFAULT_LANGUAGE;
  });

  useEffect(() => {
    setLanguageCookie(language);
  }, [language]);

  const applyLocalLanguage = useCallback((lang: AppLanguage) => {
    setLanguageState(lang);
    if (typeof window !== "undefined") {
      try {
        localStorage.setItem(LANGUAGE_STORAGE_KEY, lang);
      } catch {}
      setLanguageCookie(lang);
    }
  }, []);

  const syncLanguageFromServer = useCallback(
    (lang: unknown) => {
      if (isValidLanguage(lang)) {
        applyLocalLanguage(lang);
      }
    },
    [applyLocalLanguage]
  );

  const setLanguage = useCallback(
    async (lang: AppLanguage) => {
      if (!isValidLanguage(lang)) return;
      applyLocalLanguage(lang);
      try {
        await fetch("/api/finance/user", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ language: lang }),
        });
      } catch {
        // Local preference is already saved; ignore network errors
      }
      router.refresh();
    },
    [applyLocalLanguage, router]
  );

  const tr = useCallback(
    (enText: string, idText: string) => trByLang(language, enText, idText),
    [language]
  );

  return (
    <LanguageContext.Provider
      value={{
        language,
        setLanguage,
        syncLanguageFromServer,
        t: TRANSLATIONS[language],
        tr,
      }}
    >
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  return useContext(LanguageContext);
}
