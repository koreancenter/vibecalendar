import React, { useState, useRef, useEffect } from 'react';
import { Globe, Check, Laptop } from 'lucide-react';
import {
  LocalePreferenceMode,
  SUPPORTED_LANGUAGES,
  useLocaleMode,
} from '../../i18n';
import { useLocaleText } from '../../i18n/useLocaleText';
import { TopBarTooltip } from './TopBarTooltip';

export const LanguageSelector: React.FC = () => {
  const { lt } = useLocaleText();
  const { mode, systemLang, setMode } = useLocaleMode();
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const systemLangObj =
    SUPPORTED_LANGUAGES.find((l) => l.code === systemLang) || SUPPORTED_LANGUAGES[0];
  const currentLangObj =
    SUPPORTED_LANGUAGES.find((l) => l.code === mode) || systemLangObj;

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen]);

  const handleSelectMode = (nextMode: LocalePreferenceMode) => {
    setMode(nextMode);
    setIsOpen(false);
  };

  return (
    <div className="relative inline-block" ref={containerRef}>
      <TopBarTooltip label={lt('언어 변경', 'Change Language', '言語を変更')} align="right">
        <button
          type="button"
          onClick={() => setIsOpen((prev) => !prev)}
          aria-label={lt('언어 선택', 'Language', '言語')}
          aria-expanded={isOpen}
          className="h-7 px-2 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] hover:border-white/[0.16] text-neutral-300 hover:text-white flex items-center gap-1.5 transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/30 text-xs font-mono font-medium"
        >
          <Globe className="w-3.5 h-3.5 text-neutral-400" strokeWidth={1.75} />
          <span>{mode === 'auto' ? `AUTO · ${currentLangObj.shortLabel}` : currentLangObj.shortLabel}</span>
        </button>
      </TopBarTooltip>

      {isOpen && (
        <div
          role="menu"
          aria-label={lt('언어 선택', 'Select Language', '言語選択')}
          className="absolute right-0 top-full mt-1.5 z-[100] w-48 rounded-xl bg-[#141720]/95 backdrop-blur-xl border border-white/[0.12] shadow-2xl py-1 text-xs animate-in fade-in zoom-in-95 duration-100"
        >
          <div className="px-3 py-1.5 text-[11px] font-semibold text-neutral-400 border-b border-white/[0.06] uppercase tracking-wider">
            {lt('표시 언어', 'Language', '表示言語')}
          </div>
          <button
            type="button"
            role="menuitem"
            onClick={() => handleSelectMode('auto')}
            className={`w-full px-3 py-2 flex items-center justify-between text-left transition-colors cursor-pointer ${
              mode === 'auto'
                ? 'text-white bg-white/[0.08] font-medium'
                : 'text-neutral-300 hover:text-white hover:bg-white/[0.05]'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              <Laptop className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
              <span className="truncate">
                {lt('시스템 자동', 'System Auto', 'システム自動')} ({systemLangObj.shortLabel})
              </span>
            </div>
            {mode === 'auto' && <Check className="w-3.5 h-3.5 text-indigo-400 shrink-0" />}
          </button>
          <div className="my-0.5 border-t border-white/[0.06]" />
          {SUPPORTED_LANGUAGES.map((lang) => {
            const isSelected = mode === lang.code;
            return (
              <button
                key={lang.code}
                type="button"
                role="menuitem"
                onClick={() => handleSelectMode(lang.code)}
                className={`w-full px-3 py-2 flex items-center justify-between text-left transition-colors cursor-pointer ${
                  isSelected
                    ? 'text-white bg-white/[0.08] font-medium'
                    : 'text-neutral-300 hover:text-white hover:bg-white/[0.05]'
                }`}
              >
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[11px] text-neutral-400 w-4 font-semibold">
                    {lang.shortLabel}
                  </span>
                  <span>{lang.label}</span>
                </div>
                {isSelected && <Check className="w-3.5 h-3.5 text-indigo-400" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
