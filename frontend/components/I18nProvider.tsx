'use client';
import React, { createContext, useContext, useState } from 'react';
import { getDictionary, LANGUAGE_COOKIE, type Dictionary, type Lang } from '@/lib/i18n';

interface I18nCtx {
  lang: Lang;
  t: Dictionary;
  setLang: (lang: Lang) => void;
}

const I18nContext = createContext<I18nCtx>({
  lang: 'en',
  t: getDictionary('en'),
  setLang: () => {},
});

export function I18nProvider({
  initialLang = 'en',
  children,
}: {
  initialLang?: Lang;
  children: React.ReactNode;
}) {
  const [lang, setLangState] = useState<Lang>(initialLang);

  const setLang = (next: Lang) => {
    setLangState(next);
    document.cookie = `${LANGUAGE_COOKIE}=${next}; path=/; max-age=31536000; SameSite=Lax`;
  };

  return (
    <I18nContext.Provider value={{ lang, t: getDictionary(lang), setLang }}>
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n() {
  return useContext(I18nContext);
}

export function LanguageToggle() {
  const { lang, setLang } = useI18n();
  return (
    <button
      type="button"
      onClick={() => setLang(lang === 'en' ? 'es' : 'en')}
      className="rounded-lg border border-border-subtle bg-surface-muted px-2.5 py-1.5 text-xs font-semibold text-foreground hover:bg-brand-soft"
      title="Switch Language (EN / ES)"
    >
      {lang.toUpperCase()}
    </button>
  );
}
