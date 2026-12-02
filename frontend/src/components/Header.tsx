import { Activity, Languages, Moon, Radar, RefreshCw, ShieldAlert, Sun } from 'lucide-react';
import { useI18n } from '../contexts/I18nContext';
import { useTheme } from '../contexts/ThemeContext';

interface HeaderProps {
  sseConnected: boolean;
  loading: boolean;
  simulating: boolean;
  onRefresh: () => void;
  onSimulateScan: () => void;
  onToggleTheme: () => void;
  onToggleLanguage: () => void;
}

export function Header({
  sseConnected,
  loading,
  simulating,
  onRefresh,
  onSimulateScan,
  onToggleTheme,
  onToggleLanguage,
}: HeaderProps) {
  const { theme } = useTheme();
  const { lang, t } = useI18n();

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/90 backdrop-blur-md transition-colors dark:border-slate-800/80 dark:bg-slate-950/90">
      <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-4 sm:px-6 lg:flex-row lg:items-center lg:justify-between lg:px-8">
        <div className="flex items-start gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-cyan-500/30 bg-cyan-50 text-cyan-600 shadow-sm dark:bg-cyan-500/10 dark:text-cyan-400 dark:shadow-lg dark:shadow-cyan-950/50">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-md border border-amber-500/40 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-amber-700 dark:bg-amber-500/10 dark:text-amber-300">
                {t.header.badgeModule}
              </span>
              <span className="rounded-md border border-cyan-500/40 bg-cyan-50 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-cyan-700 dark:bg-cyan-500/10 dark:text-cyan-300">
                {t.header.badgeIso}
              </span>
            </div>
            <h1 className="mt-1 text-lg font-bold tracking-tight text-slate-900 dark:text-white sm:text-xl">
              {t.header.title}
            </h1>
            <p className="text-xs text-slate-600 dark:text-slate-400">{t.header.subtitle}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium ${
              sseConnected
                ? 'border-emerald-500/35 bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300'
                : 'border-slate-300 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400'
            }`}
          >
            <Activity
              className={`h-3.5 w-3.5 ${
                sseConnected ? 'animate-pulse text-emerald-500 dark:text-emerald-400' : ''
              }`}
            />
            {sseConnected ? t.header.streamActive : t.header.streamReconnecting}
          </div>

          {/* Botón bilingüe ES / EN */}
          <button
            type="button"
            onClick={onToggleLanguage}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-800 transition hover:border-cyan-500/50 hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-cyan-500/50 dark:hover:bg-slate-800"
            title={t.header.langToggleTitle}
          >
            <Languages className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-400" />
            <span className={lang === 'es' ? 'font-bold text-cyan-700 dark:text-cyan-300' : 'opacity-60'}>
              ES
            </span>
            <span className="opacity-40">/</span>
            <span className={lang === 'en' ? 'font-bold text-cyan-700 dark:text-cyan-300' : 'opacity-60'}>
              EN
            </span>
          </button>

          {/* Botón fondo claro / oscuro */}
          <button
            type="button"
            onClick={onToggleTheme}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-800 transition hover:border-amber-500/50 hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-amber-500/50 dark:hover:bg-slate-800"
            title={t.header.themeToggleTitle}
          >
            {theme === 'dark' ? (
              <>
                <Sun className="h-3.5 w-3.5 text-amber-400" />
                <span>{t.header.themeToLight}</span>
              </>
            ) : (
              <>
                <Moon className="h-3.5 w-3.5 text-indigo-600" />
                <span>{t.header.themeToDark}</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onSimulateScan}
            disabled={simulating}
            className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-50 px-3 py-2 text-xs font-semibold text-cyan-800 transition hover:bg-cyan-100 disabled:opacity-50 dark:bg-cyan-500/15 dark:text-cyan-200 dark:hover:bg-cyan-500/25"
            title={t.header.injectTooltip}
          >
            <Radar className={`h-3.5 w-3.5 ${simulating ? 'animate-spin' : ''}`} />
            {simulating ? t.header.injecting : t.header.injectMock}
          </button>

          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-slate-600 dark:hover:bg-slate-800"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            {t.header.sync}
          </button>
        </div>
      </div>
    </header>
  );
}
