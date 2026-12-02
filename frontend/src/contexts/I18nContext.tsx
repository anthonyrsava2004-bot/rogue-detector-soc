import { createContext, ReactNode, useCallback, useContext, useEffect, useState } from 'react';
import { Language, Translations, translations } from '../i18n/translations';
import { DeviceStatus, DeviceType, RiskLevel } from '../types';

interface I18nContextValue {
  lang: Language;
  locale: string;
  speechLocale: string;
  t: Translations;
  setLang: (next: Language) => void;
  toggleLang: () => Language;
  formatText: (template: string, params: Record<string, string | number>) => string;
  labelStatus: (status: DeviceStatus) => string;
  labelRisk: (risk: RiskLevel) => string;
  labelType: (type: DeviceType) => string;
  labelEvent: (eventType: string) => string;
}

const STORAGE_KEY = 'rogue_detector_lang';

const I18nContext = createContext<I18nContextValue | null>(null);

function getInitialLang(): Language {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'es' || saved === 'en') {
      return saved;
    }
  } catch {
    // ignore
  }
  return 'es';
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Language>(getInitialLang);
  const t = translations[lang];

  useEffect(() => {
    document.documentElement.lang = lang;
    document.title = translations[lang].pageTitle;
    try {
      localStorage.setItem(STORAGE_KEY, lang);
    } catch {
      // ignore
    }
  }, [lang]);

  const setLang = useCallback((next: Language) => {
    setLangState(next);
  }, []);

  const toggleLang = useCallback((): Language => {
    const next: Language = lang === 'es' ? 'en' : 'es';
    setLangState(next);
    return next;
  }, [lang]);

  const formatText = useCallback(
    (template: string, params: Record<string, string | number>) => {
      return Object.entries(params).reduce(
        (acc, [key, val]) => acc.replace(new RegExp(`\\{${key}\\}`, 'g'), String(val)),
        template
      );
    },
    []
  );

  const labelStatus = useCallback(
    (status: DeviceStatus) => t.enums.status[status] ?? status,
    [t]
  );

  const labelRisk = useCallback(
    (risk: RiskLevel) => t.enums.risk[risk] ?? risk,
    [t]
  );

  const labelType = useCallback(
    (type: DeviceType) => t.enums.type[type] ?? type,
    [t]
  );

  const labelEvent = useCallback(
    (eventType: string) =>
      (t.enums.events as Record<string, string>)[eventType] ?? eventType,
    [t]
  );

  return (
    <I18nContext.Provider
      value={{
        lang,
        locale: lang === 'en' ? 'en-US' : 'es-ES',
        speechLocale: lang === 'en' ? 'en-US' : 'es-ES',
        t,
        setLang,
        toggleLang,
        formatText,
        labelStatus,
        labelRisk,
        labelType,
        labelEvent,
      }}
    >
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    throw new Error('useI18n debe usarse dentro de I18nProvider');
  }
  return ctx;
}
