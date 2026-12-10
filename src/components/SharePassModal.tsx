import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Eye,
  FileText,
  Link2,
  Lock,
  MapPin,
  Share2,
  Users,
  X,
} from 'lucide-react';
import { HelpTooltip } from './common/HelpTooltip';
import { CalendarEventItem, ProjectItem } from '../types';
import { addDays, formatKoreanDateWithDay } from '../shared/dateUtils';
import { formatCombinedLocation } from '../shared/locationUtils';
import {
  calculateFreeTimeSlots,
  minutesToTime,
  timeToMinutes,
} from '../shared/scheduleUtils';
import {
  convertLocalSlotToEventZone,
  getLocalizedTimeZoneCity,
  getTimeZoneMeta,
  projectEventToViewerTimeZone,
  resolveEventTimeZone,
  toViewerProjectedEvent,
} from '../shared/timeZoneUtils';
import {
  buildProjectSharePayload,
  buildSharePassUrl,
  buildSingleEventSharePayload,
  encodeSharePayload,
  formatPassPlainText,
  ShareCardTheme,
  SharedPassPayload,
  SharedProposedSlot,
} from '../utils/shareCodec';
import {
  canUseNativeShare,
  copySharePassImageToClipboard,
  downloadSharePassPng,
  renderSharePassToBlob,
} from '../utils/shareCardCanvas';
import { getLocalizedCategory } from '../constants/categories';
import { useLocaleText } from '../i18n/useLocaleText';

export type ShareModalTarget =
  | { kind: 'event'; event: CalendarEventItem }
  | { kind: 'project'; project: ProjectItem };

interface SharePassModalProps {
  target: ShareModalTarget | null;
  events: CalendarEventItem[];
  projects: ProjectItem[];
  viewerTimeZone: string;
  onClose: () => void;
  onPreviewStandalone: (payload: SharedPassPayload) => void;
  onLaunchE2eeSharePass?: (
    payload: SharedPassPayload,
    target: ShareModalTarget
  ) => Promise<void> | void;
  onLaunchLiveCollab?: (
    target: ShareModalTarget,
    proposedSlots: SharedProposedSlot[]
  ) => Promise<void> | void;
  showToast: (msg: string) => void;
}

export const SharePassModal: React.FC<SharePassModalProps> = ({
  target,
  events,
  projects,
  viewerTimeZone,
  onClose,
  onPreviewStandalone,
  onLaunchE2eeSharePass,
  onLaunchLiveCollab,
  showToast,
}) => {
  const { t, lang, lt } = useLocaleText();
  const [shareMode, setShareMode] = useState<'live-crdt' | 'static-pass'>('live-crdt');
  const [theme, setTheme] = useState<ShareCardTheme>('obsidian');
  const [senderNote, setSenderNote] = useState('');
  const [includeMemo, setIncludeMemo] = useState(false);
  const [includeChecklist, setIncludeChecklist] = useState(false);
  const [includeProposedSlots, setIncludeProposedSlots] = useState(false);
  const [includeCompleted, setIncludeCompleted] = useState(true);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [copiedAction, setCopiedAction] = useState<string | null>(null);

  useEffect(() => {
    if (!target) return;
    setShareMode(onLaunchE2eeSharePass ? 'live-crdt' : 'static-pass');
    setSenderNote('');
    setIncludeMemo(false);
    setIncludeChecklist(false);
    setIncludeProposedSlots(false);
    setIncludeCompleted(true);
    setCopiedAction(null);
  }, [target, onLaunchE2eeSharePass]);

  useEffect(() => {
    if (!target) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [target, onClose]);

  const candidateProposedSlots = useMemo<SharedProposedSlot[]>(() => {
    if (!target || target.kind !== 'event' || target.event.isAllDay) return [];
    const ev = target.event;
    const sourceTz = resolveEventTimeZone(ev, viewerTimeZone);
    const projectedEv = projectEventToViewerTimeZone(ev, viewerTimeZone, lang);
    const startMin = timeToMinutes(projectedEv.localStartTime);
    const endMin = timeToMinutes(projectedEv.localEndTime);
    const duration = Math.max(30, endMin > startMin ? endMin - startMin : 60);

    const results: SharedProposedSlot[] = [
      {
        date: ev.date,
        startTime: ev.startTime,
        endTime: ev.endTime,
        label: lt('1순위 제안', '1st Choice', '第1候補'),
      },
    ];

    const projectedPool = events
      .filter((other) => other.id !== ev.id && !other.isAllDay)
      .map((other) => toViewerProjectedEvent(other, viewerTimeZone));

    for (let dayOffset = 0; dayOffset <= 2 && results.length < 3; dayOffset++) {
      const checkLocalDate =
        dayOffset === 0 ? projectedEv.localDate : addDays(projectedEv.localDate, dayOffset);
      const dayEvents = projectedPool.filter((other) => other.date === checkLocalDate);
      const gaps = calculateFreeTimeSlots(dayEvents, duration, lang);

      for (const gap of gaps) {
        const gStart = timeToMinutes(gap.startTime);
        const gEnd = timeToMinutes(gap.endTime);
        for (
          let candStart = gStart;
          candStart + duration <= gEnd && results.length < 3;
          candStart += 60
        ) {
          const candStartStr = minutesToTime(candStart);
          const candEndStr = minutesToTime(candStart + duration);
          const inSource = convertLocalSlotToEventZone(
            checkLocalDate,
            candStartStr,
            candEndStr,
            viewerTimeZone,
            sourceTz
          );
          const duplicate = results.some(
            (r) =>
              r.date === inSource.date &&
              r.startTime === inSource.startTime &&
              r.endTime === inSource.endTime
          );
          if (!duplicate) {
            results.push({
              date: inSource.date,
              startTime: inSource.startTime,
              endTime: inSource.endTime,
              label:
                dayOffset === 0
                  ? lt('당일 대안', 'Same-day Alt', '当日代替')
                  : lt('익일 대안', 'Next-day Alt', '翌日代替'),
            });
          }
        }
      }
    }

    return results;
  }, [target, events, viewerTimeZone, lang, lt]);

  const payload = useMemo<SharedPassPayload | null>(() => {
    if (!target) return null;
    if (target.kind === 'event') {
      const proj = projects.find((p) => p.id === target.event.projectId);
      return buildSingleEventSharePayload({
        event: target.event,
        viewerTimeZone,
        projectName: proj?.name,
        theme,
        senderNote,
        includeMemo,
        includeChecklist,
        proposedSlots: includeProposedSlots ? candidateProposedSlots : undefined,
      });
    }
    return buildProjectSharePayload({
      project: target.project,
      events,
      viewerTimeZone,
      theme,
      senderNote,
      includeMemo,
      includeCompleted,
    });
  }, [
    target,
    projects,
    events,
    viewerTimeZone,
    theme,
    senderNote,
    includeMemo,
    includeChecklist,
    includeProposedSlots,
    candidateProposedSlots,
    includeCompleted,
  ]);

  if (!target || !payload) return null;

  const markCopied = (key: string) => {
    setCopiedAction(key);
    window.setTimeout(() => {
      setCopiedAction((prev) => (prev === key ? null : prev));
    }, 1800);
  };

  const hasEventMemo =
    target.kind === 'event' ? Boolean(target.event.content?.trim()) : true;
  const hasEventChecklist =
    target.kind === 'event'
      ? Boolean(target.event.checklist && target.event.checklist.length > 0)
      : false;

  const passSuffix = lt('브리핑패스', 'BriefingPass', 'ブリーフィングパス');
  const baseFilename =
    payload.kind === 'event' && payload.event
      ? `${payload.event.date}_${payload.event.title}_${passSuffix}`
      : payload.project
      ? `${payload.project.name}_${lt('일정브리핑', 'ScheduleBriefing', '予定ブリーフィング')}`
      : passSuffix;

  const handleCopyCardImage = async () => {
    if (busyAction) return;
    setBusyAction('image');
    try {
      const blob = await renderSharePassToBlob(payload, theme, lang);
      const copied = await copySharePassImageToClipboard(blob);
      if (copied) {
        markCopied('image');
        showToast(
          lt(
            '브리핑 카드 이미지를 복사했습니다. 카카오톡이나 메시지에 바로 붙여넣으세요.',
            'Briefing card image copied. Paste it directly into your messenger.',
            'ブリーフィングカード画像をコピーしました。メッセージアプリにそのまま貼り付けできます。'
          )
        );
      } else {
        downloadSharePassPng(blob, baseFilename);
        showToast(
          lt(
            '클립보드 이미지 제한 환경이어서 고해상도 PNG 파일로 저장했습니다.',
            'Clipboard image copy is restricted here, so a high-res PNG was downloaded instead.',
            'クリップボード画像コピーが制限されているため、高解像度PNGファイルとして保存しました。'
          )
        );
      }
    } catch {
      showToast(
        lt(
          '브리핑 카드 이미지 생성 중 오류가 발생했습니다.',
          'Failed to generate briefing card image.',
          'ブリーフィングカード画像の生成中にエラーが発生しました。'
        )
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleDownloadPng = async () => {
    if (busyAction) return;
    setBusyAction('download');
    try {
      const blob = await renderSharePassToBlob(payload, theme, lang);
      downloadSharePassPng(blob, baseFilename);
      showToast(
        lt(
          '고해상도 브리핑 카드 PNG 파일을 저장했습니다.',
          'High-res briefing card PNG saved.',
          '高解像度ブリーフィングカードPNGファイルを保存しました。'
        )
      );
    } catch {
      showToast(
        lt(
          'PNG 파일 저장에 실패했습니다.',
          'Failed to save PNG file.',
          'PNGファイルの保存に失敗しました。'
        )
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleCopyShareLink = async () => {
    if (busyAction) return;
    setBusyAction('link');
    try {
      const token = await encodeSharePayload(payload);
      const url = buildSharePassUrl(token);
      await navigator.clipboard.writeText(url);
      markCopied('link');
      showToast(
        lt(
          '수신자 전용 브리핑 패스 링크를 복사했습니다.',
          'Briefing pass share link copied.',
          '受信者専用ブリーフィングパスリンクをコピーしました。'
        )
      );
    } catch {
      showToast(
        lt('링크 복사에 실패했습니다.', 'Failed to copy link.', 'リンクのコピーに失敗しました。')
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleCopyBriefingText = async () => {
    if (busyAction) return;
    setBusyAction('text');
    try {
      const token = await encodeSharePayload(payload);
      const url = buildSharePassUrl(token);
      const text = formatPassPlainText(payload, url, lang);
      await navigator.clipboard.writeText(text);
      markCopied('text');
      showToast(
        lt(
          '브리핑 요약 문구와 전용 링크를 함께 복사했습니다.',
          'Briefing summary text and link copied.',
          'ブリーフィング要約文と専用リンクをコピーしました。'
        )
      );
    } catch {
      showToast(
        lt('문구 복사에 실패했습니다.', 'Failed to copy text.', 'テキストのコピーに失敗しました。')
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleNativeShare = async () => {
    if (busyAction || !canUseNativeShare()) return;
    setBusyAction('native');
    try {
      const [blob, token] = await Promise.all([
        renderSharePassToBlob(payload, theme, lang),
        encodeSharePayload(payload),
      ]);
      const url = buildSharePassUrl(token);
      const title =
        payload.kind === 'event' && payload.event
          ? payload.event.title
          : payload.project?.name || lt('일정 브리핑 패스', 'Schedule Briefing Pass', '予定ブリーフィングパス');
      const text = formatPassPlainText(payload, undefined, lang);
      const file = new File([blob], `${baseFilename}.png`, { type: 'image/png' });

      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          title,
          text,
          url,
          files: [file],
        });
      } else {
        await navigator.share({
          title,
          text: `${text}\n\n${url}`,
          url,
        });
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        // 사용자가 공유 시트를 닫은 경우 무시
      } else {
        showToast(
          lt(
            '기기 공유 시트를 열지 못했습니다. 이미지 복사나 링크 복사를 이용해 주세요.',
            'Could not open system share sheet. Try copying the image or link instead.',
            'デバイスの共有シートを開けませんでした。画像コピーまたはリンクコピーをご利用ください。'
          )
        );
      }
    } finally {
      setBusyAction(null);
    }
  };

  const isEditorial = theme === 'editorial';

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/75 backdrop-blur-sm select-none"
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-pass-modal-title"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="luxury-glass-border luxury-popover-surface w-full max-w-4xl h-auto max-h-[92dvh] lg:h-[560px] lg:max-h-[90dvh] backdrop-blur-xl border border-[var(--border-subtle)] rounded-t-2xl sm:rounded-2xl shadow-[0_28px_72px_-16px_rgba(0,0,0,0.85)] overflow-hidden flex flex-col select-none"
      >
        <div
          aria-hidden="true"
          className="sm:hidden w-9 h-1 rounded-full bg-[var(--border-strong)] mx-auto mt-2.5 mb-0.5 shrink-0"
        />
        {/* 상단 헤더 */}
        <div className="h-12 px-4 sm:px-6 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <h3
              id="share-pass-modal-title"
              className="text-sm font-semibold text-[var(--text-primary)] tracking-tight truncate"
            >
              {payload.kind === 'event'
                ? lt('일정 브리핑 패스 공유', 'Share Event Briefing Pass', '予定ブリーフィングパス共有')
                : lt('프로젝트 일정표 패스 공유', 'Share Project Schedule Pass', 'プロジェクト予定表パス共有')}
            </h3>
            <HelpTooltip
              title={lt('서버리스 종단간 암호화(E2EE) 패스', 'Serverless E2EE Briefing Pass', 'サーバーレスE2EE暗号化パス')}
              content={lt(
                '외부 수신자의 회원가입이나 로그인 없이, URL 해시 파편(#sk=)을 통해 브라우저 간 종단간 암호화(AES-256-GCM)로 안전하게 단방향 공유됩니다.',
                'Shared securely between browsers using AES-256-GCM via the URL hash (#sk=) without requiring recipients to sign in.',
                '外部受信者の登録やログインなしで、URLハッシュ(#sk=)を通じてAES-256-GCMによる安全な暗号化共有を行います。'
              )}
              align="left"
              placement="bottom"
            />
          </div>

          <button
            type="button"
            onClick={onClose}
            className="h-8 w-8 sm:h-7 sm:w-7 rounded-lg flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer shrink-0"
            title={lt('닫기', 'Close', '閉じる')}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 본문 2단 레이아웃: 좌측 실시간 보딩패스 프리뷰 / 우측 설정 및 공유 액션 */}
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 overflow-y-auto lg:overflow-hidden">
          {/* 좌측: 실시간 브리핑 패스 미리보기 */}
          <div
            className={`lg:col-span-7 p-4 sm:p-6 flex items-center justify-center border-b lg:border-b-0 lg:border-r border-[var(--border-subtle)] overflow-visible lg:overflow-y-auto transition-colors duration-150 ${
              isEditorial ? 'bg-slate-100' : 'bg-[var(--bg-canvas)]'
            }`}
          >
            <div
              className={`w-full max-w-md rounded-2xl border p-5 sm:p-6 transition-colors duration-150 select-text ${
                isEditorial
                  ? 'bg-white border-slate-900/[0.11] text-slate-900 shadow-sm'
                  : 'bg-[var(--bg-surface)] border-[var(--border-strong)] text-[var(--text-primary)]'
              }`}
            >
              {payload.kind === 'event' && payload.event ? (
                (() => {
                  const ev = payload.event;
                  const tzMeta = getTimeZoneMeta(ev.timeZone);
                  const catLabel = getLocalizedCategory(ev.category, t);
                  const cityLabel = getLocalizedTimeZoneCity(tzMeta, lang);
                  return (
                    <div className="space-y-4">
                      {/* 킥커 & 타이틀 */}
                      <div>
                        <p
                          className={`text-[11px] font-medium ${
                            isEditorial ? 'text-slate-500' : 'text-neutral-400'
                          }`}
                        >
                          {ev.projectName
                            ? `${ev.projectName} · ${catLabel}`
                            : `${lt('일정 브리핑 패스', 'Event Briefing Pass', '予定ブリーフィングパス')} · ${catLabel}`}
                        </p>
                        <h4
                          className={`mt-1.5 text-lg sm:text-xl font-bold leading-snug break-words [text-wrap:balance] ${
                            isEditorial ? 'text-slate-900' : 'text-white'
                          }`}
                        >
                          {ev.title}
                        </h4>
                      </div>

                      {/* 절취선 */}
                      <div
                        className={`border-t border-dashed ${
                          isEditorial ? 'border-slate-300' : 'border-white/[0.12]'
                        }`}
                      />

                      {/* 일자 & 시간 */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <span
                            className={`text-[11px] block ${
                              isEditorial ? 'text-slate-500' : 'text-neutral-400'
                            }`}
                          >
                            {lt('일자', 'DATE', '日付')}
                          </span>
                          <span className="mt-0.5 block text-sm font-mono font-semibold tabular-nums">
                            {formatKoreanDateWithDay(ev.date, false, lang)}
                          </span>
                        </div>
                        <div>
                          <span
                            className={`text-[11px] block ${
                              isEditorial ? 'text-slate-500' : 'text-neutral-400'
                            }`}
                          >
                            {lt('시간 · 기준 시간대', 'TIME · TIME ZONE', '時刻・タイムゾーン')}
                          </span>
                          <span className="mt-0.5 block text-sm font-mono font-semibold tabular-nums">
                            {ev.isAllDay
                              ? lt('종일 일정', 'All Day', '終日')
                              : `${ev.startTime} – ${ev.endTime} ${tzMeta.shortCode}`}
                          </span>
                          {!ev.isAllDay && (
                            <span
                              className={`text-[11px] block mt-0.5 ${
                                isEditorial ? 'text-slate-500' : 'text-neutral-500'
                              }`}
                            >
                              {lt(`${cityLabel} 현지 시각 기준`, `${cityLabel} local time`, `${cityLabel} 現地時刻基準`)}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* 장소 · 상세 주소 */}
                      {(ev.location || ev.locationAddress) && (
                        <div
                          className={`pt-3 border-t ${
                            isEditorial ? 'border-slate-200/80' : 'border-white/[0.07]'
                          }`}
                        >
                          <span
                            className={`text-[11px] block ${
                              isEditorial ? 'text-slate-500' : 'text-neutral-400'
                            }`}
                          >
                            {lt('장소 · 상세 주소', 'LOCATION · ADDRESS', '場所・詳細住所')}
                          </span>
                          <div className="mt-1 flex items-start gap-1.5">
                            <MapPin
                              className={`w-3.5 h-3.5 mt-0.5 shrink-0 ${
                                isEditorial ? 'text-slate-500' : 'text-neutral-400'
                              }`}
                            />
                            <div className="min-w-0">
                              {ev.location && (
                                <span className="block text-xs sm:text-sm font-medium break-words">
                                  {ev.location}
                                </span>
                              )}
                              {ev.locationAddress && (
                                <span
                                  className={`block text-[11px] sm:text-xs mt-0.5 break-words ${
                                    isEditorial ? 'text-slate-500' : 'text-neutral-400'
                                  }`}
                                >
                                  {ev.locationAddress}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      )}

                      {/* 전달 한마디 */}
                      {payload.senderNote && (
                        <div
                          className={`p-3 rounded-xl border ${
                            isEditorial
                              ? 'bg-slate-50 border-slate-200 text-slate-800'
                              : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] text-[var(--text-primary)]'
                          }`}
                        >
                          <span
                            className={`text-[10px] font-medium block mb-1 ${
                              isEditorial ? 'text-slate-500' : 'text-neutral-400'
                            }`}
                          >
                            {lt('전달 사항', 'NOTE', '連絡事項')}
                          </span>
                          <p className="text-xs sm:text-sm leading-relaxed break-words">
                            {payload.senderNote}
                          </p>
                        </div>
                      )}

                      {/* 상세 메모 */}
                      {ev.content && (
                        <div
                          className={`pt-3 border-t ${
                            isEditorial ? 'border-slate-200/80' : 'border-white/[0.07]'
                          }`}
                        >
                          <span
                            className={`text-[11px] block mb-1 ${
                              isEditorial ? 'text-slate-500' : 'text-neutral-400'
                            }`}
                          >
                            {lt('상세 메모', 'NOTES', '詳細メモ')}
                          </span>
                          <p
                            className={`text-xs whitespace-pre-wrap leading-relaxed line-clamp-4 ${
                              isEditorial ? 'text-slate-700' : 'text-neutral-300'
                            }`}
                          >
                            {ev.content}
                          </p>
                        </div>
                      )}

                      {/* 체크리스트 */}
                      {ev.checklist && ev.checklist.length > 0 && (
                        <div
                          className={`pt-3 border-t space-y-1.5 ${
                            isEditorial ? 'border-slate-200/80' : 'border-white/[0.07]'
                          }`}
                        >
                          <span
                            className={`text-[11px] block font-mono tabular-nums ${
                              isEditorial ? 'text-slate-500' : 'text-neutral-400'
                            }`}
                          >
                            {lt(
                              `체크리스트 · ${ev.checklist.length}건`,
                              `CHECKLIST · ${ev.checklist.length}`,
                              `チェックリスト · ${ev.checklist.length}件`
                            )}
                          </span>
                          {ev.checklist.slice(0, 4).map((item) => (
                            <div key={item.id} className="flex items-center gap-2 text-xs">
                              <span
                                className={`font-mono text-[11px] ${
                                  isEditorial ? 'text-slate-400' : 'text-neutral-500'
                                }`}
                              >
                                [{item.done ? 'v' : ' '}]
                              </span>
                              <span
                                className={
                                  item.done
                                    ? 'line-through opacity-55'
                                    : isEditorial
                                    ? 'text-slate-700'
                                    : 'text-neutral-200'
                                }
                              >
                                {item.text}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}

                      {ev.proposedSlots && ev.proposedSlots.length > 0 && (
                        <div className="space-y-1.5">
                          <span
                            className={`text-[11px] font-medium block ${
                              isEditorial ? 'text-slate-400' : 'text-neutral-400'
                            }`}
                          >
                            {lt(
                              `후보 시간 제안 · ${ev.proposedSlots.length}개 옵션`,
                              `Proposed Times · ${ev.proposedSlots.length} options`,
                              `候補日時 · ${ev.proposedSlots.length}件`
                            )}
                          </span>
                          <div className="space-y-1">
                            {ev.proposedSlots.map((slot, idx) => (
                              <div
                                key={`${slot.date}-${slot.startTime}-${idx}`}
                                className={`text-xs font-mono tabular-nums flex items-center justify-between gap-2 ${
                                  isEditorial ? 'text-slate-700' : 'text-neutral-200'
                                }`}
                              >
                                <span>
                                  #{idx + 1} {slot.date} {slot.startTime}–{slot.endTime}{' '}
                                  {tzMeta.shortCode}
                                </span>
                                {slot.label && (
                                  <span
                                    className={`font-sans text-[11px] ${
                                      isEditorial ? 'text-slate-400' : 'text-neutral-500'
                                    }`}
                                  >
                                    {slot.label}
                                  </span>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* 패스 푸터 */}
                      <div
                        className={`pt-3 border-t flex items-center justify-between text-[10px] ${
                          isEditorial
                            ? 'border-slate-200/80 text-slate-400'
                            : 'border-white/[0.07] text-neutral-500'
                        }`}
                      >
                        <span>
                          {lt('바이브 캘린더 · 브리핑 패스', 'Vibe Calendar · Briefing Pass', 'バイブカレンダー · ブリーフィングパス')}
                        </span>
                        <span className="font-mono tabular-nums">
                          {lt(`발행 ${payload.issuedAt}`, `Issued ${payload.issuedAt}`, `発行 ${payload.issuedAt}`)}
                        </span>
                      </div>
                    </div>
                  );
                })()
              ) : payload.project ? (
                <div className="space-y-4">
                  <div>
                    <p
                      className={`text-[11px] font-medium ${
                        isEditorial ? 'text-slate-500' : 'text-neutral-400'
                      }`}
                    >
                      {[
                        lt('프로젝트 일정 브리핑', 'Project Schedule Briefing', 'プロジェクト予定ブリーフィング'),
                        payload.project.clientOrOrg,
                        payload.project.code,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                    <h4
                      className={`mt-1 text-lg sm:text-xl font-bold leading-snug break-words [text-wrap:balance] ${
                        isEditorial ? 'text-slate-900' : 'text-white'
                      }`}
                    >
                      {payload.project.name}
                    </h4>
                    <p
                      className={`mt-1 text-xs font-mono tabular-nums ${
                        isEditorial ? 'text-slate-600' : 'text-neutral-300'
                      }`}
                    >
                      {payload.project.startDate || payload.project.endDate
                        ? lt(
                            `${payload.project.startDate || '미정'} – ${payload.project.endDate || '미정'} · 총 ${payload.project.events.length}건`,
                            `${payload.project.startDate || 'TBD'} – ${payload.project.endDate || 'TBD'} · ${payload.project.events.length} events`,
                            `${payload.project.startDate || '未定'} – ${payload.project.endDate || '未定'} · 全${payload.project.events.length}件`
                          )
                        : lt(
                            `전체 일정 ${payload.project.events.length}건`,
                            `Total ${payload.project.events.length} events`,
                            `全予定 ${payload.project.events.length}件`
                          )}
                    </p>
                  </div>

                  {payload.senderNote && (
                    <div
                      className={`p-3 rounded-xl border ${
                        isEditorial
                          ? 'bg-slate-50 border-slate-200 text-slate-800'
                          : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] text-[var(--text-primary)]'
                      }`}
                    >
                      <span
                        className={`text-[10px] font-medium block mb-1 ${
                          isEditorial ? 'text-slate-500' : 'text-neutral-400'
                        }`}
                      >
                        {lt('전달 사항', 'NOTE', '連絡事項')}
                      </span>
                      <p className="text-xs leading-relaxed break-words">{payload.senderNote}</p>
                    </div>
                  )}

                  <div
                    className={`border-t border-dashed ${
                      isEditorial ? 'border-slate-300' : 'border-white/[0.12]'
                    }`}
                  />

                  <div
                    className={`divide-y ${
                      isEditorial ? 'divide-slate-200/80' : 'divide-white/[0.06]'
                    }`}
                  >
                    {payload.project.events.length === 0 ? (
                      <p className="py-4 text-xs text-neutral-500">
                        {lt('공유할 일정이 없습니다.', 'No events to share.', '共有する予定がありません。')}
                      </p>
                    ) : (
                      payload.project.events.slice(0, 5).map((ev) => {
                        const tzMeta = getTimeZoneMeta(ev.timeZone);
                        return (
                          <div
                            key={ev.id}
                            className="py-2 first:pt-0 last:pb-0 flex items-start gap-3 text-xs"
                          >
                            <span
                              className={`w-28 shrink-0 font-mono tabular-nums text-[11px] pt-0.5 ${
                                isEditorial ? 'text-slate-500' : 'text-neutral-400'
                              }`}
                            >
                              {ev.date.slice(5).replace('-', '.')}{' '}
                              {ev.isAllDay ? lt('종일', 'All Day', '終日') : `${ev.startTime} ${tzMeta.shortCode}`}
                            </span>
                            <div className="min-w-0 flex-1">
                              <p className="font-semibold truncate">{ev.title}</p>
                              {(ev.location || ev.locationAddress) && (
                                <p
                                  className={`text-[11px] truncate ${
                                    isEditorial ? 'text-slate-500' : 'text-neutral-400'
                                  }`}
                                >
                                  {formatCombinedLocation(ev.location, ev.locationAddress)}
                                </p>
                              )}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>

                  {payload.project.events.length > 5 && (
                    <p
                      className={`text-[11px] font-mono tabular-nums ${
                        isEditorial ? 'text-slate-500' : 'text-neutral-400'
                      }`}
                    >
                      {lt(
                        `외 ${payload.project.events.length - 5}건 일정 포함`,
                        `+${payload.project.events.length - 5} more events included`,
                        `他 ${payload.project.events.length - 5}件の予定を含む`
                      )}
                    </p>
                  )}

                  <div
                    className={`pt-3 border-t flex items-center justify-between text-[10px] ${
                      isEditorial
                        ? 'border-slate-200/80 text-slate-400'
                        : 'border-white/[0.07] text-neutral-500'
                    }`}
                  >
                    <span>
                      {lt('바이브 캘린더 · 브리핑 패스', 'Vibe Calendar · Briefing Pass', 'バイブカレンダー · ブリーフィングパス')}
                    </span>
                    <span className="font-mono tabular-nums">
                      {lt(`발행 ${payload.issuedAt}`, `Issued ${payload.issuedAt}`, `発行 ${payload.issuedAt}`)}
                    </span>
                  </div>
                </div>
              ) : null}
            </div>
          </div>

          {/* 우측: 브리핑 패스 구성 & 직관적 미니멀 액션 */}
          <div className="lg:col-span-5 p-4 sm:p-6 pb-[calc(1rem+env(safe-area-inset-bottom))] lg:pb-6 flex flex-col justify-between gap-4 bg-[var(--bg-surface)] overflow-visible lg:overflow-y-auto">
            <div className="space-y-3.5">
              {/* 1. 패스 공유 방식 (단일 직관적 세그먼트) */}
              {onLaunchE2eeSharePass && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
                      {lt('공유 모드', 'Share Mode', '共有モード')}
                    </span>
                    <span className="text-[11px] text-[var(--text-muted)] font-mono">
                      {shareMode === 'live-crdt'
                        ? lt('E2EE 실시간 협업', 'E2EE Live Collab', 'E2EE ライブ共同')
                        : lt('정적 스냅샷', 'Static Snapshot', '静的スナップショット')}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
                    <button
                      type="button"
                      onClick={() => setShareMode('live-crdt')}
                      className={`h-8 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                        shareMode === 'live-crdt'
                          ? 'bg-[var(--text-primary)] text-[var(--bg-canvas)] shadow-xs'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <Lock className="w-3.5 h-3.5" />
                      <span>{lt('실시간 공동편집', 'Live Co-Edit', 'リアルタイム共同編集')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setShareMode('static-pass')}
                      className={`h-8 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                        shareMode === 'static-pass'
                          ? 'bg-[var(--text-primary)] text-[var(--bg-canvas)] shadow-xs'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <Share2 className="w-3.5 h-3.5" />
                      <span>{lt('정적 브리핑 카드', 'Static Card', '静的カード')}</span>
                    </button>
                  </div>
                </div>
              )}

              {/* 2. 패스 스킨 테마 (인라인 토글) */}
              <div className="flex items-center justify-between text-xs pt-0.5">
                <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                  {lt('디자인 스킨', 'Card Skin', 'デザインスキン')}
                </span>
                <div className="inline-flex items-center gap-1 p-0.5 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
                  <button
                    type="button"
                    onClick={() => setTheme('obsidian')}
                    className={`h-6 px-2.5 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                      theme === 'obsidian'
                        ? 'bg-[var(--bg-active)] text-[var(--text-primary)] font-semibold'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {lt('옵시디언 다크', 'Obsidian Dark', 'オブシディアンダーク')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setTheme('editorial')}
                    className={`h-6 px-2.5 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                      theme === 'editorial'
                        ? 'bg-[var(--text-primary)] text-[var(--bg-canvas)] font-semibold'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {lt('화이트 페이퍼', 'White Paper', 'ホワイトペーパー')}
                  </button>
                </div>
              </div>

              {/* 3. 전달 메모 / 공동 노트 */}
              <div className="space-y-1.5">
                <label
                  htmlFor="share-sender-note"
                  className="text-[11px] font-medium text-[var(--text-secondary)] block"
                >
                  {shareMode === 'live-crdt'
                    ? lt('초기 공동 메모 (참여자 실시간 동기화)', 'Initial Shared Note (Synced in real time)', '初期共有メモ (参加者間で即時同期)')
                    : lt('전달 사항 (카드 내 표시)', 'Message (Displayed on card)', '連絡事項 (カード内に表示)')}
                </label>
                <div className="relative">
                  <input
                    id="share-sender-note"
                    type="text"
                    maxLength={140}
                    value={senderNote}
                    onChange={(e) => setSenderNote(e.target.value)}
                    placeholder={
                      shareMode === 'live-crdt'
                        ? lt(
                            '예: 정문 회전교차로 앞 비상등 대기 부탁드립니다',
                            'e.g. Meet at the main entrance lobby 10 mins early',
                            '例: 正面玄関ロビーにて10分前集合をお願いします'
                          )
                        : lt(
                            '수신자에게 전달할 메모를 입력하세요',
                            'Enter a note for recipients',
                            '受信者へのメモを入力してください'
                          )
                    }
                    className="w-full h-8 px-3 pr-7 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none"
                  />
                  {senderNote && (
                    <button
                      type="button"
                      onClick={() => setSenderNote('')}
                      className="absolute right-0.5 sm:right-2 top-1/2 -translate-y-1/2 min-h-8 min-w-8 sm:min-h-0 sm:min-w-0 p-2 sm:p-0.5 inline-flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                      title={lt('입력 지우기', 'Clear', 'クリア')}
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* 4. 공개 항목 (미니멀 칩 토글 버튼) */}
              <div className="space-y-1.5">
                <span className="text-[11px] font-medium text-[var(--text-secondary)] block">
                  {lt('공개 항목 포함', 'Include Details', '公開項目')}
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {target.kind === 'event' ? (
                    <>
                      {hasEventMemo && (
                        <button
                          type="button"
                          onClick={() => setIncludeMemo(!includeMemo)}
                          className={`h-7 px-2.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 border transition-all cursor-pointer ${
                            includeMemo
                              ? 'bg-[var(--bg-active)] border-[var(--border-strong)] text-[var(--text-primary)]'
                              : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-secondary)]'
                          }`}
                        >
                          <Check
                            className={`w-3 h-3 ${includeMemo ? 'text-emerald-400' : 'opacity-0'}`}
                          />
                          <span>{lt('상세 메모', 'Detailed Notes', '詳細メモ')}</span>
                        </button>
                      )}
                      {hasEventChecklist && (
                        <button
                          type="button"
                          onClick={() => setIncludeChecklist(!includeChecklist)}
                          className={`h-7 px-2.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 border transition-all cursor-pointer ${
                            includeChecklist
                              ? 'bg-[var(--bg-active)] border-[var(--border-strong)] text-[var(--text-primary)]'
                              : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-secondary)]'
                          }`}
                        >
                          <Check
                            className={`w-3 h-3 ${
                              includeChecklist ? 'text-emerald-400' : 'opacity-0'
                            }`}
                          />
                          <span>{lt('체크리스트', 'Checklist', 'チェックリスト')}</span>
                        </button>
                      )}
                      {!target.event.isAllDay && candidateProposedSlots.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setIncludeProposedSlots(!includeProposedSlots)}
                          className={`h-7 px-2.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 border transition-all cursor-pointer ${
                            includeProposedSlots
                              ? 'bg-[var(--bg-active)] border-[var(--border-strong)] text-[var(--text-primary)]'
                              : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-secondary)]'
                          }`}
                        >
                          <Check
                            className={`w-3 h-3 ${
                              includeProposedSlots ? 'text-emerald-400' : 'opacity-0'
                            }`}
                          />
                          <span>
                            {lt(
                              `후보 시간 (${candidateProposedSlots.length}개)`,
                              `Proposed Times (${candidateProposedSlots.length})`,
                              `候補日時 (${candidateProposedSlots.length}件)`
                            )}
                          </span>
                        </button>
                      )}
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setIncludeCompleted(!includeCompleted)}
                      className={`h-7 px-2.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 border transition-all cursor-pointer ${
                        includeCompleted
                          ? 'bg-[var(--bg-active)] border-[var(--border-strong)] text-[var(--text-primary)]'
                          : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-secondary)]'
                      }`}
                    >
                      <Check
                        className={`w-3 h-3 ${
                          includeCompleted ? 'text-emerald-400' : 'opacity-0'
                        }`}
                      />
                      <span>{lt('완료된 일정 포함', 'Include Completed', '完了済みの予定を含む')}</span>
                    </button>
                  )}
                </div>
              </div>

              {/* 암호화 보안 안내 */}
              <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-secondary)] pt-0.5">
                <Lock className="w-3 h-3 text-emerald-400/90 shrink-0" />
                <span>
                  {shareMode === 'live-crdt'
                    ? lt(
                        'Yjs CRDT 종단간 암호화: 마스터 키(#sk)는 서버로 전송되지 않습니다.',
                        'Yjs CRDT E2EE: Master key (#sk) is never sent to the server.',
                        'Yjs CRDT E2EE暗号化: マスターキー(#sk)はサーバーへ送信されません。'
                      )
                    : lt(
                        '불변 암호화 패스: 선택된 항목만 안전하게 전달됩니다.',
                        'Immutable encrypted pass: Only selected fields are shared.',
                        '不変暗号化パス: 選択された項目のみ安全に共有されます。'
                      )}
                </span>
              </div>
            </div>

            {/* 5. 공유 액션 버튼 그룹 (미니멀리즘 집중 레이아웃) */}
            <div className="space-y-2 pt-3 border-t border-[var(--border-subtle)]">
              {shareMode === 'live-crdt' && onLaunchE2eeSharePass ? (
                <>
                  {/* 대표 액션: 실시간 협업 개설 및 링크 복사 */}
                  <button
                    type="button"
                    onClick={async () => {
                      if (!target) return;
                      setBusyAction('e2ee-crdt');
                      try {
                        await onLaunchE2eeSharePass(payload, target);
                      } finally {
                        setBusyAction(null);
                      }
                    }}
                    disabled={Boolean(busyAction)}
                    className="w-full h-9 px-4 rounded-xl bg-[var(--text-primary)] hover:opacity-90 text-[var(--bg-canvas)] text-xs font-semibold flex items-center justify-center gap-2 transition-opacity cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60 shadow-xs"
                  >
                    <Lock className="w-4 h-4 shrink-0" />
                    <span>
                      {busyAction === 'e2ee-crdt'
                        ? lt('CRDT 암호화 스페이스 생성 중...', 'Creating encrypted CRDT space...', 'CRDT暗号化スペース作成中...')
                        : lt('실시간 E2EE 협업 개설 · 링크 복사', 'Launch Live E2EE Collab · Copy Link', 'リアルタイムE2EE共同編集を開設・コピー')}
                    </span>
                  </button>

                  {/* 보조 액션 툴바 (깔끔한 1열 3분할 툴바) */}
                  <div className="grid grid-cols-3 gap-1.5">
                    <button
                      type="button"
                      onClick={handleCopyCardImage}
                      disabled={Boolean(busyAction)}
                      className="h-9 sm:h-8 px-1.5 sm:px-2 min-w-0 rounded-lg bg-[var(--bg-hover)] hover:bg-[var(--bg-active)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] text-[11px] sm:text-xs font-medium flex items-center justify-center gap-1 sm:gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                      title={lt('카드 이미지 복사 (메신저 바로 붙여넣기)', 'Copy card image (paste into chat)', 'カード画像をコピー (チャットへ貼り付け)')}
                    >
                      {copiedAction === 'image' ? (
                        <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      ) : (
                        <Copy className="w-3.5 h-3.5 shrink-0" />
                      )}
                      <span className="truncate">
                        {copiedAction === 'image'
                          ? lt('복사됨', 'Copied', 'コピー済み')
                          : lt('이미지 복사', 'Copy Image', '画像コピー')}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onPreviewStandalone(payload)}
                      disabled={Boolean(busyAction)}
                      className="h-9 sm:h-8 px-1.5 sm:px-2 min-w-0 rounded-lg bg-[var(--bg-hover)] hover:bg-[var(--bg-active)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] text-[11px] sm:text-xs font-medium flex items-center justify-center gap-1 sm:gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                      title={lt('수신자 화면 미리보기', 'Preview recipient view', '受信者画面をプレビュー')}
                    >
                      <Eye className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{lt('미리보기', 'Preview', 'プレビュー')}</span>
                    </button>

                    {onLaunchLiveCollab ? (
                      <button
                        type="button"
                        onClick={async () => {
                          if (!target) return;
                          setBusyAction('collab');
                          try {
                            await onLaunchLiveCollab(target, candidateProposedSlots);
                          } finally {
                            setBusyAction(null);
                          }
                        }}
                        disabled={Boolean(busyAction)}
                        className="h-9 sm:h-8 px-1.5 sm:px-2 min-w-0 rounded-lg bg-indigo-500/15 hover:bg-indigo-500/25 border border-indigo-400/25 text-indigo-300 hover:text-[var(--text-primary)] text-[11px] sm:text-xs font-medium flex items-center justify-center gap-1 sm:gap-1.5 transition-colors cursor-pointer whitespace-nowrap disabled:opacity-60"
                        title={lt('시간대 투표 전용 룸 개설', 'Open time poll room', '時間調整投票ルームを開設')}
                      >
                        <Users className="w-3.5 h-3.5 text-indigo-300 shrink-0" />
                        <span className="truncate">{lt('시간대 투표', 'Time Poll', '時間調整')}</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={handleDownloadPng}
                        disabled={Boolean(busyAction)}
                        className="h-9 sm:h-8 px-1.5 sm:px-2 min-w-0 rounded-lg bg-[var(--bg-hover)] hover:bg-[var(--bg-active)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] text-[11px] sm:text-xs font-medium flex items-center justify-center gap-1 sm:gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <Download className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">{lt('PNG 저장', 'Save PNG', 'PNG保存')}</span>
                      </button>
                    )}
                  </div>
                </>
              ) : (
                <>
                  {/* 대표 액션: 카드 이미지 복사 (메신저 전송용) */}
                  <button
                    type="button"
                    onClick={handleCopyCardImage}
                    disabled={Boolean(busyAction)}
                    className="w-full h-9 px-4 rounded-xl bg-[var(--text-primary)] hover:opacity-90 text-[var(--bg-canvas)] text-xs font-semibold flex items-center justify-center gap-2 transition-opacity cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60 shadow-xs"
                  >
                    {copiedAction === 'image' ? (
                      <>
                        <Check className="w-4 h-4 text-emerald-500 shrink-0" />
                        <span>{lt('카드 이미지 복사됨 (메신저 붙여넣기)', 'Card Image Copied (Paste in Chat)', 'カード画像をコピー済み (貼り付け可能)')}</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-4 h-4 shrink-0" />
                        <span>{lt('카드 이미지 복사 (메신저 바로 전송)', 'Copy Card Image (Send in Chat)', 'カード画像をコピー (チャット送信)')}</span>
                      </>
                    )}
                  </button>

                  {/* 보조 액션 툴바 (깔끔한 3열 툴바) */}
                  <div className="grid grid-cols-3 gap-1.5">
                    <button
                      type="button"
                      onClick={handleCopyShareLink}
                      disabled={Boolean(busyAction)}
                      className="h-9 sm:h-8 px-1.5 sm:px-2 min-w-0 rounded-lg bg-[var(--bg-hover)] hover:bg-[var(--bg-active)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] text-[11px] sm:text-xs font-medium flex items-center justify-center gap-1 sm:gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      {copiedAction === 'link' ? (
                        <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      ) : (
                        <Link2 className="w-3.5 h-3.5 shrink-0" />
                      )}
                      <span className="truncate">
                        {copiedAction === 'link' ? lt('복사됨', 'Copied', 'コピー済み') : lt('링크 복사', 'Copy Link', 'リンクコピー')}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={handleDownloadPng}
                      disabled={Boolean(busyAction)}
                      className="h-9 sm:h-8 px-1.5 sm:px-2 min-w-0 rounded-lg bg-[var(--bg-hover)] hover:bg-[var(--bg-active)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] text-[11px] sm:text-xs font-medium flex items-center justify-center gap-1 sm:gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Download className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{lt('PNG 저장', 'Save PNG', 'PNG保存')}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onPreviewStandalone(payload)}
                      disabled={Boolean(busyAction)}
                      className="h-9 sm:h-8 px-1.5 sm:px-2 min-w-0 rounded-lg bg-[var(--bg-hover)] hover:bg-[var(--bg-active)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] text-[11px] sm:text-xs font-medium flex items-center justify-center gap-1 sm:gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Eye className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{lt('미리보기', 'Preview', 'プレビュー')}</span>
                    </button>
                  </div>

                  {canUseNativeShare() && (
                    <button
                      type="button"
                      onClick={handleNativeShare}
                      disabled={Boolean(busyAction)}
                      className="w-full h-8 px-3 rounded-lg bg-[var(--bg-hover)] hover:bg-[var(--bg-active)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] text-xs font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Share2 className="w-3.5 h-3.5 shrink-0" />
                      <span>{lt('기기 공유 시트 열기', 'Open Device Share Sheet', '共有シートを開く')}</span>
                    </button>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
