import React, { useEffect, useState } from 'react';
import { Check, Copy, X } from 'lucide-react';
import { useLocaleText } from '../../i18n/useLocaleText';

export type LegalDrawerTab = 'disclaimer' | 'privacy' | 'opensource' | 'colophon';

interface LegalAndColophonDrawerProps {
  isOpen: boolean;
  initialTab?: LegalDrawerTab;
  onClose: () => void;
  onCopySuccess?: (message: string) => void;
}

import { CREATOR_ENTITY } from '../../constants/legal';
export { CREATOR_ENTITY };

export const LegalAndColophonDrawer: React.FC<LegalAndColophonDrawerProps> = ({
  isOpen,
  initialTab = 'disclaimer',
  onClose,
  onCopySuccess,
}) => {
  const { lt } = useLocaleText();
  const [activeTab, setActiveTab] = useState<LegalDrawerTab>(initialTab);
  const [copiedEmail, setCopiedEmail] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
    }
  }, [isOpen, initialTab]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown, { capture: true });
    return () => window.removeEventListener('keydown', handleKeyDown, { capture: true });
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleCopyEmail = async () => {
    try {
      await navigator.clipboard.writeText(CREATOR_ENTITY.email);
      setCopiedEmail(true);
      onCopySuccess?.(
        lt(
          `문의 이메일(${CREATOR_ENTITY.email})이 복사되었습니다.`,
          `Contact email (${CREATOR_ENTITY.email}) copied.`,
          `お問い合わせメール (${CREATOR_ENTITY.email}) をコピーしました。`
        )
      );
      setTimeout(() => setCopiedEmail(false), 2200);
    } catch {
      onCopySuccess?.(
        lt(
          `문의 이메일: ${CREATOR_ENTITY.email}`,
          `Contact email: ${CREATOR_ENTITY.email}`,
          `お問い合わせメール: ${CREATOR_ENTITY.email}`
        )
      );
    }
  };

  return (
    <div
      className="fixed inset-0 z-[80] flex justify-end bg-black/65 backdrop-blur-xs transition-opacity duration-150"
      role="dialog"
      aria-modal="true"
      aria-label={lt('법적 고지 및 제작 노트', 'Legal Notices & Atelier Colophon', '法的通知・制作ノート')}
      onClick={onClose}
    >
      <aside
        className="relative w-full max-w-xl h-dvh bg-[var(--bg-surface)] border-l border-[var(--border-subtle)] flex flex-col text-[var(--text-primary)] select-text"
        onClick={(e) => e.stopPropagation()}
      >
        {/* 상단 헤더 및 무테 탭 전환 */}
        <div className="px-6 sm:px-8 pt-6 pb-4 border-b border-[var(--border-subtle)] shrink-0">
          <div className="flex items-center justify-between gap-4">
            <span className="text-xs font-medium text-[var(--text-muted)] tracking-tight">
              {lt('바이브 캘린더 · 법적 고지 및 아틀리에 기록', 'Vibe Calendar · Legal Notices & Atelier Notes', 'バイブカレンダー · 法的通知・アトリエ記録')}
            </span>
            <button
              type="button"
              onClick={onClose}
              className="h-8 w-8 rounded-lg flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors duration-150 cursor-pointer"
              aria-label={lt('창 닫기', 'Close drawer', '閉じる')}
            >
              <X className="w-4 h-4" strokeWidth={1.65} />
            </button>
          </div>

          <nav
            className="mt-5 flex items-center gap-5 sm:gap-6 overflow-x-auto no-scrollbar"
            role="tablist"
            aria-label={lt('법적 고지 문서 선택', 'Select legal document', '法的文書を選択')}
          >
            {(
              [
                { id: 'disclaimer', label: lt('AI 보안·과금 면책고지', 'AI & Billing Disclaimer', 'AIセキュリティ・課金免責') },
                { id: 'privacy', label: lt('개인정보처리방침', 'Privacy Policy', 'プライバシーポリシー') },
                { id: 'opensource', label: lt('오픈소스 저작권 고지', 'Open Source Notice', 'オープンソース表記') },
                { id: 'colophon', label: lt('제작 노트', 'Colophon', '制作ノート') },
              ] as const
            ).map((tab) => {
              const isSelected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => setActiveTab(tab.id)}
                  className={`pb-2 text-sm transition-colors duration-150 border-b cursor-pointer whitespace-nowrap shrink-0 ${
                    isSelected
                      ? 'text-[var(--text-primary)] font-semibold border-[var(--text-primary)]'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-secondary)] font-normal border-transparent'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </nav>
        </div>

        {/* 본문 스크롤 영역 */}
        <div className="flex-1 overflow-y-auto px-6 sm:px-8 py-7 space-y-8 text-sm leading-relaxed text-[var(--text-secondary)]">
          {activeTab === 'disclaimer' && (
            <div className="space-y-7">
              <div>
                <h2 className="text-lg font-semibold text-[var(--text-primary)] tracking-tight">
                  {lt('AI API Key 보안 및 과금 책임 면책 고지', 'AI API Key Security & Billing Disclaimer', 'AI APIキーのセキュリティ及び課金責任に関する免責事項')}
                </h2>
                <p className="mt-2 text-xs text-[var(--text-muted)] tabular-nums">
                  {lt(`시행일: 2026. 10. 28 · 고지 주체: ${CREATOR_ENTITY.fullTitle}`, `Effective: Oct 28, 2026 · Publisher: ${CREATOR_ENTITY.fullTitle}`, `施行日: 2026. 10. 28 · 告知主体: ${CREATOR_ENTITY.fullTitle}`)}
                </p>
              </div>

              <section className="space-y-2">
                <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                  {lt('01. AI API Key 보안 관리 책임 및 면책', '01. Responsibility for AI API Key Security', '01. AI APIキーの管理責任および免責')}
                </h3>
                <p className="text-[var(--text-secondary)]">
                  {lt(
                    `본 애플리케이션의 클라우드 AI 에이전트 또는 외부 연동 기능을 사용할 때 적용되는 AI API Key, 엔드포인트 자격 증명 및 실행 환경의 보안 유지 책임은 전적으로 사용자(또는 배포 운영자) 본인에게 있습니다. 키 유출, 공용 기기 방치, 권한 오설정, 제3자 무단 호출로 인해 발생하는 보안 사고에 대하여 제작자(${CREATOR_ENTITY.fullTitle})는 어떠한 법적·기술적 보증이나 배상 책임도 부담하지 않습니다.`,
                    `You (or your deployment administrator) are solely responsible for securing any AI API keys, endpoint credentials, and execution environments used with cloud AI features. The creator (${CREATOR_ENTITY.fullTitle}) assumes no legal or technical liability for key leaks, shared-device exposure, misconfiguration, or unauthorized third-party usage.`,
                    `本アプリケーションのクラウドAI機能または外部連携機能で使用するAI APIキー、認証情報、および実行環境のセキュリティ管理責任はすべて利用者（または運用者）ご本人にあります。キー漏洩や不正利用等による損害について、制作者(${CREATOR_ENTITY.fullTitle})はいかなる法的・技術的保証や賠償責任も負いません。`
                  )}
                </p>
              </section>

              <section className="space-y-2">
                <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                  {lt('02. 클라우드 API 호출 및 과금(Billing) 책임 면책', '02. Cloud API Usage & Billing Disclaimer', '02. クラウドAPI呼び出し及び課金責任の免責')}
                </h3>
                <p className="text-[var(--text-secondary)]">
                  {lt(
                    '자연어 일정 생성, 문서·이미지·음성 멀티모달 첨부 분석, 실시간 웹 탐색(Grounding) 등 클라우드 AI 모델 호출 시 발생하는 토큰 사용료, 검색 API 호출료 및 일체의 클라우드 과금은 해당 API Key 또는 클라우드 프로젝트 계정의 소유자에게 직접 청구됩니다. 제작자는 사용자의 API 호출량, 요금 한도 초과, 예기치 않은 과금에 대해 일체의 금전적 책임을 지지 않으므로, 사용 전 반드시 클라우드 콘솔에서 예산 알림 및 할당량 제한(Quota Limit)을 직접 설정하시기 바랍니다.',
                    'Token fees, search grounding charges, and all cloud costs incurred from natural-language scheduling or multimodal analysis are billed directly to the API key or cloud project owner. Configure budget alerts and quota limits in your cloud console before use; the creator assumes zero financial responsibility for usage or overages.',
                    '自然言語による予定生成やマルチモーダル解析等で発生するクラウドAIモデルのトークン料金・検索API費用はすべてAPIキーまたはクラウドプロジェクト所有者に直接請求されます。利用前に必ずクラウドコンソールで予算アラートやクォータ制限を設定してください。'
                  )}
                </p>
              </section>

              <section className="space-y-2">
                <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                  {lt('03. AI 생성 공정 및 장소·일정 정보의 참고성', '03. Advisory Nature of AI-Generated Schedules & Venues', '03. AI生成スケジュール及び場所情報の参考性')}
                </h3>
                <p className="text-[var(--text-secondary)]">
                  {lt(
                    'AI 에이전트가 제안하는 D-Day 역산 공정, 시간대 변환, 개최 후보일 및 추천 장소 정보는 기획 편의를 돕기 위한 참고 자료이며 정확성·최신성·적합성을 보장하지 않습니다. 실제 대관 계약, 초청장 발송, 예산 집행 및 법적 의사결정 전 반드시 사용자가 원본 정보를 직접 검증해야 합니다.',
                    'Backward D-Day schedules, time zone conversions, candidate dates, and venue suggestions generated by AI are for planning reference only without warranty of accuracy or availability. Verify all details before signing contracts, sending invitations, or executing budgets.',
                    'AIが提案するD-Day逆算工程、タイムゾーン変換、候補日、場所情報は企画支援のための参考情報であり、正確性・最新性を保証しません。契約や案内送付、予算執行前に必ず元情報を直接ご確認ください。'
                  )}
                </p>
              </section>

              <section className="space-y-2">
                <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                  {lt('04. 무계정 AES-256-GCM 로컬 볼트 및 복구 불가 고지', '04. Account-Free Local Vault & Non-Recoverability', '04. アカウント不要 AES-256-GCM ローカルボールトと復元不可の告知')}
                </h3>
                <p className="text-[var(--text-secondary)]">
                  {lt(
                    '본 서비스는 마스터 복구 키나 중앙 계정 서버를 두지 않는 로컬 퍼스트 암호화 구조를 채택하고 있습니다. 설정한 PIN을 분실하거나 브라우저 사이트 데이터를 삭제할 경우 제작자를 포함한 누구도 암호화된 일정을 복호화할 수 없으므로, 중요한 일정은 수시로 ICS 또는 PDF 내보내기 기능으로 별도 백업하시기 바랍니다.',
                    'This workspace uses a local-first encryption design with no central account server or master recovery key. If you forget your PIN or clear browser site data, no one—including the creator—can decrypt your vault. Back up important schedules regularly via ICS or PDF export.',
                    '本サービスは中央アカウントサーバーやマスター復旧キーを持たないローカルファースト暗号化構造を採用しています。PINを紛失した場合やブラウザデータを削除した場合、制作者を含め誰も復号できません。重要な予定はICSやPDF出力で定期的にバックアップしてください。'
                  )}
                </p>
              </section>
            </div>
          )}

          {activeTab === 'privacy' && (
            <div className="space-y-7">
              <div>
                <h2 className="text-lg font-semibold text-[var(--text-primary)] tracking-tight">
                  {lt('개인정보처리방침 (Local-First 아키텍처 기준)', 'Privacy Policy (Local-First Architecture)', 'プライバシーポリシー (Local-First アーキテクチャ基準)')}
                </h2>
                <p className="mt-2 text-xs text-[var(--text-muted)] tabular-nums">
                  {lt(`시행일: 2026. 10. 28 · 개인정보 보호 고지 주체: ${CREATOR_ENTITY.fullTitle}`, `Effective: Oct 28, 2026 · Controller: ${CREATOR_ENTITY.fullTitle}`, `施行日: 2026. 10. 28 · 告知主体: ${CREATOR_ENTITY.fullTitle}`)}
                </p>
              </div>

              <section className="space-y-2">
                <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                  {lt('01. 회원가입 부재 및 개인식별정보 미수집 원칙', '01. No Accounts & Zero Personal Data Collection', '01. 会員登録不要・個人情報非収集の原則')}
                </h3>
                <p className="text-[var(--text-secondary)]">
                  {lt(
                    '‘바이브 캘린더’는 아이디, 이메일, 성명, 휴대전화번호 등 어떠한 회원가입 절차도 요구하지 않으며, 중앙 데이터베이스에 사용자의 일정이나 개인정보를 수집·보관하지 않습니다. 작성된 프로젝트, 일정, 체크리스트는 전적으로 사용자 기기의 브라우저 저장소 내부에만 저장되며, 볼트 잠금 설정 시 Web Crypto 표준 AES-256-GCM 알고리즘으로 암호화됩니다.',
                    'Vibe Calendar requires no account registration, email, or phone number, and never collects or stores your schedules in a central database. Projects, events, and checklists remain strictly inside your browser storage and are encrypted with Web Crypto AES-256-GCM when locked.',
                    'バイブカレンダーは会員登録やメールアドレス等を一切要求せず、中央データベースに予定や個人情報を収集・保管しません。作成データはすべて端末のブラウザ内にのみ保存され、ロック時はWeb Crypto標準のAES-256-GCMで暗号化されます。'
                  )}
                </p>
              </section>

              <section className="space-y-2">
                <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                  {lt('02. AI 엔진 선택에 따른 데이터 처리 범위', '02. Data Scope by AI Engine Selection', '02. AIエンジン選択に応じたデータ処理範囲')}
                </h3>
                <p className="text-[var(--text-secondary)]">
                  {lt(
                    '클라우드 AI 모델(Gemini API) 선택 시, 사용자가 대화창에 입력한 지시문·첨부 자료 및 일정 문맥이 응답 생성을 위해서만 암호화 전송되어 일시 처리되며 당사 서버에 별도 저장되지 않습니다. 온디바이스 AI(WebLLM) 또는 로컬 AI(Ollama) 선택 시에는 모든 추론이 사용자 기기 내부에서만 수행되어 외부 네트워크로 데이터가 전송되지 않습니다.',
                    'When using Cloud AI (Gemini API), prompts, attachments, and schedule context are transmitted securely only to generate responses and are not stored on our servers. When using On-Device AI (WebLLM) or Local AI (Ollama), all inference runs strictly locally on your device.',
                    'クラウドAI (Gemini API) 選択時は、指示文や添付資料・予定文脈が応答生成のためにのみ暗号化送信され、当方サーバーに別途保存されません。WebLLMやOllama選択時はすべての推論が端末内で完結し、外部へ送信されません。'
                  )}
                </p>
              </section>

              <section className="space-y-2">
                <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                  {lt('03. 선택적 기기 권한 (생체 인증 · 카메라 · 마이크) 및 브리핑 패스 공유', '03. Optional Device Permissions & Briefing Pass Sharing', '03. 選択的デバイス権限とブリーフィングパス共有')}
                </h3>
                <p className="text-[var(--text-secondary)]">
                  {lt(
                    '생체 인증(WebAuthn — Face ID · Touch ID · Windows Hello · 지문) 활성화 시, 실제 생체 정보는 운영체제의 보안 영역(Secure Enclave · TPM) 외부로 절대 유출되지 않으며 앱이나 외부 서버로 전송되지 않습니다. 카메라 및 마이크 권한 역시 사용자가 해당 버튼을 직접 실행할 때만 일시 활성화되며, ‘브리핑 패스 공유’ 기능은 선택한 일정만 URL 토큰에 압축 인코딩하여 전달하는 무서버 방식으로 동작합니다.',
                    'When WebAuthn biometrics are enabled, biometric templates never leave your OS secure enclave/TPM. Camera and microphone permissions activate only when you explicitly trigger them, and SharePass links encode selected events client-side into URL tokens without server storage.',
                    '生体認証 (WebAuthn) 有効時も、生体情報自体はOSのセキュア領域外へ一切送信されません。カメラ・マイク権限も明示的な操作時のみ一時利用され、ブリーフィングパス共有は選択した予定のみをURLトークンへ圧縮エンコードするサーバーレス方式で動作します。'
                  )}
                </p>
              </section>

              <section className="space-y-2">
                <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                  {lt('04. 데이터 파기 방법 및 운영 주체 연락처', '04. Data Erasure & Operator Contact', '04. データ破棄方法および運営主体連絡先')}
                </h3>
                <p className="text-[var(--text-secondary)]">
                  {lt(
                    '사용자는 언제든 인트로 화면 또는 상단 볼트 메뉴의 ‘로컬 볼트 초기화’를 실행하여 기기 내 저장 데이터를 즉시 영구 파기할 수 있습니다. 본 방침과 관련한 문의는 아래 공식 연락처로 접수하실 수 있습니다.',
                    'You can permanently erase all locally stored data at any time via Factory Reset on the intro gate or in the vault menu. Inquiries regarding this policy may be directed below.',
                    '利用者はいつでもイントロ画面またはボールトメニューの「ローカルボールト初期化」から端末内のデータを即座に完全消去できます。本ポリシーに関するお問い合わせは下記までご連絡ください。'
                  )}
                </p>
                <div className="pt-2 text-xs text-[var(--text-muted)] space-y-1 border-t border-[var(--border-subtle)]">
                  <div>{lt('운영 및 책임 주체', 'Operator', '運営・責任主体')}: {CREATOR_ENTITY.fullTitle}</div>
                  <div>{lt('관할 및 소재지', 'Jurisdiction', '管轄・所在地')}: {CREATOR_ENTITY.jurisdiction}</div>
                  <div>{lt('공식 문의처', 'Contact Email', '公式お問い合わせ')}: {CREATOR_ENTITY.email}</div>
                </div>
              </section>
            </div>
          )}

          {activeTab === 'opensource' && (
            <div className="space-y-7">
              <div>
                <h2 className="text-lg font-semibold text-[var(--text-primary)] tracking-tight">
                  {lt('오픈소스 소프트웨어 저작권 고지 (Open Source Notice)', 'Open Source Software Notice', 'オープンソースソフトウェア著作権表記')}
                </h2>
                <p className="mt-2 text-xs text-[var(--text-muted)] tabular-nums">
                  {lt(`시행일: 2026. 10. 28 · 고지 주체: ${CREATOR_ENTITY.fullTitle}`, `Effective: Oct 28, 2026 · Publisher: ${CREATOR_ENTITY.fullTitle}`, `施行日: 2026. 10. 28 · 告知主体: ${CREATOR_ENTITY.fullTitle}`)}
                </p>
              </div>

              <section className="space-y-2.5">
                <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                  {lt('01. 본 애플리케이션 라이선스 (MIT License)', '01. Application License (MIT License)', '01. 本アプリケーションのライセンス (MIT License)')}
                </h3>
                <p className="text-[var(--text-secondary)]">
                  {lt(
                    '‘바이브 캘린더’는 오픈소스 소프트웨어 생태계의 지식 공유 정신을 바탕으로 구축되었으며, 본 애플리케이션의 핵심 소스 코드는 MIT License 규정에 따라 배포 및 제공됩니다.',
                    'Vibe Calendar is built upon the open-source ecosystem, and its core source code is distributed under the MIT License.',
                    'バイブカレンダーはオープンソースコミュニティの精神に基づき構築されており、中核ソースコードは MIT License に従い提供されています。'
                  )}
                </p>
                <div className="p-3.5 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-subtle)] font-mono text-xs text-[var(--text-secondary)] space-y-2 leading-relaxed select-text">
                  <div className="text-[var(--text-primary)] font-semibold">
                    Copyright (c) 2026 {CREATOR_ENTITY.fullTitle}
                  </div>
                  <p className="text-xs text-[var(--text-secondary)]">
                    Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:
                  </p>
                  <p className="text-xs text-[var(--text-secondary)]">
                    The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.
                  </p>
                  <p className="text-xs text-[var(--text-muted)]">
                    THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
                  </p>
                </div>
              </section>

              <section className="space-y-3">
                <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                  {lt('02. 사용된 주요 기술 및 오픈소스 라이브러리 고지', '02. Key Technologies & Open Source Libraries', '02. 使用技術およびオープンソースライブラリ一覧')}
                </h3>
                <p className="text-[var(--text-secondary)]">
                  {lt(
                    '본 서비스는 다음과 같은 검증된 오픈소스 소프트웨어 라이브러리를 활용하여 구현되었으며, 각 라이브러리의 저작권과 라이선스는 해당 원저작자에게 귀속됩니다.',
                    'This application incorporates the following open-source libraries, each retaining the copyright and license of its respective authors.',
                    '本サービスは以下の実績あるオープンソースライブラリを用いて実装されており、著作権とライセンスは各原著作者に帰属します。'
                  )}
                </p>

                <div className="border border-[var(--border-subtle)] rounded-xl overflow-hidden divide-y divide-[var(--border-subtle)] text-xs bg-[var(--bg-canvas)]">
                  <div className="p-3.5 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[var(--text-primary)]">Yjs · y-protocols · lib0</span>
                      <span className="px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-400 font-mono text-[11px] border border-emerald-500/20">MIT License</span>
                    </div>
                    <p className="text-[var(--text-secondary)] text-xs">
                      {lt('저작자: Kevin Jahns · 적용: 실시간 E2EE CRDT 동시 편집 및 분산 문서 동기화 엔진', 'Author: Kevin Jahns · Real-time E2EE CRDT co-editing and state sync', '作者: Kevin Jahns · リアルタイム E2EE CRDT 共同編集・分散ドキュメント同期')}
                    </p>
                  </div>

                  <div className="p-3.5 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[var(--text-primary)]">React & React DOM (v19)</span>
                      <span className="px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-400 font-mono text-[11px] border border-emerald-500/20">MIT License</span>
                    </div>
                    <p className="text-[var(--text-secondary)] text-xs">
                      {lt('저작자: Meta Platforms, Inc. and affiliates · 적용: 선언적 컴포넌트 기반 리액티브 UI 프레임워크', 'Author: Meta Platforms, Inc. · Declarative component reactive UI framework', '作者: Meta Platforms, Inc. · 宣言的コンポーネントUIフレームワーク')}
                    </p>
                  </div>

                  <div className="p-3.5 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[var(--text-primary)]">Tailwind CSS (v4)</span>
                      <span className="px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-400 font-mono text-[11px] border border-emerald-500/20">MIT License</span>
                    </div>
                    <p className="text-[var(--text-secondary)] text-xs">
                      {lt('저작자: Tailwind Labs, Inc. · 적용: 고밀도 옵시디언 다크 테마 디자인 시스템 및 유틸리티 스타일링', 'Author: Tailwind Labs, Inc. · Design system and utility styling', '作者: Tailwind Labs, Inc. · デザインシステムおよびユーティリティスタイリング')}
                    </p>
                  </div>

                  <div className="p-3.5 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[var(--text-primary)]">Lucide Icons (lucide-react)</span>
                      <span className="px-2 py-0.5 rounded-md bg-sky-500/10 text-sky-400 font-mono text-[11px] border border-sky-500/20">ISC License</span>
                    </div>
                    <p className="text-[var(--text-secondary)] text-xs">
                      {lt('저작자: Lucide Contributors · 적용: 미니멀 벡터 심볼 및 아이코노그래피 시스템', 'Author: Lucide Contributors · Minimal vector iconography system', '作者: Lucide Contributors · ミニマルベクターアイコンシステム')}
                    </p>
                  </div>

                  <div className="p-3.5 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[var(--text-primary)]">fast-xml-parser</span>
                      <span className="px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-400 font-mono text-[11px] border border-emerald-500/20">MIT License</span>
                    </div>
                    <p className="text-[var(--text-secondary)] text-xs">
                      {lt('저작자: Amit Kumar Gupta · 적용: RFC 4791 표준 CalDAV / WebDAV 다중 상태(Multistatus) XML 고속 파서', 'Author: Amit Kumar Gupta · RFC 4791 CalDAV / WebDAV multistatus XML parser', '作者: Amit Kumar Gupta · RFC 4791 CalDAV / WebDAV XML高速パーサー')}
                    </p>
                  </div>

                  <div className="p-3.5 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[var(--text-primary)]">jsPDF</span>
                      <span className="px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-400 font-mono text-[11px] border border-emerald-500/20">MIT License</span>
                    </div>
                    <p className="text-[var(--text-secondary)] text-xs">
                      {lt('저작자: James Hall (Parall-ax) and contributors · 적용: 클라이언트 브라우저 기반 일정 브리핑 및 타임테이블 PDF 렌더링', 'Author: James Hall et al. · Client-side schedule briefing & PDF rendering', '作者: James Hall et al. · クライアント側PDFブリーフィング生成')}
                    </p>
                  </div>

                  <div className="p-3.5 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[var(--text-primary)]">Zod</span>
                      <span className="px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-400 font-mono text-[11px] border border-emerald-500/20">MIT License</span>
                    </div>
                    <p className="text-[var(--text-secondary)] text-xs">
                      {lt('저작자: Colin McDonnell · 적용: TypeScript 우선 런타임 데이터 스키마 유효성 검증', 'Author: Colin McDonnell · TypeScript-first runtime schema validation', '作者: Colin McDonnell · TypeScriptファーストのランタイムスキーマ検証')}
                    </p>
                  </div>

                  <div className="p-3.5 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[var(--text-primary)]">WebLLM (@mlc-ai/web-llm)</span>
                      <span className="px-2 py-0.5 rounded-md bg-purple-500/10 text-purple-400 font-mono text-[11px] border border-purple-500/20">Apache 2.0</span>
                    </div>
                    <p className="text-[var(--text-secondary)] text-xs">
                      {lt('저작자: MLC AI Team · 적용: 브라우저 내부 WebGPU 하드웨어 가속 온디바이스 로컬 AI 추론 엔진', 'Author: MLC AI Team · In-browser WebGPU on-device local AI inference', '作者: MLC AI Team · ブラウザ内WebGPUオンデバイスローカルAI推論エンジン')}
                    </p>
                  </div>

                  <div className="p-3.5 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[var(--text-primary)]">Express & ws</span>
                      <span className="px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-400 font-mono text-[11px] border border-emerald-500/20">MIT License</span>
                    </div>
                    <p className="text-[var(--text-secondary)] text-xs">
                      {lt('저작자: Express Contributors & Einar Otto Stangvik · 적용: E2EE 실시간 협업 룸 웹소켓 중계 및 API 서버', 'Author: Express & ws Contributors · E2EE real-time collaboration relay and API server', '作者: Express & ws Contributors · E2EE リアルタイム共同編集WebSocket中継')}
                    </p>
                  </div>

                  <div className="p-3.5 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[var(--text-primary)]">web-push</span>
                      <span className="px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-400 font-mono text-[11px] border border-emerald-500/20">MIT License</span>
                    </div>
                    <p className="text-[var(--text-secondary)] text-xs">
                      {lt('저작자: Marco Castelluccio and contributors · 적용: W3C VAPID 표준 실시간 웹 푸시 알림 전송', 'Author: Marco Castelluccio et al. · W3C VAPID Web Push delivery', '作者: Marco Castelluccio et al. · W3C VAPID 標準Webプッシュ配信')}
                    </p>
                  </div>

                  <div className="p-3.5 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[var(--text-primary)]">Vite & esbuild</span>
                      <span className="px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-400 font-mono text-[11px] border border-emerald-500/20">MIT License</span>
                    </div>
                    <p className="text-[var(--text-secondary)] text-xs">
                      {lt('저작자: Evan You & Evan Wallace · 적용: 차세대 초고속 프론트엔드 모듈 번들러 및 빌드 툴', 'Author: Evan You & Evan Wallace · Fast frontend bundler and build tooling', '作者: Evan You & Evan Wallace · 高速フロントエンドバンドラー・ビルドツール')}
                    </p>
                  </div>
                </div>
              </section>

              <section className="space-y-2">
                <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                  {lt('03. W3C 및 IETF 개방형 표준 프로토콜 준수', '03. Compliance with W3C & IETF Open Standards', '03. W3CおよびIETFオープン標準プロトコル準拠')}
                </h3>
                <p className="text-[var(--text-secondary)]">
                  {lt(
                    '본 애플리케이션은 벤더 종속 없는 지속 가능한 소프트웨어 환경을 위해 다음의 W3C 및 IETF 공식 개방형 웹 표준을 준수합니다.',
                    'This application adheres to the following W3C and IETF open web standards to avoid vendor lock-in.',
                    '本アプリケーションはベンダーロックインを避けるため、以下のW3CおよびIETF公式オープン標準に準拠しています。'
                  )}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 text-xs">
                  <div className="p-3 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-subtle)] space-y-1">
                    <span className="font-semibold text-[var(--text-primary)] block">Web Cryptography API</span>
                    <span className="text-xs text-[var(--text-secondary)] block">
                      {lt('W3C 표준 하드웨어 가속 AES-256-GCM 볼트 암호화 및 PBKDF2-SHA256 키 유도', 'Hardware-accelerated AES-256-GCM vault encryption & PBKDF2-SHA256 key derivation', 'W3C標準 AES-256-GCM 暗号化および PBKDF2-SHA256 鍵導出')}
                    </span>
                  </div>
                  <div className="p-3 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-subtle)] space-y-1">
                    <span className="font-semibold text-[var(--text-primary)] block">WebAuthn (FIDO2)</span>
                    <span className="text-xs text-[var(--text-secondary)] block">
                      {lt('W3C 생체 인증 표준(Face ID · Touch ID · Windows Hello) 패스키 연동', 'W3C biometric passkey standard (Face ID · Touch ID · Windows Hello)', 'W3C 生体認証パスキー標準 (Face ID · Touch ID · Windows Hello)')}
                    </span>
                  </div>
                  <div className="p-3 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-subtle)] space-y-1">
                    <span className="font-semibold text-[var(--text-primary)] block">RFC 4791 & RFC 5545</span>
                    <span className="text-xs text-[var(--text-secondary)] block">
                      {lt('IETF CalDAV 및 iCalendar(ICS) 분산 캘린더링 상호운용 표준', 'IETF CalDAV and iCalendar (ICS) calendaring interoperability standards', 'IETF CalDAV および iCalendar (ICS) カレンダー相互運用標準')}
                    </span>
                  </div>
                  <div className="p-3 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-subtle)] space-y-1">
                    <span className="font-semibold text-[var(--text-primary)] block">Service Worker & PWA</span>
                    <span className="text-xs text-[var(--text-secondary)] block">
                      {lt('W3C PWA 오프라인 캐싱 및 백그라운드 리마인더 동작', 'W3C PWA offline caching and background reminder execution', 'W3C PWA オフラインキャッシュおよびバックグラウンド通知')}
                    </span>
                  </div>
                </div>
              </section>

              <section className="space-y-2">
                <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                  {lt('04. 저작권자 권리 보호 및 무보증(AS-IS) 면책', '04. Copyright Reservation & AS-IS Warranty Disclaimer', '04. 著作権保護および無保証 (AS-IS) 免責')}
                </h3>
                <p className="text-[var(--text-secondary)]">
                  {lt(
                    '본 소프트웨어에 포함된 모든 오픈소스 라이브러리의 저작권 및 상표권은 해당 원저작자에게 유보됩니다. 각 오픈소스 소프트웨어는 명시적이거나 묵시적인 어떠한 보증 없이 "있는 그대로(AS-IS)" 제공되며, 사용 중 발생한 직·간접적 손해에 대해 원저작자와 기여자는 책임을 지지 않습니다.',
                    'All copyrights and trademarks of third-party open-source libraries remain with their respective owners. Each component is provided "AS-IS" without warranty of any kind.',
                    '本ソフトウェアに含まれるすべてのオープンソースライブラリの著作権および商標権は原著作者に留保され、一切の保証なく「現状のまま (AS-IS)」で提供されます。'
                  )}
                </p>
              </section>
            </div>
          )}

          {activeTab === 'colophon' && (
            <div className="space-y-7">
              <div>
                <h2 className="text-lg font-semibold text-[var(--text-primary)] tracking-tight">
                  {lt('제작 노트 (Atelier Colophon)', 'Atelier Colophon', '制作ノート (Atelier Colophon)')}
                </h2>
                <p className="mt-2 text-xs text-[var(--text-muted)]">
                  {lt('고밀도 행사 공정 설계를 위한 프라이빗 로컬 퍼스트 워크스페이스', 'A private local-first workspace for high-density event & project planning', '高密度なイベント工程設計のためのプライベート ローカルファースト ワークスペース')}
                </p>
              </div>

              <p className="text-[var(--text-secondary)] leading-relaxed">
                {lt(
                  '‘바이브 캘린더’는 수많은 이해관계자와 마감 시한이 교차하는 행사·일정 기획 현장에서, 불필요한 계정 종속이나 복잡한 설정 없이 오직 공정 설계의 본질에만 몰입할 수 있도록 제작되었습니다. 사용자의 모든 기획 자산은 오직 사용자의 기기 안에서만 암호화되어 숨 쉽니다.',
                  'Vibe Calendar was crafted so planners managing overlapping stakeholders and tight deadlines can focus purely on the craft of scheduling—without forced accounts or bloated setup. Every timeline lives encrypted strictly on your own device.',
                  'バイブカレンダーは、多くの関係者と締切が交差するイベント・工程企画の現場で、不要なアカウント登録や複雑な設定なしに工程設計の本質に没頭できるよう制作されました。すべての企画資産はあなたの端末内だけで暗号化され息づきます。'
                )}
              </p>

              <div className="border-t border-b border-[var(--border-subtle)] divide-y divide-[var(--border-subtle)] text-xs">
                <div className="py-3.5 flex items-center justify-between gap-4">
                  <span className="text-[var(--text-muted)]">{lt('제작 및 설계', 'Crafted by', '制作・設計')}</span>
                  <span className="text-[var(--text-primary)] font-medium text-right">
                    {CREATOR_ENTITY.teamName}
                  </span>
                </div>
                <div className="py-3.5 flex items-center justify-between gap-4">
                  <span className="text-[var(--text-muted)]">{lt('글로벌 네트워크', 'Global Network', 'グローバルネットワーク')}</span>
                  <span className="text-[var(--text-secondary)] text-right">
                    {CREATOR_ENTITY.networkName}
                  </span>
                </div>
                <div className="py-3.5 flex items-center justify-between gap-4">
                  <span className="text-[var(--text-muted)]">{lt('소재지 및 관할', 'Jurisdiction', '所在地・管轄')}</span>
                  <span className="text-[var(--text-secondary)] text-right">
                    {CREATOR_ENTITY.jurisdiction}
                  </span>
                </div>
                <div className="py-3.5 flex items-center justify-between gap-4">
                  <span className="text-[var(--text-muted)]">{lt('공식 문의 이메일', 'Official Email', '公式お問い合わせ')}</span>
                  <button
                    type="button"
                    onClick={handleCopyEmail}
                    className="inline-flex items-center gap-1.5 text-[var(--text-primary)] hover:opacity-80 transition-opacity duration-150 cursor-pointer"
                    title={lt('클릭하여 이메일 주소 복사', 'Click to copy email', 'クリックしてメールをコピー')}
                  >
                    <span className="underline underline-offset-4 decoration-[var(--border-strong)]">
                      {CREATOR_ENTITY.email}
                    </span>
                    {copiedEmail ? (
                      <Check className="w-3.5 h-3.5 text-emerald-500" />
                    ) : (
                      <Copy className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                    )}
                  </button>
                </div>
                <div className="py-3.5 flex items-center justify-between gap-4">
                  <span className="text-[var(--text-muted)]">{lt('볼트 암호화 규격', 'Vault Encryption', '暗号化規格')}</span>
                  <span className="text-[var(--text-secondary)] tabular-nums text-right">
                    AES-256-GCM · PBKDF2-SHA256 · WebAuthn
                  </span>
                </div>
                <div className="py-3.5 flex items-center justify-between gap-4">
                  <span className="text-[var(--text-muted)]">{lt('지원 추론 엔진', 'Inference Engines', '対応推論エンジン')}</span>
                  <span className="text-[var(--text-secondary)] text-right">
                    Gemini Cloud · Ollama Local · WebLLM
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* 하단 고정 바 */}
        <div className="px-6 sm:px-8 py-4 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:pb-4 border-t border-[var(--border-subtle)] flex items-center justify-between gap-4 text-xs text-[var(--text-muted)] shrink-0">
          <span className="truncate">
            © {CREATOR_ENTITY.copyrightYear} {CREATOR_ENTITY.fullTitle}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="h-9 px-4 rounded-lg bg-[var(--text-primary)] text-[var(--bg-canvas)] hover:opacity-90 font-semibold transition-opacity duration-150 cursor-pointer whitespace-nowrap shrink-0"
          >
            {lt('확인', 'Done', '確認')}
          </button>
        </div>
      </aside>
    </div>
  );
};
