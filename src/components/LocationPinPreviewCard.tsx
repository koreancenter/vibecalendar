import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  Loader2,
  MapPin,
  Pencil,
  Phone,
  PhoneCall,
  Plus,
  Search,
  Smartphone,
} from 'lucide-react';
import { CalendarEventItem } from '../types';
import {
  buildGoogleMapsPinUrl,
  buildKakaoMapUrl,
  buildNaverMapUrl,
  cleanTelHref,
  formatCombinedLocation,
  formatPhoneDisplay,
  hasValidCoordinates,
  isInternalOrVirtualLocation,
} from '../shared/locationUtils';
import { useLocaleText } from '../i18n/useLocaleText';

interface LocationPinPreviewCardProps {
  event: CalendarEventItem;
  accentHex?: string;
  accentDotClass: string;
  compact?: boolean;
  isAutoResolving?: boolean;
  autoResolveNotice?: string | null;
  onEdit?: () => void;
  onAutoResolve?: () => void;
}

export const LocationPinPreviewCard: React.FC<LocationPinPreviewCardProps> = ({
  event,
  accentDotClass,
  isAutoResolving = false,
  autoResolveNotice = null,
  onEdit,
  onAutoResolve,
}) => {
  const { lt } = useLocaleText();
  const exactCoords = hasValidCoordinates(event.locationLat, event.locationLng);

  const [isAddressCopied, setIsAddressCopied] = useState(false);
  const [copiedPhoneType, setCopiedPhoneType] = useState<'landline' | 'mobile' | null>(null);

  useEffect(() => {
    setIsAddressCopied(false);
    setCopiedPhoneType(null);
  }, [
    event.id,
    event.location,
    event.locationAddress,
    event.locationLat,
    event.locationLng,
    event.locationPhone,
    event.locationMobilePhone,
  ]);

  const googleMapsUrl = useMemo(
    () =>
      buildGoogleMapsPinUrl({
        location: event.location,
        locationAddress: event.locationAddress,
        locationLat: event.locationLat,
        locationLng: event.locationLng,
        isSample: event.isSample,
      }),
    [event.location, event.locationAddress, event.locationLat, event.locationLng, event.isSample]
  );

  const naverMapUrl = useMemo(
    () =>
      buildNaverMapUrl({
        location: event.location,
        locationAddress: event.locationAddress,
        locationLat: event.locationLat,
        locationLng: event.locationLng,
      }),
    [event.location, event.locationAddress, event.locationLat, event.locationLng]
  );

  const kakaoMapUrl = useMemo(
    () =>
      buildKakaoMapUrl({
        location: event.location,
        locationAddress: event.locationAddress,
        locationLat: event.locationLat,
        locationLng: event.locationLng,
      }),
    [event.location, event.locationAddress, event.locationLat, event.locationLng]
  );

  const canSuggestAutoResolve =
    Boolean(onAutoResolve) &&
    !event.isSample &&
    Boolean(event.location || event.locationAddress) &&
    !isInternalOrVirtualLocation(event.location || event.locationAddress) &&
    (!event.locationAddress || !exactCoords);

  const handleCopyAddress = async () => {
    const targetText =
      event.locationAddress?.trim() ||
      formatCombinedLocation(event.location, event.locationAddress, ' — ');
    if (!targetText) return;
    try {
      await navigator.clipboard.writeText(targetText);
      setIsAddressCopied(true);
      window.setTimeout(() => {
        setIsAddressCopied(false);
      }, 1600);
    } catch {
      // ignore clipboard restrictions
    }
  };

  const handleCopyPhone = async (num: string, type: 'landline' | 'mobile') => {
    const clean = num.trim();
    if (!clean) return;
    try {
      await navigator.clipboard.writeText(clean);
      setCopiedPhoneType(type);
      window.setTimeout(() => {
        setCopiedPhoneType((prev) => (prev === type ? null : prev));
      }, 1600);
    } catch {
      // ignore clipboard restrictions
    }
  };

  return (
    <section
      aria-label={lt('장소 외부 지도 링크 및 상세 명세', 'External map links and venue details', '外部地図リンクと会場詳細')}
      className="space-y-3"
    >
      {/* 상단 섹션 헤더 & 편집/자동보완 액션 */}
      <div className="flex items-center justify-between gap-2 select-none">
        <div className="flex items-center gap-1.5 min-w-0">
          <MapPin className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
          <span className="text-xs font-medium text-neutral-300 truncate">
            {lt('장소 위치 및 상세 명세', 'Location & Venue Details', '場所と会場詳細')}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {canSuggestAutoResolve && (
            <button
              type="button"
              onClick={onAutoResolve}
              disabled={isAutoResolving}
              className="h-6 px-2 rounded-md text-[11px] text-neutral-300 hover:text-white hover:bg-white/[0.06] disabled:opacity-50 inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              title={lt(
                '검색을 통해 정확한 도로명 주소와 WGS84 위경도를 자동 보완합니다',
                'Look up street address and WGS84 coordinates automatically',
                '検索により正確な住所とWGS84座標を自動補完します'
              )}
            >
              {isAutoResolving ? (
                <Loader2 className="w-3 h-3 animate-spin shrink-0" />
              ) : (
                <Search className="w-3 h-3 shrink-0" />
              )}
              <span>{isAutoResolving ? lt('탐색 중', 'Searching', '検索中') : lt('주소·좌표 탐색', 'Lookup Address', '住所・座標検索')}</span>
            </button>
          )}

          {onEdit && (
            <button
              type="button"
              onClick={onEdit}
              className="h-6 px-2 rounded-md text-[11px] text-neutral-300 hover:text-white hover:bg-white/[0.06] inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              title={lt('장소명 · 상세 주소 · 위경도 직접 편집', 'Edit venue, address & coordinates', '場所名・住所・座標を編集')}
            >
              <Pencil className="w-3 h-3 shrink-0" />
              <span>{lt('편집', 'Edit', '編集')}</span>
            </button>
          )}
        </div>
      </div>

      {/* 외부 지도 바로가기 링크 (카카오맵 · 네이버 지도 · Google 지도) */}
      <div className="flex flex-wrap items-center gap-2 select-none">
        <a
          href={kakaoMapUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="h-8 px-3 rounded-lg bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] border border-[var(--border-subtle)] hover:border-amber-400/40 text-xs font-medium text-amber-400 hover:text-amber-300 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
          title={lt('카카오맵에서 해당 위치 열기', 'Open in KakaoMap', 'KakaoMapで開く')}
        >
          <span>{lt('카카오맵', 'KakaoMap', 'KakaoMap')}</span>
          <ExternalLink className="w-3 h-3 text-amber-400/80 shrink-0" />
        </a>
        <a
          href={naverMapUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="h-8 px-3 rounded-lg bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] border border-[var(--border-subtle)] hover:border-emerald-500/40 text-xs font-medium text-emerald-400 hover:text-emerald-300 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
          title={lt('네이버 지도에서 해당 위치 열기', 'Open in Naver Map', 'Naverマップで開く')}
        >
          <span>{lt('네이버 지도', 'Naver Map', 'Naver Map')}</span>
          <ExternalLink className="w-3 h-3 text-emerald-400/80 shrink-0" />
        </a>
        <a
          href={googleMapsUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="h-8 px-3 rounded-lg bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] text-xs font-medium text-[var(--text-primary)] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
          title={lt('Google 지도에서 해당 위치 열기', 'Open in Google Maps', 'Googleマップで開く')}
        >
          <span>{lt('Google 지도', 'Google Maps', 'Googleマップ')}</span>
          <ExternalLink className="w-3 h-3 text-[var(--text-secondary)] shrink-0" />
        </a>
      </div>

      {/* 자동 보완 안내 배너 (발생 시) */}
      {autoResolveNotice && (
        <div className="py-1.5 text-[11px] text-neutral-400">
          {autoResolveNotice}
        </div>
      )}

      {/* 하단 에디토리얼 헤어라인 명세 리스트 (박스 제거 · 1px 수평 헤어라인 구분) */}
      <div className="divide-y divide-white/[0.06] select-text">
        {/* 1. 공식 장소명 */}
        <div className="py-2.5 flex items-start justify-between gap-4">
          <span className="text-[11px] font-medium text-neutral-300 shrink-0 pt-0.5">
            {lt('공식 장소명', 'Venue Name', '会場名')}
          </span>
          <div className="flex items-center gap-1.5 min-w-0 text-right">
            <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${accentDotClass}`} />
            <p className="text-sm font-medium text-[var(--text-primary)] leading-snug break-keep">
              {event.location || lt('장소명 미기재', 'Venue unspecified', '場所未設定')}
            </p>
          </div>
        </div>

        {/* 2. 상세 주소 */}
        <div className="py-2.5 space-y-1">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium text-neutral-300">
              {lt('상세 주소', 'Street Address', '住所')}
            </span>

            {(event.locationAddress || event.location) && (
              <button
                type="button"
                onClick={handleCopyAddress}
                className="text-[11px] text-neutral-300 hover:text-white inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap shrink-0 select-none"
                title={lt('상세 주소 복사', 'Copy address', '住所をコピー')}
              >
                {isAddressCopied ? (
                  <Check className="w-3 h-3 text-emerald-400 shrink-0" />
                ) : (
                  <Copy className="w-3 h-3 shrink-0" />
                )}
                <span>{isAddressCopied ? lt('복사됨', 'Copied', 'コピー済み') : lt('주소 복사', 'Copy Address', '住所をコピー')}</span>
              </button>
            )}
          </div>

          {event.locationAddress ? (
            <p className="text-xs text-neutral-100 leading-relaxed break-keep">
              {event.locationAddress}
            </p>
          ) : (
            <p className="text-xs text-neutral-400 leading-relaxed">
              {lt('상세 도로명·지번 주소 미입력', 'No street address entered', '詳細住所未入力')}
            </p>
          )}
        </div>

        {/* 3. 현장 연락처 (대표 유선 · 담당자 모바일) */}
        <div className="py-2.5">
          {event.locationPhone || event.locationMobilePhone ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-medium text-neutral-300">
                  {lt('현장 연락처', 'On-site Contact', '現地連絡先')}
                </span>
                {onEdit && (
                  <button
                    type="button"
                    onClick={onEdit}
                    className="text-[11px] text-neutral-300 hover:text-white inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap shrink-0 select-none"
                    title={lt('전화번호 및 위치 편집', 'Edit contact & location', '電話番号・場所を編集')}
                  >
                    <Pencil className="w-2.5 h-2.5 shrink-0" />
                    <span>{lt('연락처 관리', 'Edit Contacts', '連絡先管理')}</span>
                  </button>
                )}
              </div>

              <div className="divide-y divide-white/[0.04]">
                {event.locationPhone && (
                  <div className="py-1.5 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2 min-w-0">
                      <Phone className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                      <span className="text-[11px] text-neutral-300 shrink-0">
                        {lt('대표 유선', 'Main Phone', '代表電話')}
                      </span>
                      <span className="text-xs font-medium font-mono tabular-nums text-white truncate">
                        {formatPhoneDisplay(event.locationPhone)}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 select-none">
                      <a
                        href={`tel:${cleanTelHref(event.locationPhone)}`}
                        className="text-[11px] font-medium text-sky-300 hover:text-sky-200 inline-flex items-center gap-1 transition-colors whitespace-nowrap cursor-pointer"
                        title={lt('대표 유선 전화 걸기', 'Call main number', '代表電話に発信')}
                      >
                        <PhoneCall className="w-3 h-3 shrink-0" />
                        <span>{lt('통화', 'Call', '発信')}</span>
                      </a>
                      <button
                        type="button"
                        onClick={() => handleCopyPhone(event.locationPhone!, 'landline')}
                        className="min-h-8 min-w-8 sm:min-h-0 sm:min-w-0 p-2 sm:p-1 inline-flex items-center justify-center text-neutral-300 hover:text-white transition-colors cursor-pointer shrink-0"
                        title={lt('대표 유선 번호 복사', 'Copy main number', '代表番号をコピー')}
                      >
                        {copiedPhoneType === 'landline' ? (
                          <Check className="w-3 h-3 text-emerald-400" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                      </button>
                    </div>
                  </div>
                )}

                {event.locationMobilePhone && (
                  <div className="py-1.5 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2 min-w-0">
                      <Smartphone className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      <span className="text-[11px] text-neutral-300 shrink-0">
                        {lt('담당자 모바일', 'Mobile', '担当者携帯')}
                      </span>
                      <span className="text-xs font-medium font-mono tabular-nums text-white truncate">
                        {formatPhoneDisplay(event.locationMobilePhone)}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 select-none">
                      <a
                        href={`tel:${cleanTelHref(event.locationMobilePhone)}`}
                        className="text-[11px] font-medium text-emerald-300 hover:text-emerald-200 inline-flex items-center gap-1 transition-colors whitespace-nowrap cursor-pointer"
                        title={lt('담당자 휴대전화 걸기', 'Call mobile number', '携帯番号に発信')}
                      >
                        <PhoneCall className="w-3 h-3 shrink-0" />
                        <span>{lt('통화', 'Call', '発信')}</span>
                      </a>
                      <button
                        type="button"
                        onClick={() => handleCopyPhone(event.locationMobilePhone!, 'mobile')}
                        className="min-h-8 min-w-8 sm:min-h-0 sm:min-w-0 p-2 sm:p-1 inline-flex items-center justify-center text-neutral-300 hover:text-white transition-colors cursor-pointer shrink-0"
                        title={lt('휴대전화 번호 복사', 'Copy mobile number', '携帯番号をコピー')}
                      >
                        {copiedPhoneType === 'mobile' ? (
                          <Check className="w-3 h-3 text-emerald-400" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-2 text-xs select-none">
              <span className="text-[11px] text-neutral-400">
                {lt('등록된 유선·담당자 연락처 없음', 'No contact numbers saved', '連絡先番号が登録されていません')}
              </span>
              {onEdit && (
                <button
                  type="button"
                  onClick={onEdit}
                  className="text-[11px] font-medium text-neutral-200 hover:text-white cursor-pointer inline-flex items-center gap-1 transition-colors whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3 h-3" />
                  <span>{lt('연락처 등록', 'Add Contact', '連絡先を追加')}</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
