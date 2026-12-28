import React, { useEffect, useState } from 'react';
import { ArrowRight, ArrowUpRight, ChevronDown } from 'lucide-react';
import {
  setLocalePreferenceMode,
  type SupportedLanguageCode,
} from '../i18n';
import { useLocaleText } from '../i18n/useLocaleText';
import landingHeroWorkspaceImg from '../assets/images/landing_hero_workspace_1798468291618.jpg';
import landingDualTimezoneImg from '../assets/images/landing_dual_timezone_1798468293189.jpg';
import landingEventRunsheetImg from '../assets/images/landing_event_runsheet_1798468292101.jpg';
import landingLocalVaultImg from '../assets/images/landing_local_vault_1798468292421.jpg';

interface LandingPageViewProps {
  onLaunchApp: () => void;
}

interface PillarItem {
  number: string;
  title: string;
  subtitle: string;
  description: string;
  image: string;
  alt: string;
  meta: string;
}

interface AdvantageItem {
  index: string;
  title: string;
  body: string;
  detail: string;
}

interface FaqItem {
  question: string;
  answer: string;
}

export const LandingPageView: React.FC<LandingPageViewProps> = ({ onLaunchApp }) => {
  const { lang, lt } = useLocaleText();
  const [openFaqIdx, setOpenFaqIdx] = useState<number>(0);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
    document.title = lt(
      '바이브 캘린더 – 암호화 듀얼 타임존·행사 런시트 캘린더',
      'Vibe Calendar – Encrypted Dual Timezone & Event Planner',
      'バイブカレンダー – 暗号化・デュアルタイムゾーン予定管理'
    );
  }, [lang, lt]);

  const specs = [
    {
      value: lt('20개국', '20 Countries', '20か国'),
      label: lt('시간대 자동 감지 공휴일 오버레이', 'Auto-detected holiday overlays', '時間帯自動検出の祝日表示'),
    },
    {
      value: 'E2EE',
      label: lt('브라우저 로컬 암호화 볼트 · PIN/생체인증', 'Local-first vault with PIN & biometrics', 'ローカル暗号化・PIN/生体認証'),
    },
    {
      value: lt('한·영·일', 'KO · EN · JA', '日・韓・英'),
      label: lt('다국어 UI · 음성 · AI 컨시어지', 'Multilingual UI, voice & AI concierge', '多言語UI・音声・AIコンシェルジュ'),
    },
    {
      value: 'ICS · PDF',
      label: lt('표준 내보내기 · CalDAV 동기화', 'Standard export & CalDAV sync', '標準書き出し・CalDAV同期'),
    },
  ];

  const pillars: PillarItem[] = [
    {
      number: '01.',
      title: lt(
        '듀얼 타임존과 다국가 공휴일을 한 화면에',
        'Dual Time Zones & Multi-Country Holidays',
        'デュアルタイムゾーンと多国祝日をひと目で'
      ),
      subtitle: lt(
        '해외 출장과 국제 협업에 맞춘 시간축 설계',
        'Built for cross-border teams and international travel',
        '海外出張や国際プロジェクトのための時間軸設計'
      ),
      description: lt(
        '주간·일간 타임라인에 기준 시간대와 보조 시간대를 나란히 표시해 시차를 암산할 필요가 없습니다. 현재 시간대 기준으로 공휴일을 자동 감지하고, 한국·인도네시아·일본 등 여러 국가의 공휴일을 동시에 읽기 전용으로 겹쳐 볼 수 있습니다.',
        'Read primary and secondary time zones side by side on week and day timelines without mental conversion. Public holidays detect automatically from your time zone, and you can overlay multiple countries simultaneously as a quiet read-only layer.',
        '週間・日間タイムラインに基準時間帯と補助時間帯を並べて表示し、時差計算の手間をなくします。現在の時間帯から祝日を自動検出し、韓国・インドネシア・日本など複数国の祝日を同時に読み取り専用で重ねて確認できます。'
      ),
      image: landingDualTimezoneImg,
      alt: lt(
        '해질녘 두 도시를 연결하는 고층 창밖 스카이라인',
        'Twilight architectural skyline representing dual time zone coordination',
        '夕暮れの都市スカイライン越しに見るデュアルタイムゾーンの連携イメージ'
      ),
      meta: lt('시간대 자동 전환 · 20개국 공휴일 캐시 · 기념일 선택 표시', 'Auto timezone switch · 20-country cache · Optional observances', '時間帯自動切替・20か国キャッシュ・記念日選択表示'),
    },
    {
      number: '02.',
      title: lt(
        '행사 준비부터 현장 운영까지 이어지는 런시트',
        'Operations Runsheets & Project Comparison',
        '企画準備から現場運営までつながるランシート'
      ),
      subtitle: lt(
        '복잡한 일정을 공정 단위로 정렬하고 리포트로 출력',
        'Organize multi-step milestones and print field-ready briefs',
        '複雑な工程をプロジェクト単位で整理し、資料として出力'
      ),
      description: lt(
        '월·주·일간 캘린더와 공정 런시트 뷰를 한 번에 오갑니다. 일정마다 체크리스트, 담당자 메모, 현장 주소와 지도 바로가기 링크를 담고 여러 프로젝트를 겹쳐 일정 충돌을 즉시 파악한 뒤 A4 PDF나 ICS로 내보낼 수 있습니다.',
        'Switch instantly between Month, Week, Day, and Operations Runsheet views. Attach checklists, partner notes, and quick map links to every event, compare overlapping projects, and export crisp A4 PDF briefs or ICS files.',
        '月間・週間・日間カレンダーと工程ランシートを瞬時に切り替えられます。各予定にチェックリスト、担当者メモ、会場リンクをまとめ、複数プロジェクトの重複を確認してA4 PDFやICS形式で書き出せます。'
      ),
      image: landingEventRunsheetImg,
      alt: lt(
        '개막 직전의 차분한 국제 컨퍼런스 강당과 콘솔 데스크',
        'Quiet international conference auditorium and minimalist control desk',
        '開演前の静かな国際カンファレンス会場と進行デスク'
      ),
      meta: lt('공정 런시트 · 다중 프로젝트 비교 · 다크/화이트 PDF 출력', 'Ops runsheet · Multi-project compare · Dark/Light PDF export', '工程ランシート・複数プロジェクト比較・PDF出力'),
    },
    {
      number: '03.',
      title: lt(
        '로컬 우선 암호화 볼트와 간편 공유',
        'Local-First Encrypted Vault & SharePass',
        'ローカル優先の暗号化保管庫とSharePass'
      ),
      subtitle: lt(
        '민감한 일정은 기기 안에, 협업은 필요한 링크만',
        'Keep sensitive schedules on your device and share only what you choose',
        '機密予定は端末内に保護し、必要な範囲だけをリンクで共有'
      ),
      description: lt(
        '필수 회원가입 없이 게스트 모드로 바로 시작하거나, 브라우저 안에 E2EE 암호화 볼트를 만들어 빠른 PIN과 생체인증으로 잠글 수 있습니다. 외부 파트너와 함께 봐야 할 일정만 암호화된 SharePass 링크로 실시간 공유하세요.',
        'Start immediately in guest mode with no mandatory sign-up, or lock your schedule inside a browser-local encrypted vault using Quick PIN and biometrics. When collaborating, generate an encrypted SharePass link for real-time co-editing.',
        '会員登録なしでゲストモードからすぐに使い始められます。ブラウザ内にローカル暗号化ボルトを作成し、PINや生体認証で保護。外部パートナーと共有する予定だけを暗号化SharePassリンクでリアルタイム共同編集できます。'
      ),
      image: landingLocalVaultImg,
      alt: lt(
        '매트한 흑색 알루미늄 큐브와 스모크 유리 프리즘으로 표현한 보안 구조',
        'Matte obsidian anodized aluminum block and smoked glass prism representing calm local encryption',
        'マットな黒色アルミブロックとスモークガラスによる静謐なセキュリティの造形'
      ),
      meta: lt('자동 잠금 · 생체인증 지원 · 제로 지식 실시간 공동편집', 'Auto-lock · Biometrics ready · Zero-knowledge live co-editing', '自動ロック・生体認証対応・ゼロ知識ライブ共同編集'),
    },
  ];

  const advantages: AdvantageItem[] = [
    {
      index: '01',
      title: lt(
        '멀티모달 AI 컨시어지 · 로컬 AI 선택 가능',
        'Multimodal AI Concierge with Local Model Option',
        'マルチモーダルAIとローカルモデルの選択'
      ),
      body: lt(
        '초대장 사진, PDF 타임테이블, CSV/엑셀 표, 회의록, 음성 메모를 올리면 여러 일정을 한 번에 구조화해 등록합니다. 클라우드 AI가 부담스럽다면 Ollama나 WebLLM 같은 로컬 AI로 전환해 기기 내부에서 처리할 수 있습니다.',
        'Drop invitation photos, PDF timetables, spreadsheets, meeting notes, or voice memos to extract multiple structured events in one pass. Prefer keeping prompts on-device? Switch to local Ollama or WebLLM models anytime.',
        '招待状の画像、PDFタイムテーブル、CSV表、議事録、音声メモから複数の予定を一括で構造化登録できます。クラウド送信を避けたい場合はOllamaやWebLLMなどのローカルAIに切り替えて利用可能です。'
      ),
      detail: lt('한국어·영어·일본어 자동 응답 및 자연스러운 음성 읽기', 'KO · EN · JA responses with natural neural speech playback', '日・韓・英の自動応答および自然な音声読み上げ'),
    },
    {
      index: '02',
      title: lt(
        '계정 요구 없는 실시간 협업과 브리핑 패스',
        'No-Signup Real-Time Collab & Briefing Passes',
        'アカウント不要のリアルタイム共同編集とブリーフィング'
      ),
      body: lt(
        '협력사나 연사에게 별도 서비스 가입을 요청할 필요가 없습니다. 공유 링크 하나만으로 깔끔하게 정리된 일정 브리핑 패스를 전달하거나, 암호화된 실시간 워크스페이스에서 시간대와 런시트를 함께 수정할 수 있습니다.',
        'No need to ask external vendors or speakers to create another account. Send a clean read-only briefing pass or invite them into an encrypted live workspace to adjust timelines and runsheets together.',
        '協力会社や登壇者に新しいアカウント作成を求める必要はありません。共有リンクひとつで予定ブリーフィングを届けたり、暗号化されたリアルタイム空間でタイムラインを共同編集できます。'
      ),
      detail: lt('단일 일정 · 프로젝트 전체 공유 지원', 'Share a single event or an entire project timeline', '単一予定・プロジェクト全体の共有に対応'),
    },
    {
      index: '03',
      title: lt(
        '오프라인 현장 앱(PWA)과 개방형 표준 호환',
        'Offline-Ready Field App & Open Standards',
        'オフライン対応PWAとオープン標準互換'
      ),
      body: lt(
        '데스크톱과 모바일 홈 화면에 설치해 네트워크가 불안정한 전시장이나 이동 중에도 일정을 확인할 수 있습니다. 표준 ICS 가져오기·내보내기, 워크스페이스 JSON 백업, CalDAV 동기화로 데이터가 특정 플랫폼에 묶이지 않습니다.',
        'Install as a lightweight PWA on desktop or mobile to access schedules even on flaky venue Wi-Fi. Standard ICS import/export, workspace JSON backups, and CalDAV sync keep your schedule portable.',
        'デスクトップやモバイルにPWAとしてインストールすれば、電波の不安定な会場や移動中でも予定を確認できます。標準ICS入出力、JSONバックアップ、CalDAV同期でデータの自由度を保ちます。'
      ),
      detail: lt('리마인더 로컬 알림 · 15분 단위 드래그 정렬', 'Local reminders · 15-minute snap drag scheduling', 'ローカル通知・15分単位のドラッグ調整'),
    },
    {
      index: '04',
      title: lt(
        '장시간 계획에 맞춘 절제된 다크 인터페이스',
        'Calm High-Density Obsidian Interface',
        '長時間の計画業務に寄り添う静かなダークUI'
      ),
      body: lt(
        '화려한 장식을 덜어내고 일정 제목, 시간, 충돌 경고, 체크리스트 진행률만 선명하게 남겼습니다. 데스크톱에서는 우측 드로워와 키보드 단축키(M·W·D·O·⌘K)로 빠르게 조작하고, 모바일에서는 하단 시트와 월간 어젠다로 한 손에 확인합니다.',
        'Visual noise stays out of the way so titles, times, conflicts, and checklist progress read cleanly. Desktop pairs a right-hand detail drawer with fast shortcuts (M, W, D, O, ⌘K), while mobile uses a bottom sheet and thumb-friendly agenda.',
        '余計な装飾を削ぎ落とし、予定タイトル、時間、重複、チェック進捗だけを明瞭に表示します。デスクトップは右ドロワーとショートカット操作、モバイルはボトムシートと片手操作アジェンダに最適化しました。'
      ),
      detail: lt('실행 취소·다시 실행 히스토리 · 충돌 일정 자동 재배치', 'Undo/redo change history · Automatic conflict rebalancing', '変更履歴のやり直し・重複予定の自動再配置'),
    },
  ];

  const faqs: FaqItem[] = [
    {
      question: lt(
        '회원가입 없이 무료로 바로 사용할 수 있나요?',
        'Can I start using it right away without creating an account?',
        'アカウント登録なしで無料で始められますか？'
      ),
      answer: lt(
        '네. 게스트 모드로 열자마자 모든 기본 캘린더·런시트·공휴일·내보내기 기능을 바로 사용할 수 있습니다. 민감한 일정을 분리 보관하고 싶을 때 브라우저 로컬 암호화 볼트를 추가하면 됩니다.',
        'Yes. Open the workspace in guest mode and use calendar views, runsheets, holidays, and exports immediately. When you want stronger protection, create a browser-local encrypted vault anytime.',
        'はい。ゲストモードのままカレンダー表示、ランシート、祝日表示、各種書き出しをすぐにお使いいただけます。必要に応じてブラウザ内に暗号化ボルトを追加できます。'
      ),
    },
    {
      question: lt(
        '내 일정 데이터는 어디에 저장되고 보호되나요?',
        'Where are my schedules stored and how are they protected?',
        '予定データはどこに保存され、どのように保護されますか？'
      ),
      answer: lt(
        '일정은 브라우저 로컬 저장소를 기본으로 동작합니다. 암호화 볼트를 활성화하면 마스터 암호·빠른 PIN·생체인증으로 잠기며, AI 질의나 실시간 협업처럼 사용자가 직접 실행한 기능 외에는 외부 서버로 일정을 보내지 않습니다.',
        'Your schedules live local-first inside your browser. With an encrypted vault enabled, data is locked behind your passphrase, Quick PIN, or biometrics. Nothing leaves your device unless you actively invoke features like cloud AI or SharePass collaboration.',
        '予定データはブラウザのローカル領域を基本として保存されます。暗号化ボルトを有効にするとパスフレーズ・PIN・生体認証で保護され、クラウドAIや共同編集を明示的に利用しない限り外部へ送信されません。'
      ),
    },
    {
      question: lt(
        '국가별 공휴일은 어떻게 표시되나요?',
        'How does automatic public holiday display work?',
        '国別の祝日はどのように表示されますか？'
      ),
      answer: lt(
        '기기 시간대를 바탕으로 현재 국가의 공휴일을 자동 추정해 표시합니다. 우측 상단 설정에서 한국·인도네시아·일본·미국 등 20개국 중 여러 나라를 동시에 켜고 끌 수 있으며, 내 일정 데이터는 변경되지 않는 읽기 전용 레이어로 동작합니다.',
        'Holidays are detected automatically from your time zone. Open Settings to toggle on multiple countries from 20 supported regions at once. They render as a read-only overlay cached per year, never modifying your personal events.',
        '端末の時間帯をもとに現在の国の祝日を自動検出します。右上の設定から20か国のうち複数の国を同時に重ねて表示でき、予定データは変更されない読み取り専用レイヤーとして動作します。'
      ),
    },
    {
      question: lt(
        '기존 일정 파일을 가져오거나 백업할 수 있나요?',
        'Can I import existing schedules or export backups?',
        '既存の予定ファイルの読み込みやバックアップは可能ですか？'
      ),
      answer: lt(
        '네. 표준 ICS 파일 가져오기·내보내기, 전체 워크스페이스 JSON 백업/복원, 월간·주간 A4 PDF 리포트 저장, CalDAV 양방향 동기화를 모두 지원합니다.',
        'Yes. Standard ICS import/export, full JSON workspace backup and restore, A4 PDF monthly/weekly schedule reports, and CalDAV synchronization are all built in.',
        'はい。標準ICSファイルの読み込み・書き出し、JSONバックアップと復元、A4 PDFレポート出力、CalDAV同期すべてに対応しています。'
      ),
    },
  ];

  const handleSelectLanguage = (code: SupportedLanguageCode) => {
    setLocalePreferenceMode(code);
  };

  return (
    <div className="min-h-dvh w-full bg-[var(--bg-canvas)] text-[var(--text-primary)] font-sans selection:bg-white/20 selection:text-white">
      {/* Top Bar — Strict 3-zone contract */}
      <header className="sticky top-0 z-40 h-14 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]/90 backdrop-blur-md">
        <div className="max-w-[1200px] mx-auto h-full px-5 md:px-8 flex items-center justify-between gap-8">
          {/* Zone 1: Single text element wordmark */}
          <a
            href="#top"
            className="text-[15px] font-semibold tracking-tight text-[var(--text-primary)] whitespace-nowrap shrink-0"
          >
            {lt('바이브 캘린더', 'Vibe Calendar', 'バイブカレンダー')}
          </a>

          {/* Zone 2: 4 concise single-line nav links */}
          <nav
            aria-label={lt('페이지 탐색', 'Page navigation', 'ページ内ナビゲーション')}
            className="hidden md:flex items-center gap-7 text-[13px] font-medium text-[var(--text-secondary)]"
          >
            <a
              href="#features"
              className="hover:text-[var(--text-primary)] transition-colors duration-150 whitespace-nowrap shrink-0"
            >
              {lt('주요 기능', 'Capabilities', '主な機能')}
            </a>
            <a
              href="#advantages"
              className="hover:text-[var(--text-primary)] transition-colors duration-150 whitespace-nowrap shrink-0"
            >
              {lt('차별점', 'Why It Works', '特長')}
            </a>
            <a
              href="#security"
              className="hover:text-[var(--text-primary)] transition-colors duration-150 whitespace-nowrap shrink-0"
            >
              {lt('보안 원칙', 'Privacy', 'セキュリティ')}
            </a>
            <a
              href="#faq"
              className="hover:text-[var(--text-primary)] transition-colors duration-150 whitespace-nowrap shrink-0"
            >
              {lt('질문', 'FAQ', 'よくある質問')}
            </a>
          </nav>

          {/* Zone 3: 1 primary action */}
          <button
            type="button"
            onClick={onLaunchApp}
            className="h-9 px-4 rounded-lg bg-[var(--text-primary)] text-[var(--bg-canvas)] text-[13px] font-semibold hover:opacity-90 active:scale-[0.98] transition-all duration-150 cursor-pointer whitespace-nowrap shrink-0 inline-flex items-center gap-1.5"
          >
            <span>{lt('캘린더 열기', 'Open Calendar', 'カレンダーを開く')}</span>
            <ArrowRight className="w-3.5 h-3.5 shrink-0" strokeWidth={2} />
          </button>
        </div>
      </header>

      <main id="top">
        {/* Hero Section */}
        <section className="max-w-[1200px] mx-auto px-5 md:px-8 pt-10 md:pt-14 pb-16 md:pb-24">
          <div className="relative w-full aspect-[16/9] min-h-[340px] md:min-h-[480px] max-h-[640px] rounded-2xl overflow-hidden border border-[var(--border-subtle)] bg-gradient-to-br from-[#131722] via-[#0e1118] to-[#0a0c10]">
            <img
              src={landingHeroWorkspaceImg}
              alt={lt(
                '고요한 다크 톤 워크스페이스와 대형 모니터',
                'Calm dark architectural workspace with widescreen monitor',
                '静かなダークトーンのワークスペースとワイドモニター'
              )}
              referrerPolicy="no-referrer"
              loading="eager"
              decoding="async"
              className="w-full h-full object-cover object-center opacity-90"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-t from-[#0a0c10] via-[#0a0c10]/65 to-[#0a0c10]/20"
            />

            <div className="absolute inset-0 flex flex-col justify-end p-6 sm:p-10 md:p-14">
              <div className="max-w-3xl space-y-4 md:space-y-5">
                <p className="text-[12px] md:text-[13px] text-[var(--text-secondary)] tracking-wide">
                  {lt(
                    '로컬 우선 암호화 캘린더 · 듀얼 타임존 · 행사 런시트',
                    'Local-First Encrypted Calendar · Dual Time Zones · Event Runsheets',
                    'ローカル優先暗号化カレンダー · デュアルタイムゾーン · イベント進行表'
                  )}
                </p>

                <h1
                  style={{
                    fontSize: 'clamp(2rem, 4.2vw, 3.6rem)',
                    textWrap: 'balance',
                  }}
                  className="font-semibold leading-[1.12] tracking-[-0.025em] text-[#f8fafc]"
                >
                  {lt(
                    '복잡한 일정과 행사 공정을 한 화면에서 차분하게',
                    'Complex schedules and event runsheets, kept calm in one workspace',
                    '複雑な予定とイベント工程を、ひとつの静かなワークスペースで'
                  )}
                </h1>

                <p className="max-w-2xl text-[15px] md:text-[16px] leading-[1.65] text-[#cbd5e1]">
                  {lt(
                    '다지역 시차 확인부터 국가별 공휴일, 체크리스트가 붙은 런시트, 암호화된 실시간 공유, 선택형 AI 일정 정리까지. 필수 가입 없이 브라우저에서 바로 시작하는 실무형 캘린더입니다.',
                    'Track cross-border time zones, automatic country holidays, field-ready runsheets, encrypted live sharing, and optional AI scheduling — right in your browser with no mandatory sign-up.',
                    '複数地域の時差確認、国別祝日の自動表示、チェックリスト付きランシート、暗号化ライブ共有、選択式AI予定整理まで。アカウント登録なしでブラウザからすぐに使える実務向けカレンダーです。'
                  )}
                </p>

                <div className="pt-2 flex flex-wrap items-center gap-4">
                  <button
                    type="button"
                    onClick={onLaunchApp}
                    className="h-11 px-6 rounded-lg bg-[var(--text-primary)] text-[var(--bg-canvas)] text-[14px] font-semibold hover:opacity-90 active:scale-[0.98] transition-all duration-150 cursor-pointer whitespace-nowrap inline-flex items-center gap-2"
                  >
                    <span>{lt('지금 바로 시작하기', 'Start Planning Now', '今すぐ始める')}</span>
                    <ArrowRight className="w-4 h-4 shrink-0" strokeWidth={2} />
                  </button>
                  <a
                    href="#features"
                    className="h-11 px-2 text-[14px] font-medium text-[#e2e8f0] hover:text-white underline underline-offset-4 decoration-white/30 hover:decoration-white transition-colors inline-flex items-center whitespace-nowrap"
                  >
                    {lt('주요 기능 살펴보기', 'Explore capabilities', '主な機能を見る')}
                  </a>
                </div>
              </div>
            </div>
          </div>

          {/* 4-column unboxed spec strip below hero */}
          <div className="mt-10 pt-8 border-t border-[var(--border-subtle)] grid grid-cols-2 lg:grid-cols-4 gap-x-8 gap-y-6">
            {specs.map((spec) => (
              <div key={spec.value} className="space-y-1">
                <p className="text-[20px] md:text-[22px] font-semibold tracking-tight text-[var(--text-primary)] tabular-nums">
                  {spec.value}
                </p>
                <p className="text-[13px] text-[var(--text-secondary)] leading-snug">
                  {spec.label}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Core Capabilities — Asymmetric Editorial Layout */}
        <section
          id="features"
          className="max-w-[1200px] mx-auto px-5 md:px-8 py-16 md:py-24 border-t border-[var(--border-subtle)] space-y-14 md:space-y-20"
        >
          <div className="max-w-2xl space-y-3">
            <p className="text-[12px] text-[var(--text-muted)] tracking-wide">
              {lt('핵심 기능', 'Core Capabilities', '主な機能')}
            </p>
            <h2
              style={{ textWrap: 'balance' }}
              className="text-[26px] md:text-[36px] font-semibold tracking-[-0.02em] leading-[1.2] text-[var(--text-primary)]"
            >
              {lt(
                '일정 한 칸에 머물지 않고, 준비와 실행까지 연결합니다',
                'More than date cells — built to connect planning with execution',
                '単なる予定枠ではなく、準備から当日運営までをつなげます'
              )}
            </h2>
          </div>

          {/* Marquee Feature 01 — Full-width balanced 2-column split */}
          <article className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
            <div className="lg:col-span-7 aspect-[4/3] lg:aspect-auto lg:min-h-[400px] rounded-2xl overflow-hidden border border-[var(--border-subtle)] bg-[#111520]">
              <img
                src={pillars[0].image}
                alt={pillars[0].alt}
                referrerPolicy="no-referrer"
                loading="lazy"
                decoding="async"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="lg:col-span-5 flex flex-col justify-between py-1 space-y-6">
              <div className="space-y-4">
                <p className="text-[13px] text-[var(--text-muted)] tabular-nums">
                  {pillars[0].number} {pillars[0].subtitle}
                </p>
                <h3
                  style={{ textWrap: 'balance' }}
                  className="text-[24px] md:text-[28px] font-semibold tracking-[-0.02em] leading-[1.25] text-[var(--text-primary)]"
                >
                  {pillars[0].title}
                </h3>
                <p className="text-[15px] leading-[1.72] text-[var(--text-secondary)]">
                  {pillars[0].description}
                </p>
              </div>
              <p className="pt-5 border-t border-[var(--border-subtle)] text-[12px] text-[var(--text-muted)]">
                {pillars[0].meta}
              </p>
            </div>
          </article>

          {/* Features 02 & 03 — Editorial 2-column paired bento */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8 md:gap-10">
            {pillars.slice(1).map((pillar) => (
              <article
                key={pillar.number}
                className="flex flex-col rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden"
              >
                <div className="aspect-[4/3] w-full overflow-hidden bg-[#111520] border-b border-[var(--border-subtle)]">
                  <img
                    src={pillar.image}
                    alt={pillar.alt}
                    referrerPolicy="no-referrer"
                    loading="lazy"
                    decoding="async"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="flex-1 p-6 md:p-8 flex flex-col justify-between gap-6">
                  <div className="space-y-3">
                    <p className="text-[12px] text-[var(--text-muted)] tabular-nums">
                      {pillar.number} {pillar.subtitle}
                    </p>
                    <h3 className="text-[21px] md:text-[23px] font-semibold tracking-[-0.015em] leading-[1.3] text-[var(--text-primary)]">
                      {pillar.title}
                    </h3>
                    <p className="text-[15px] leading-[1.7] text-[var(--text-secondary)]">
                      {pillar.description}
                    </p>
                  </div>
                  <p className="pt-4 border-t border-[var(--border-subtle)] text-[12px] text-[var(--text-muted)]">
                    {pillar.meta}
                  </p>
                </div>
              </article>
            ))}
          </div>
        </section>

        {/* Advantages / Differentiators — Hairline-divided editorial rows */}
        <section
          id="advantages"
          className="max-w-[1200px] mx-auto px-5 md:px-8 py-16 md:py-24 border-t border-[var(--border-subtle)]"
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
            <div className="lg:col-span-4 space-y-3 lg:sticky lg:top-24">
              <p className="text-[12px] text-[var(--text-muted)] tracking-wide">
                {lt('장점과 차별점', 'Distinctive Advantages', '特長と強み')}
              </p>
              <h2
                style={{ textWrap: 'balance' }}
                className="text-[26px] md:text-[32px] font-semibold tracking-[-0.02em] leading-[1.22] text-[var(--text-primary)]"
              >
                {lt(
                  '실무에서 자주 부딪히는 번거로움을 구조적으로 줄였습니다',
                  'Designed around the real friction points of daily scheduling',
                  '日々の調整業務で生じる手間を根本から減らしました'
                )}
              </h2>
              <p className="text-[15px] leading-[1.7] text-[var(--text-secondary)] pt-1">
                {lt(
                  '복잡한 설정 없이 열어서 바로 쓸 수 있고, 필요할 때만 확장 기능과 AI를 꺼내 쓰는 차분한 워크플로를 지향합니다.',
                  'Open it and work immediately. Enable AI, sync, or encrypted sharing only when your workflow actually calls for them.',
                  '複雑な初期設定なしですぐに開いて使え、AIや同期、暗号化共有は必要なときにだけ呼び出せる静かな設計です。'
                )}
              </p>
            </div>

            <div className="lg:col-span-8 divide-y divide-[var(--border-subtle)] border-t border-b border-[var(--border-subtle)]">
              {advantages.map((item) => (
                <div
                  key={item.index}
                  className="py-7 md:py-8 grid grid-cols-1 sm:grid-cols-12 gap-3 sm:gap-6 items-baseline"
                >
                  <span className="sm:col-span-1 text-[13px] font-medium text-[var(--text-muted)] tabular-nums">
                    {item.index}
                  </span>
                  <div className="sm:col-span-11 space-y-2.5">
                    <h3 className="text-[19px] md:text-[20px] font-semibold tracking-[-0.015em] text-[var(--text-primary)]">
                      {item.title}
                    </h3>
                    <p className="text-[15px] leading-[1.72] text-[var(--text-secondary)]">
                      {item.body}
                    </p>
                    <p className="text-[12px] text-[var(--text-muted)] pt-0.5">
                      {item.detail}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Privacy & Architecture */}
        <section
          id="security"
          className="max-w-[1200px] mx-auto px-5 md:px-8 py-16 md:py-24 border-t border-[var(--border-subtle)]"
        >
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-7 sm:p-10 md:p-12 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
            <div className="lg:col-span-5 space-y-3">
              <p className="text-[12px] text-[var(--text-muted)] tracking-wide">
                {lt('보안 및 데이터 원칙', 'Privacy & Data Ownership', 'セキュリティとデータ管理')}
              </p>
              <h2
                style={{ textWrap: 'balance' }}
                className="text-[24px] md:text-[30px] font-semibold tracking-[-0.02em] leading-[1.24] text-[var(--text-primary)]"
              >
                {lt(
                  '내 일정의 주도권은 언제나 사용자 기기에 있습니다',
                  'Your schedule always stays under your control',
                  '予定データの主導権は、常にあなたの端末にあります'
                )}
              </h2>
            </div>

            <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-6 text-[14px] leading-[1.68] text-[var(--text-secondary)]">
              <div className="space-y-1.5">
                <h3 className="text-[15px] font-semibold text-[var(--text-primary)]">
                  {lt('로컬 우선 저장', 'Local-First Storage', 'ローカル優先保存')}
                </h3>
                <p>
                  {lt(
                    '기본 일정은 브라우저 내부에 저장되어 서버 장애나 오프라인 환경에서도 즉시 열람하고 수정할 수 있습니다.',
                    'Core schedules stay inside your browser, keeping reads and edits instant even offline.',
                    '基本的な予定はブラウザ内に保存されるため、オフライン環境でも即座に確認・編集できます。'
                  )}
                </p>
              </div>
              <div className="space-y-1.5">
                <h3 className="text-[15px] font-semibold text-[var(--text-primary)]">
                  {lt('E2EE 암호화 볼트', 'Encrypted Vault', 'E2EE暗号化ボルト')}
                </h3>
                <p>
                  {lt(
                    '민감한 일정과 프로젝트는 마스터 암호, 빠른 PIN, 기기 생체인증(Face ID·Touch ID·지문)으로 잠가 보호합니다.',
                    'Lock sensitive schedules behind a passphrase, Quick PIN, or device biometrics.',
                    '重要な予定はパスフレーズ、クイックPIN、生体認証（Face ID・Touch ID・指紋）で保護できます。'
                  )}
                </p>
              </div>
              <div className="space-y-1.5">
                <h3 className="text-[15px] font-semibold text-[var(--text-primary)]">
                  {lt('선택형 네트워크 연동', 'Opt-In Network Features', 'オプトインの通信機能')}
                </h3>
                <p>
                  {lt(
                    'AI 일정 분석, 외부 CalDAV 동기화, 공휴일 피드, SharePass 공유는 사용자가 켜고 실행할 때만 작동합니다.',
                    'Cloud AI, CalDAV sync, holiday feeds, and SharePass links only run when you enable or invoke them.',
                    'AI分析、CalDAV同期、祝日フィード、SharePass共有はユーザーが有効にしたときだけ動作します。'
                  )}
                </p>
              </div>
              <div className="space-y-1.5">
                <h3 className="text-[15px] font-semibold text-[var(--text-primary)]">
                  {lt('자유로운 이동성', 'Clean Portability', '高いデータポータビリティ')}
                </h3>
                <p>
                  {lt(
                    '언제든지 ICS 파일, 워크스페이스 JSON 백업, 인쇄용 A4 PDF 리포트로 전체 일정을 꺼내 보관할 수 있습니다.',
                    'Export everything anytime as standard ICS files, JSON backups, or printable A4 PDF briefs.',
                    'いつでも標準ICS、JSONバックアップ、印刷用A4 PDFレポートとして全予定を取り出せます。'
                  )}
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section
          id="faq"
          className="max-w-[1200px] mx-auto px-5 md:px-8 py-16 md:py-24 border-t border-[var(--border-subtle)]"
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12">
            <div className="lg:col-span-4 space-y-2.5">
              <p className="text-[12px] text-[var(--text-muted)] tracking-wide">
                {lt('자주 묻는 질문', 'Frequently Asked Questions', 'よくある質問')}
              </p>
              <h2 className="text-[24px] md:text-[30px] font-semibold tracking-[-0.02em] leading-[1.25] text-[var(--text-primary)]">
                {lt('시작하기 전에 궁금한 점', 'Before you open the workspace', 'ご利用前によくあるご質問')}
              </h2>
            </div>

            <div className="lg:col-span-8 divide-y divide-[var(--border-subtle)] border-t border-b border-[var(--border-subtle)]">
              {faqs.map((item, idx) => {
                const isOpen = openFaqIdx === idx;
                return (
                  <div key={item.question}>
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => setOpenFaqIdx(isOpen ? -1 : idx)}
                      className="w-full py-5 flex items-center justify-between gap-4 text-left cursor-pointer group"
                    >
                      <span className="text-[15px] md:text-[16px] font-medium text-[var(--text-primary)] group-hover:text-white transition-colors">
                        {item.question}
                      </span>
                      <ChevronDown
                        className={`w-4 h-4 text-[var(--text-muted)] shrink-0 transition-transform duration-200 ${
                          isOpen ? 'rotate-180' : ''
                        }`}
                        strokeWidth={1.8}
                      />
                    </button>
                    {isOpen && (
                      <p className="pb-6 pr-8 text-[14px] md:text-[15px] leading-[1.72] text-[var(--text-secondary)]">
                        {item.answer}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Closing Conversion Section */}
        <section className="max-w-[1200px] mx-auto px-5 md:px-8 pt-10 pb-20 md:pb-28">
          <div className="pt-14 border-t border-[var(--border-subtle)] flex flex-col md:flex-row md:items-end justify-between gap-8">
            <div className="max-w-xl space-y-3">
              <h2
                style={{ textWrap: 'balance' }}
                className="text-[26px] md:text-[36px] font-semibold tracking-[-0.02em] leading-[1.2] text-[var(--text-primary)]"
              >
                {lt(
                  '복잡한 가입 없이, 지금 바로 다음 일정을 정리해 보세요',
                  'No account wall. Open the workspace and plan your next schedule.',
                  '面倒な登録なしで、次の予定を今すぐ整理してみませんか'
                )}
              </h2>
              <p className="text-[15px] text-[var(--text-secondary)] leading-relaxed">
                {lt(
                  '게스트 모드로 즉시 체험하거나 로컬 암호화 볼트를 만들어 오래 보관할 수 있습니다.',
                  'Explore instantly in guest mode or create a local encrypted vault when you are ready.',
                  'ゲストモードですぐに試せるほか、ローカル暗号化ボルトで長期保管もできます。'
                )}
              </p>
            </div>
            <button
              type="button"
              onClick={onLaunchApp}
              className="h-12 px-7 rounded-lg bg-[var(--text-primary)] text-[var(--bg-canvas)] text-[14px] font-semibold hover:opacity-90 active:scale-[0.98] transition-all duration-150 cursor-pointer whitespace-nowrap shrink-0 inline-flex items-center justify-center gap-2 self-start md:self-auto"
            >
              <span>{lt('워크스페이스 열기', 'Open Workspace', 'ワークスペースを開く')}</span>
              <ArrowUpRight className="w-4 h-4 shrink-0" strokeWidth={2} />
            </button>
          </div>
        </section>
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        <div className="max-w-[1200px] mx-auto px-5 md:px-8 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6 text-[13px] text-[var(--text-muted)]">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <span className="font-semibold text-[var(--text-primary)] whitespace-nowrap">
              {lt('바이브 캘린더', 'Vibe Calendar', 'バイブカレンダー')}
            </span>
            <span aria-hidden="true">·</span>
            <a href="#features" className="hover:text-[var(--text-primary)] transition-colors whitespace-nowrap">
              {lt('주요 기능', 'Capabilities', '主な機能')}
            </a>
            <a href="#advantages" className="hover:text-[var(--text-primary)] transition-colors whitespace-nowrap">
              {lt('차별점', 'Advantages', '特長')}
            </a>
            <a href="#security" className="hover:text-[var(--text-primary)] transition-colors whitespace-nowrap">
              {lt('보안 원칙', 'Privacy', 'セキュリティ')}
            </a>
            <a href="#faq" className="hover:text-[var(--text-primary)] transition-colors whitespace-nowrap">
              {lt('질문', 'FAQ', '質問')}
            </a>
          </div>

          <div
            className="flex items-center gap-1 p-0.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-hover)]"
            role="group"
            aria-label={lt('언어 선택', 'Language selector', '言語切り替え')}
          >
            {(['ko', 'en', 'ja'] as const).map((code) => {
              const isSelected = lang === code;
              return (
                <button
                  key={code}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => handleSelectLanguage(code)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    isSelected
                      ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] border border-[var(--border-subtle)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {code.toUpperCase()}
                </button>
              );
            })}
          </div>
        </div>
      </footer>
    </div>
  );
};
