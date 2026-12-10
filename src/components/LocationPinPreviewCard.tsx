import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Crosshair,
  ExternalLink,
  Loader2,
  MapPin,
  Minus,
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
  inferRegionalMapAnchor,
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

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function seededUnit(seed: number, step: number): number {
  let x = (seed + Math.imul(step + 1, 0x9e3779b9)) >>> 0;
  x ^= x >>> 16;
  x = Math.imul(x, 0x85ebca6b) >>> 0;
  x ^= x >>> 13;
  x = Math.imul(x, 0xc2b2ae35) >>> 0;
  x ^= x >>> 16;
  return (x >>> 0) / 4294967295;
}

const ZOOM_SCALE_METERS: Record<number, string> = {
  14: '400m',
  15: '200m',
  16: '100m',
  17: '50m',
  18: '25m',
};

export const LocationPinPreviewCard: React.FC<LocationPinPreviewCardProps> = ({
  event,
  accentHex = '#60a5fa',
  accentDotClass,
  compact = false,
  isAutoResolving = false,
  autoResolveNotice = null,
  onEdit,
  onAutoResolve,
}) => {
  const { lt, lang } = useLocaleText();
  const exactCoords = hasValidCoordinates(event.locationLat, event.locationLng);
  const regionalAnchor = useMemo(
    () => inferRegionalMapAnchor(event.location, event.locationAddress, lang),
    [event.location, event.locationAddress, lang]
  );

  const displayLat = exactCoords ? event.locationLat! : regionalAnchor.lat;
  const displayLng = exactCoords ? event.locationLng! : regionalAnchor.lng;

  const [zoom, setZoom] = useState<number>(16);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const dragStartRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(
    null
  );

  const [isAddressCopied, setIsAddressCopied] = useState(false);
  const [copiedPhoneType, setCopiedPhoneType] = useState<'landline' | 'mobile' | null>(null);

  useEffect(() => {
    setZoom(16);
    setPan({ x: 0, y: 0 });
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

  const mapGeometry = useMemo(() => {
    const seedStr = `${displayLat.toFixed(5)}:${displayLng.toFixed(5)}:${event.location || ''}:${event.locationAddress || ''}`;
    const seed = hashSeed(seedStr);

    const mainAngleDeg = (seededUnit(seed, 1) - 0.5) * 28;
    const crossAngleDeg = mainAngleDeg + 90 + (seededUnit(seed, 2) - 0.5) * 10;
    const hasWaterway = seededUnit(seed, 3) > 0.42;
    const waterOffsetY = seededUnit(seed, 4) > 0.5 ? -96 : 102;
    const waterCurve = (seededUnit(seed, 5) - 0.5) * 44;

    const blocks: Array<{
      x: number;
      y: number;
      w: number;
      h: number;
      isPark?: boolean;
      isAnchorBlock?: boolean;
    }> = [
      // 핀 직하단 메인 건축 블록
      { x: 294, y: 138, w: 52, h: 42, isAnchorBlock: true },
    ];

    const gridOffsetsX = [-210, -135, -66, 66, 138, 212];
    const gridOffsetsY = [-102, -52, 54, 104];

    let idx = 10;
    for (const gx of gridOffsetsX) {
      for (const gy of gridOffsetsY) {
        idx += 1;
        const w = 42 + Math.round(seededUnit(seed, idx) * 28);
        const h = 26 + Math.round(seededUnit(seed, idx + 30) * 18);
        const jitterX = Math.round((seededUnit(seed, idx + 60) - 0.5) * 12);
        const jitterY = Math.round((seededUnit(seed, idx + 90) - 0.5) * 10);
        const isPark = seededUnit(seed, idx + 120) > 0.83;
        blocks.push({
          x: 320 + gx - w / 2 + jitterX,
          y: 160 + gy - h / 2 + jitterY,
          w,
          h,
          isPark,
        });
      }
    }

    return {
      mainAngleDeg,
      crossAngleDeg,
      hasWaterway,
      waterOffsetY,
      waterCurve,
      blocks,
    };
  }, [displayLat, displayLng, event.location, event.locationAddress]);

  const zoomScaleFactor = useMemo(() => Math.pow(1.24, zoom - 16), [zoom]);
  const isOffsetFromCenter = zoom !== 16 || Math.abs(pan.x) > 2 || Math.abs(pan.y) > 2;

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

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button, a')) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDragging(true);
    dragStartRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: pan.x,
      origY: pan.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStartRef.current) return;
    const dx = e.clientX - dragStartRef.current.startX;
    const dy = e.clientY - dragStartRef.current.startY;
    const nextX = Math.max(-110, Math.min(110, dragStartRef.current.origX + dx));
    const nextY = Math.max(-75, Math.min(75, dragStartRef.current.origY + dy));
    setPan({ x: nextX, y: nextY });
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragStartRef.current) {
      dragStartRef.current = null;
      setIsDragging(false);
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    }
  };

  const handleResetView = () => {
    setZoom(16);
    setPan({ x: 0, y: 0 });
  };

  return (
    <section
      aria-label={lt('장소 위치 미리보기 및 좌표 정보', 'Location preview and coordinates', '場所プレビューと座標情報')}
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

      {/* 구글 지도 스타일 다크 카토그래피 핀 미리보기 뷰포트 */}
      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className={`relative w-full ${
          compact ? 'h-36' : 'h-44 sm:h-48'
        } rounded-lg bg-[var(--bg-canvas)] overflow-hidden select-none border border-[var(--border-subtle)] ${
          isDragging ? 'cursor-grabbing' : 'cursor-grab'
        }`}
      >
        {/* 패닝 · 줌 변환 레이어 (compositor transform 전용) */}
        <div
          style={{
            transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoomScaleFactor})`,
            transformOrigin: '50% 50%',
          }}
          className={`w-full h-full ${
            isDragging ? '' : 'transition-transform duration-150 ease-out'
          }`}
        >
          <svg
            viewBox="0 0 640 320"
            preserveAspectRatio="xMidYMid slice"
            className="w-full h-full block"
            aria-hidden="true"
          >
            {/* 베이스 지형 */}
            <rect x="-120" y="-120" width="880" height="560" fill="#0c1018" />

            {/* 수변 / 하천 지형 (시드 기반) */}
            {mapGeometry.hasWaterway && (
              <path
                d={`M -100 ${160 + mapGeometry.waterOffsetY} Q 210 ${
                  160 + mapGeometry.waterOffsetY + mapGeometry.waterCurve
                } 740 ${160 + mapGeometry.waterOffsetY - mapGeometry.waterCurve * 0.7}`}
                fill="none"
                stroke="#0a1929"
                strokeWidth="34"
                strokeLinecap="round"
              />
            )}

            {/* 도시 블록 · 녹지 · 간선/보조 도로망 그룹 */}
            <g transform={`rotate(${mapGeometry.mainAngleDeg} 320 160)`}>
              {/* 미세 경위도 격자 */}
              {[-240, -160, -80, 0, 80, 160, 240].map((offset) => (
                <line
                  key={`gx-${offset}`}
                  x1={320 + offset}
                  y1={-120}
                  x2={320 + offset}
                  y2={440}
                  stroke="rgba(148, 163, 184, 0.045)"
                  strokeWidth="1"
                />
              ))}
              {[-140, -70, 0, 70, 140].map((offset) => (
                <line
                  key={`gy-${offset}`}
                  x1={-120}
                  y1={160 + offset}
                  x2={760}
                  y2={160 + offset}
                  stroke="rgba(148, 163, 184, 0.045)"
                  strokeWidth="1"
                />
              ))}

              {/* 건축 필지 & 공원 블록 */}
              {mapGeometry.blocks.map((b, i) => (
                <rect
                  key={`blk-${i}`}
                  x={b.x}
                  y={b.y}
                  width={b.w}
                  height={b.h}
                  rx={b.isAnchorBlock ? 5 : 3}
                  fill={
                    b.isPark
                      ? '#0f1d19'
                      : b.isAnchorBlock
                      ? '#192131'
                      : '#121824'
                  }
                  stroke={
                    b.isPark
                      ? 'rgba(52, 211, 153, 0.10)'
                      : b.isAnchorBlock
                      ? accentHex
                      : 'rgba(255, 255, 255, 0.035)'
                  }
                  strokeOpacity={b.isAnchorBlock ? 0.45 : 1}
                  strokeWidth={b.isAnchorBlock ? 1.2 : 0.8}
                />
              ))}

              {/* 로컬 이면도로 */}
              {[-172, -100, -34, 34, 102, 174].map((xOff) => (
                <line
                  key={`rd-v-${xOff}`}
                  x1={320 + xOff}
                  y1={-120}
                  x2={320 + xOff}
                  y2={440}
                  stroke="#1a2232"
                  strokeWidth="4.5"
                />
              ))}
              {[-78, 78].map((yOff) => (
                <line
                  key={`rd-h-${yOff}`}
                  x1={-120}
                  y1={160 + yOff}
                  x2={760}
                  y2={160 + yOff}
                  stroke="#1c2536"
                  strokeWidth="5.5"
                />
              ))}

              {/* 주간선 도로 (수평 & 수직 교차) */}
              <line
                x1={-120}
                y1={160 - 24}
                x2={760}
                y2={160 - 24}
                stroke="#29354d"
                strokeWidth="9.5"
              />
              <line
                x1={-120}
                y1={160 - 24}
                x2={760}
                y2={160 - 24}
                stroke="rgba(255,255,255,0.08)"
                strokeWidth="0.9"
                strokeDasharray="6 6"
              />

              <line
                x1={320 - 34}
                y1={-120}
                x2={320 - 34}
                y2={440}
                stroke="#253047"
                strokeWidth="8"
              />
            </g>

            {/* 대각 보조 간선도로 */}
            <g transform={`rotate(${mapGeometry.crossAngleDeg} 320 160)`}>
              <line
                x1={-120}
                y1={232}
                x2={760}
                y2={232}
                stroke="#222c40"
                strokeWidth="6.5"
              />
            </g>

            {/* 중심 핀 반경 가이드 서클 */}
            <circle
              cx="320"
              cy="160"
              r="38"
              fill={accentHex}
              fillOpacity="0.06"
              stroke={accentHex}
              strokeOpacity="0.24"
              strokeWidth="1"
            />
            <circle
              cx="320"
              cy="160"
              r="14"
              fill={accentHex}
              fillOpacity="0.11"
            />

            {/* 핀 접지 그림자 */}
            <ellipse cx="320" cy="163" rx="8.5" ry="3.2" fill="rgba(0, 0, 0, 0.62)" />

            {/* 구글 지도 스타일 조각 티어드롭 핀 마커 */}
            <g transform="translate(320, 160)">
              <path
                d="M 0 0 C -2 -7 -13 -16.5 -13 -25.5 C -13 -32.9 -7.2 -38.8 0 -38.8 C 7.2 -38.8 13 -32.9 13 -25.5 C 13 -16.5 2 -7 0 0 Z"
                fill="#e5484d"
                stroke="#ffffff"
                strokeOpacity="0.88"
                strokeWidth="1.4"
              />
              <circle cx="0" cy="-25.8" r="4.8" fill="#4c0d11" />
              <circle cx="0" cy="-25.8" r="2.3" fill="#ffffff" fillOpacity="0.92" />
            </g>
          </svg>
        </div>

        {/* 상단 비네팅 스크림 (외부 지도 링크 시인성 확보) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-12 bg-gradient-to-b from-black/50 to-transparent"
        />

        {/* 우측 상단: 외부 네이버 지도 / 카카오맵 / Google 지도 링크 (좌측 콜아웃 제거로 겹침 완전 해소) */}
        <div className="absolute top-2.5 right-2.5 flex items-center gap-1.5 z-10 flex-wrap justify-end">
          <a
            href={naverMapUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="h-7 px-2.5 rounded-md bg-[var(--bg-surface)]/90 backdrop-blur-xs hover:bg-[var(--bg-elevated)] border border-[var(--border-strong)] hover:border-emerald-500/40 text-[11px] font-medium text-emerald-400 hover:text-emerald-300 inline-flex items-center gap-1 shadow-md transition-colors whitespace-nowrap shrink-0"
            title={lt('네이버 지도에서 해당 위치 열기', 'Open in Naver Map', 'Naverマップで開く')}
          >
            <span>{lt('네이버 지도', 'Naver Map', 'Naver Map')}</span>
            <ExternalLink className="w-2.5 h-2.5 text-emerald-400/80 shrink-0" />
          </a>
          <a
            href={kakaoMapUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="h-7 px-2.5 rounded-md bg-[var(--bg-surface)]/90 backdrop-blur-xs hover:bg-[var(--bg-elevated)] border border-[var(--border-strong)] hover:border-amber-400/40 text-[11px] font-medium text-amber-400 hover:text-amber-300 inline-flex items-center gap-1 shadow-md transition-colors whitespace-nowrap shrink-0"
            title={lt('카카오맵에서 해당 위치 열기', 'Open in KakaoMap', 'KakaoMapで開く')}
          >
            <span>{lt('카카오맵', 'KakaoMap', 'KakaoMap')}</span>
            <ExternalLink className="w-2.5 h-2.5 text-amber-400/80 shrink-0" />
          </a>
          <a
            href={googleMapsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="h-7 px-2.5 rounded-md bg-[var(--bg-surface)]/90 backdrop-blur-xs hover:bg-[var(--bg-elevated)] border border-[var(--border-strong)] hover:border-[var(--border-strong)] text-[11px] font-medium text-[var(--text-primary)] inline-flex items-center gap-1 shadow-md transition-colors whitespace-nowrap shrink-0"
            title={lt('Google 지도에서 해당 위치 열기', 'Open in Google Maps', 'Googleマップで開く')}
          >
            <span>{lt('Google 지도', 'Google Maps', 'Googleマップ')}</span>
            <ExternalLink className="w-2.5 h-2.5 text-[var(--text-secondary)] shrink-0" />
          </a>
        </div>

        {/* 좌측 하단: 축척(Scale) & 지역 앵커 표시 */}
        <div className="pointer-events-none absolute bottom-2.5 left-2.5 px-2 py-1 rounded-md bg-[var(--bg-surface)]/90 border border-[var(--border-subtle)] flex items-center gap-2">
          <span className="text-[11px] font-mono tabular-nums text-[var(--text-secondary)]">
            {ZOOM_SCALE_METERS[zoom] || '100m'}
          </span>
          <div className="w-10 h-1.5 border-b border-l border-r border-[var(--text-muted)]" />
          <span className="text-[11px] font-mono tabular-nums text-[var(--text-muted)]">
            Z{zoom}
          </span>
          {regionalAnchor.regionLabel && !exactCoords && (
            <span className="text-[11px] text-[var(--text-secondary)] border-l border-[var(--border-subtle)] pl-1.5">
              {regionalAnchor.regionLabel}
            </span>
          )}
        </div>

        {/* 우측 하단: 구글 지도 스타일 줌(+/-) & 중심 복귀 컨트롤 */}
        <div className="absolute bottom-2.5 right-2.5 flex items-center gap-1.5">
          {isOffsetFromCenter && (
            <button
              type="button"
              onClick={handleResetView}
              className="w-8 h-8 sm:w-7 sm:h-7 rounded-md bg-[var(--bg-surface)]/90 hover:bg-[var(--bg-elevated)] border border-[var(--border-strong)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center justify-center shadow-md transition-colors cursor-pointer"
              title={lt('핀 중심으로 화면 정렬', 'Center on pin', 'ピンを中心に揃える')}
              aria-label={lt('핀 중심으로 화면 정렬', 'Center on pin', 'ピンを中心に揃える')}
            >
              <Crosshair className="w-3.5 h-3.5" />
            </button>
          )}

          <div className="flex flex-col rounded-md bg-[var(--bg-surface)]/90 border border-[var(--border-strong)] divide-y divide-[var(--border-subtle)] shadow-md overflow-hidden">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(18, z + 1))}
              disabled={zoom >= 18}
              className="w-8 h-8 sm:w-7 sm:h-6 hover:bg-[var(--bg-hover)] disabled:opacity-35 text-[var(--text-primary)] flex items-center justify-center transition-colors cursor-pointer"
              title={lt('지도 확대', 'Zoom in', '拡大')}
              aria-label={lt('지도 확대', 'Zoom in', '拡大')}
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(14, z - 1))}
              disabled={zoom <= 14}
              className="w-8 h-8 sm:w-7 sm:h-6 hover:bg-[var(--bg-hover)] disabled:opacity-35 text-[var(--text-primary)] flex items-center justify-center transition-colors cursor-pointer"
              title={lt('지도 축소', 'Zoom out', '縮小')}
              aria-label={lt('지도 축소', 'Zoom out', '縮小')}
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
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
