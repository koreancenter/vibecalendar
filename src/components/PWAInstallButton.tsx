import React, { useState } from 'react';
import { Download, Smartphone, WifiOff, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { useLocaleText } from '../i18n/useLocaleText';

interface PWAInstallButtonProps {
  variant?: 'toolbar' | 'menu';
  onInstalled?: () => void;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'toolbar',
  onInstalled,
}) => {
  const { lt } = useLocaleText();
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled || (!isInstallable && !isIOS)) {
    return null;
  }

  const handleTrigger = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (accepted) {
        onInstalled?.();
      }
      return;
    }
    if (isIOS) {
      setShowIOSGuide(true);
    }
  };

  return (
    <>
      {variant === 'menu' ? (
        <button
          type="button"
          onClick={handleTrigger}
          className="w-full flex items-center justify-between gap-2.5 px-3 py-2 rounded-md text-xs text-neutral-200 hover:bg-white/[0.06] transition-colors whitespace-nowrap"
        >
          <span className="flex items-center gap-2 min-w-0">
            <Download className="w-3.5 h-3.5 text-sky-400 shrink-0" />
            <span className="truncate">{lt('현장 오프라인 앱 설치', 'Install Offline App', 'オフラインアプリをインストール')}</span>
          </span>
          <span className="text-[11px] text-neutral-500 font-mono shrink-0">PWA</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={handleTrigger}
          title={lt(
            '홈 화면 또는 데스크톱 앱으로 설치하여 오프라인에서도 런시트를 열람합니다',
            'Install to Home Screen or Desktop to access runsheets offline',
            'ホーム画面やデスクトップにインストールしてオフラインでも利用できます'
          )}
          className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-md border border-white/[0.08] bg-white/[0.03] hover:bg-white/[0.07] text-[11px] font-medium text-neutral-200 transition-colors whitespace-nowrap shrink-0"
        >
          <Download className="w-3.5 h-3.5 text-sky-400 shrink-0" />
          <span>{lt('앱 설치', 'Install App', 'アプリ導入')}</span>
        </button>
      )}

      {showIOSGuide && (
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center bg-black/70 backdrop-blur-xs p-4"
          onClick={() => setShowIOSGuide(false)}
        >
          <div
            className="w-full max-w-sm rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 text-[var(--text-primary)] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Smartphone className="w-4 h-4 text-sky-400 shrink-0" />
                <h3 className="text-sm font-semibold text-neutral-100">
                  {lt('iPhone · iPad 홈 화면에 설치', 'Install on iPhone · iPad Home Screen', 'iPhone・iPad ホーム画面に追加')}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                aria-label={lt('설치 안내 닫기', 'Close install guide', '案内を閉じる')}
                className="h-8 w-8 sm:h-7 sm:w-7 rounded-md flex items-center justify-center text-neutral-400 hover:text-neutral-200 hover:bg-white/[0.06] transition-colors cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <ol className="mt-3.5 space-y-2 text-xs text-neutral-300 leading-relaxed list-decimal list-inside">
              <li>{lt('Safari 하단 또는 상단 도구 모음에서 공유 버튼을 탭합니다.', 'Tap the Share button in the Safari toolbar.', 'Safariのツールバーにある共有ボタンをタップします。')}</li>
              <li>{lt('메뉴를 내려 홈 화면에 추가를 선택합니다.', 'Scroll down and select "Add to Home Screen".', 'メニューから「ホーム画面に追加」を選択します。')}</li>
              <li>{lt('오른쪽 상단 추가를 탭하면 현장 오프라인 모드에서도 바로 실행됩니다.', 'Tap "Add" in the top right to launch anytime, even offline.', '右上の「追加」をタップするとオフラインでも起動できます。')}</li>
            </ol>
            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="mt-4 w-full py-2 px-4 rounded-lg bg-white/[0.08] hover:bg-white/[0.12] text-xs font-medium text-neutral-100 transition-colors whitespace-nowrap"
            >
              {lt('확인', 'OK', '確認')}
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineStatusBanner: React.FC = () => {
  const { lt } = useLocaleText();
  const isOnline = useOnlineStatus();

  if (isOnline) {
    return null;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-[calc(4.5rem+env(safe-area-inset-bottom))] md:bottom-4 left-4 max-w-[calc(100vw-2rem)] z-[95] flex items-center gap-2 rounded-lg border border-amber-400/30 bg-[var(--bg-surface)]/95 px-3 py-2 text-xs text-amber-400 shadow-lg backdrop-blur-xs"
    >
      <WifiOff className="w-3.5 h-3.5 text-amber-400 shrink-0" />
      <span className="whitespace-nowrap">
        {lt(
          '오프라인 현장 모드 · 로컬 금고 및 캐시 데이터로 동작 중',
          'Offline Field Mode · Running on local vault & cached data',
          'オフライン現場モード · ローカル金庫とキャッシュデータで動作中'
        )}
      </span>
    </div>
  );
};
