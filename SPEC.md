# SPEC.md — 바이브 캘린더 기능 및 기술 명세서 / Technical Specification

[한국어](#-한국어) · [English](#-english)

---

## 한국어

### 1. 시스템 아키텍처 개요

바이브 캘린더는 **로컬 우선(Local-First) React SPA**와 **경량 Node/Express 풀스택 백엔드(`server.ts`)**가 결합된 구조입니다.

- 개발 환경: `tsx server.ts`가 Express API, WebSocket 서버, Vite 미들웨어를 단일 포트(`3000`)에서 통합 서빙
- 프로덕션 환경: `dist/` 정적 클라이언트 번들과 `dist/server.cjs` Node 서버로 실행
- 프론트엔드 핵심 오케스트레이션: `src/App.tsx`, `src/components/AppModalHost.tsx`, `src/hooks/useGlobalKeyboardShortcuts.ts`

### 2. 로컬 계정, 암호화 볼트 및 게스트 모드

구현 위치: `src/utils/localAccountStore.ts`, `src/utils/vaultCrypto.ts`, `src/utils/webauthnBiometrics.ts`, `src/components/vault/VaultIntroGate.tsx`, `src/components/vault/GuestExitModal.tsx`

| 항목 | 명세 |
| --- | --- |
| 암호화 알고리즘 | `AES-256-GCM` (데이터 본문) + `PBKDF2-SHA256` (**600,000** iterations) |
| 볼트 포맷 | `EncryptedAccountVaultV3` (`vibe_account_vault_v3:<accountId>`) |
| 계정 레지스트리 | `vibe_local_accounts_v1` (계정 메타데이터: ID, 사용자명, 잠금 수단 보유 여부) |
| DEK 래핑 슬롯 | 필수 `passwordSlot`(8자 이상 패스프레이즈), 선택 `quickPinSlot`(4/6자리 PIN), 선택 `recoverySlot`(일회성 복구 키) |
| 생체 인증 | WebAuthn 기반 장치 생체 인증으로 DEK 잠금 해제 (`vibe_vault_biometric_account_id_v1`로 계정 소유권 검증) |
| 무차별 대입 방지 | `vibe_account_lockout_v1:<accountId>`에 실패 횟수·잠금 시각 영구 저장 (5회 실패 시 30초부터 백오프 잠금) |
| 다중 탭 동기화 | `vibe_account_session_event_v1` 기반 `sign_out`, `lock`, `account_deleted` 이벤트 브로드캐스트 |
| 초기 데이터 정책 | 신규 로컬 계정은 **하드코딩 샘플 없이 빈 워크스페이스**로 시작 (레거시/게스트 데이터 마이그레이션 선택 가능) |
| 게스트 모드 | `sessionStorage`(`vibe_guest_session_v1:*`)에 완전 격리된 샘플 워크스페이스 로드; 종료 시 `GuestExitModal`을 통해 **폐기 또는 로컬 계정으로 전환(마이그레이션)** 확인 |
| 메모리 보호 | `zeroOutBytes` / `zeroOutArrayBuffer`로 민감 바이트 버퍼 즉시 제로화 시도 |

### 3. 캘린더 · 공정 워크스페이스 기능

- **뷰 모드**: 월간(`month`), 주간(`week`), 일간 아젠다(`agenda`), 행사 운영 런시트(`ops`)
- **일정 작성기(`EventComposerModal.tsx`)**:
  - 자연어 파서(`src/utils/naturalEventParser.ts`)로 날짜, 시간, 타임존, 카테고리, 프로젝트, 장소, 전화번호, 체크리스트, 반복 규칙 자동 추출
  - `ComposerChipPopover.tsx`: 파싱된 속성 칩 개별 오버라이드 팝오버
  - `ComposerDetailsDrawer.tsx`: 노트, 연락처, 체크리스트, 알림 등 확장 세부 정보 드로어
  - 일정 충돌 실시간 감지 및 프로젝트별 타임라인 포커싱
- **단축키(`useGlobalKeyboardShortcuts.ts`)**:
  - `Cmd/Ctrl + K` 또는 `/`: 명령 팔레트
  - `Cmd/Ctrl + L`: 볼트 잠금 / 인트로 게이트 복귀
  - `Cmd/Ctrl + Z` / `Shift + Z` (`Y`): 실행 취소 / 다시 실행
  - `N` / `C`: 새 일정 작성, `T`: 오늘 이동
  - `M` / `W` / `D` / `O`: 월간 / 주간 / 일간 / 런시트 전환
  - `H`: 변경 이력, `S`: 외부 동기화 허브, `B`: 알림 설정, `R`: 협업 허브

### 4. AI 엔진 및 라우팅 전략

- **Cloud Gemini (`@google/genai`)**: 반드시 서버 프록시(`/api/agent/*`)를 경유하며 클라이언트에서 외부 Google API를 직접 호출하지 않음. 사용자 입력 커스텀 키는 `x-gemini-api-key` 헤더로 전달 가능.
- **로컬 Ollama**: 브라우저 CORS 차단 우회를 위해 `/api/agent/ollama-proxy` 루프백 전용 화이트리스트 엔드포인트(`/api/tags`, `/api/ps`, `/api/version`, `/api/chat`) 제공
- **브라우저 WebLLM**: `@mlc-ai/web-llm` 별도 청크(`vendor-webllm`)로 분리 로딩하여 오프라인·온디바이스 추론 지원
- **정적 호스팅 `405` 대응**: `agentApi.ts`는 호스트가 `POST /api/*`에 `405`를 반환할 경우 다국어(`ko`/`en`/`ja`) 진단 안내 메시지를 제공하며, 서버(`server.ts`)는 동일 출처 `OPTIONS /api/*`에 `204 No Content`를 반환

### 5. REST API 및 WebSocket 명세

모든 `/api/*` 라우트는 `securityHeaders`, `requireSameOrigin`, `apiRateLimiter` 보호 아래 동작합니다.

#### 5.1 시스템 & AI 에이전트 (`server.ts`)
| 메서드 | 경로 | 설명 |
| --- | --- | --- |
| `GET` | `/api/health` | 서버 헬스 및 서버 측 Gemini 설정 여부 확인 |
| `OPTIONS` | `/api/*` | 동일 출처 preflight 응답 (`204`, `Allow` 헤더 포함) |
| `POST` | `/api/agent/cloud-models` | Cloud Gemini API 키 검증 및 사용 가능 모델 조회 |
| `POST` | `/api/agent/command` | AI 일정 에이전트 단일 실행 (인라인 첨부 시 18MB, 일반 텍스트 512KB 제한) |
| `POST` | `/api/agent/command-stream` | AI 일정 에이전트 SSE 실시간 스트리밍 실행 |
| `POST` | `/api/agent/grounding-dates` | 공휴일·행사 회피 등 그라운딩 날짜 추천 |
| `POST` | `/api/agent/resolve-location` | 장소명/주소 상세 정보 탐색 |
| `POST` | `/api/agent/enrich-locations` | 일정 목록 장소 주소·좌표 일괄 보강 |
| `GET` | `/api/agent/system-metrics` | 로컬 실행 환경 CPU/메모리 스냅샷 조회 |
| `POST` | `/api/agent/ollama-proxy` | 로컬 Ollama 루프백 전용 프록시 |

#### 5.2 외부 캘린더 동기화 (`src/server/externalSyncRoutes.ts`)
| 메서드 | 경로 | 설명 |
| --- | --- | --- |
| `GET` | `/api/auth/microsoft/status` | Microsoft OAuth 연동 상태 조회 |
| `GET` | `/api/auth/microsoft/url` | PKCE 기반 Microsoft OAuth2 인증 URL 생성 |
| `GET` | `/auth/microsoft/callback` | OAuth2 콜백 수신 |
| `POST` | `/api/auth/microsoft/disconnect` | Microsoft 연동 해제 |
| `POST` | `/api/sync/microsoft/calendars` | Microsoft 캘린더 목록 조회 |
| `POST` | `/api/sync/microsoft/pull` / `push` | Microsoft 캘린더 양방향 동기화 |
| `POST` | `/api/sync/caldav/discover` | RFC 4791 CalDAV 서버/캘린더 탐색 |
| `POST` | `/api/sync/caldav/pull` / `push` | CalDAV 양방향 동기화 |

#### 5.3 Web Push 알림 (`src/server/pushRoutes.ts`)
| 메서드 | 경로 | 설명 |
| --- | --- | --- |
| `GET` | `/api/push/vapid-public-key` | VAPID 공개 키 조회 |
| `POST` | `/api/push/sync-schedule` | 알림 스케줄 등록/동기화 (동일 출처 검증 적용) |
| `POST` | `/api/push/snooze` | 알림 스누즈 처리 |
| `POST` | `/api/push/test` | 테스트 푸시 발송 |
| `POST` | `/api/push/unsubscribe` | 구독 해제 |

#### 5.4 실시간 협업 & E2EE Yjs SharePass
| 유형 | 경로 | 설명 |
| --- | --- | --- |
| `POST` | `/api/collab/rooms` | 협업 룸 생성 |
| `GET` | `/api/collab/rooms/:roomId` | 협업 룸 메타데이터 조회 |
| `WS` | `/ws/collab` | 실시간 협업 룸·투표·공동 런시트 WebSocket (Origin 검증 적용) |
| `POST` | `/api/sharepass/workspaces` | E2EE Yjs SharePass 워크스페이스 생성 |
| `GET` | `/api/sharepass/workspaces/:docId` | E2EE 워크스페이스 메타 조회 |
| `WS` | `/ws/sharepass` | Zero-Knowledge E2EE Yjs CRDT 실시간 동기화 WebSocket (Origin 검증 적용) |

### 6. 보안 요구사항

- **보안 헤더 & CSP**: `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, 엄격한 `Content-Security-Policy` 적용 (`object-src 'none'`, `base-uri 'self'`)
- **CSRF / CSWSH 방어**: REST `/api/*` 및 Web Push 엔드포인트에 `requireSameOrigin` 적용, `/ws/collab`·`/ws/sharepass` 업그레이드 시 `Origin` 헤더 엄격 검증
- **XSS 방어(`MarkdownRenderer.tsx`)**: `dangerouslySetInnerHTML` 없이 순수 React JSX 노드로 렌더링하며 링크 프로토콜을 `https:`, `http:`, `mailto:`, `tel:`로 제한하고 제어 문자 제거
- **입력 검증 & 페이로드 상한**: `zod` 스키마 검증, 일반 텍스트 명령 `512KB` / 인라인 미디어 `18MB` 제한, 안전한 오류 응답(`toSafeErrorResponse`)으로 내부 스택 노출 차단
- **외부 API 키 보호**: 서버 측 환경 변수 및 프록시 경유를 기본으로 하며, 시크릿 값은 로그/클라이언트 번들에 노출하지 않음

### 7. PWA & 오프라인 전략 (`vite.config.ts`)

- `vite-plugin-pwa` (`registerType: 'autoUpdate'`, `display: 'standalone'`)
- Workbox 캐시: 정적 셸(`js, css, html, ico, png, svg, woff, woff2`) 캐싱, 단 `vendor-webllm`, `jspdf`, `sw-background-engine.js`는 프리캐시 제외
- `navigateFallbackDenylist`에 `/^\/api\//`, `/^\/@vite\//`, `/^\/@react-refresh/`, `/^\/src\//`, `/^\/sw-background-engine\.js$/` 포함하여 API 요청이 SPA 폴백으로 가로채지지 않도록 보장

---

## English

### 1. System Architecture Overview

Vibe Calendar combines a **local-first React SPA** with a **lightweight Node/Express full-stack server (`server.ts`)**.

- Development: `tsx server.ts` serves Express APIs, WebSocket servers, and Vite middlewares together on port `3000`.
- Production: Built client assets in `dist/` are served by the bundled Node server (`dist/server.cjs`).
- Core UI orchestration: `src/App.tsx`, `src/components/AppModalHost.tsx`, and `src/hooks/useGlobalKeyboardShortcuts.ts`.

### 2. Local Accounts, Encrypted Vault & Guest Mode

Implementation: `src/utils/localAccountStore.ts`, `src/utils/vaultCrypto.ts`, `src/utils/webauthnBiometrics.ts`, `src/components/vault/VaultIntroGate.tsx`, `src/components/vault/GuestExitModal.tsx`

| Area | Specification |
| --- | --- |
| Cryptography | `AES-256-GCM` payload encryption + `PBKDF2-SHA256` (**600,000** iterations) |
| Vault Envelope | `EncryptedAccountVaultV3` stored at `vibe_account_vault_v3:<accountId>` |
| Account Registry | `vibe_local_accounts_v1` (non-secret metadata: ID, username, enabled unlock factors) |
| DEK Wrap Slots | Required `passwordSlot` (min. 8-char passphrase), optional `quickPinSlot` (4/6-digit PIN), optional `recoverySlot` (one-time recovery key) |
| Biometrics | WebAuthn biometric DEK unlock with account ownership check (`vibe_vault_biometric_account_id_v1`) |
| Brute-Force Protection | Persistent failed-attempt counter & lockout timestamp in `vibe_account_lockout_v1:<accountId>` (backoff starts at 30s after 5 failures) |
| Cross-Tab Sync | Broadcasts `sign_out`, `lock`, and `account_deleted` events via `vibe_account_session_event_v1` |
| Initial Data Policy | New local accounts start **completely empty** with no hardcoded sample events (optional legacy/guest migration) |
| Guest Mode | Isolated sample workspace in `sessionStorage` (`vibe_guest_session_v1:*`); exiting opens `GuestExitModal` to discard data or migrate into a new local account |
| Memory Hygiene | Uses `zeroOutBytes` / `zeroOutArrayBuffer` to wipe sensitive byte buffers after use |

### 3. Calendar & Operations Workspace

- **View Modes**: Month (`month`), Week (`week`), Day Agenda (`agenda`), Operations Runsheet (`ops`)
- **Event Composer (`EventComposerModal.tsx`)**:
  - Natural-language parser (`src/utils/naturalEventParser.ts`) extracts dates, times, time zones, categories, projects, venues, phone numbers, checklists, and recurrence rules
  - `ComposerChipPopover.tsx`: Per-chip floating override popovers
  - `ComposerDetailsDrawer.tsx`: Expandable drawer for notes, contacts, checklists, and reminders
  - Real-time conflict detection and project timeline focus navigation
- **Keyboard Shortcuts (`useGlobalKeyboardShortcuts.ts`)**:
  - `Cmd/Ctrl + K` or `/`: Command palette
  - `Cmd/Ctrl + L`: Lock vault / return to intro gate
  - `Cmd/Ctrl + Z` / `Shift + Z` (`Y`): Undo / Redo
  - `N` / `C`: New event, `T`: Jump to today
  - `M` / `W` / `D` / `O`: Month / Week / Day / Ops Runsheet
  - `H`: History, `S`: Sync Hub, `B`: Notification Settings, `R`: Collab Hub

### 4. AI Engines & Routing Strategy

- **Cloud Gemini (`@google/genai`)**: Always proxied through `/api/agent/*` (never called directly from the browser). Optional user-supplied keys are forwarded via the `x-gemini-api-key` header.
- **Local Ollama**: Routed through loopback-only `/api/agent/ollama-proxy` restricted to `/api/tags`, `/api/ps`, `/api/version`, and `/api/chat`.
- **In-Browser WebLLM**: Lazy-loaded via dedicated `vendor-webllm` chunk (`@mlc-ai/web-llm`) for on-device inference.
- **Static-Host `405` Handling**: `agentApi.ts` translates HTTP `405` responses into localized KO/EN/JA guidance; `server.ts` handles same-origin `OPTIONS /api/*` with `204 No Content`.

### 5. REST API & WebSocket Endpoints

All `/api/*` routes enforce `securityHeaders`, `requireSameOrigin`, and `apiRateLimiter`.

#### 5.1 System & AI Agent (`server.ts`)
| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/api/health` | Health check and server-side Gemini availability |
| `OPTIONS` | `/api/*` | Same-origin preflight response (`204`, with `Allow` header) |
| `POST` | `/api/agent/cloud-models` | Verify Cloud Gemini API key and list available models |
| `POST` | `/api/agent/command` | Single-shot AI scheduling command (18MB w/ inline media, 512KB text-only) |
| `POST` | `/api/agent/command-stream` | Streaming SSE AI scheduling command |
| `POST` | `/api/agent/grounding-dates` | Grounded date suggestions avoiding holidays/conflicts |
| `POST` | `/api/agent/resolve-location` | Resolve venue name/address details |
| `POST` | `/api/agent/enrich-locations` | Batch enrich event addresses and coordinates |
| `GET` | `/api/agent/system-metrics` | Host CPU/memory snapshot |
| `POST` | `/api/agent/ollama-proxy` | Loopback-only Ollama proxy |

#### 5.2 External Calendar Sync (`src/server/externalSyncRoutes.ts`)
| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/api/auth/microsoft/status` | Microsoft OAuth connection status |
| `GET` | `/api/auth/microsoft/url` | Generate PKCE Microsoft OAuth2 authorization URL |
| `GET` | `/auth/microsoft/callback` | Handle OAuth2 callback |
| `POST` | `/api/auth/microsoft/disconnect` | Disconnect Microsoft account |
| `POST` | `/api/sync/microsoft/calendars` | List Microsoft calendars |
| `POST` | `/api/sync/microsoft/pull` / `push` | Bidirectional Microsoft Calendar sync |
| `POST` | `/api/sync/caldav/discover` | RFC 4791 CalDAV discovery |
| `POST` | `/api/sync/caldav/pull` / `push` | Bidirectional CalDAV sync |

#### 5.3 Web Push (`src/server/pushRoutes.ts`)
| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/api/push/vapid-public-key` | Fetch VAPID public key |
| `POST` | `/api/push/sync-schedule` | Register/sync reminder schedule (same-origin enforced) |
| `POST` | `/api/push/snooze` | Snooze reminder notification |
| `POST` | `/api/push/test` | Send test push notification |
| `POST` | `/api/push/unsubscribe` | Remove push subscription |

#### 5.4 Real-Time Collab & E2EE Yjs SharePass
| Type | Path | Description |
| --- | --- | --- |
| `POST` | `/api/collab/rooms` | Create a live collaboration room |
| `GET` | `/api/collab/rooms/:roomId` | Read room metadata |
| `WS` | `/ws/collab` | Real-time room, voting, and runsheet WebSocket (Origin validated) |
| `POST` | `/api/sharepass/workspaces` | Create an E2EE Yjs SharePass workspace |
| `GET` | `/api/sharepass/workspaces/:docId` | Read workspace metadata |
| `WS` | `/ws/sharepass` | Zero-Knowledge E2EE Yjs CRDT WebSocket (Origin validated) |

### 6. Security Controls

- **Headers & CSP**: `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, and strict `Content-Security-Policy` (`object-src 'none'`, `base-uri 'self'`).
- **CSRF / CSWSH Protection**: `requireSameOrigin` on all `/api/*` and push routes; strict `Origin` header validation during WebSocket upgrades on `/ws/collab` and `/ws/sharepass`.
- **XSS Prevention (`MarkdownRenderer.tsx`)**: Pure React JSX rendering (no `dangerouslySetInnerHTML`), strict protocol allowlist (`https:`, `http:`, `mailto:`, `tel:`), and control-character filtering.
- **Input Validation & Limits**: `zod` schema validation, `512KB` text / `18MB` inline-media limits, and sanitized error responses (`toSafeErrorResponse`) preventing stack-trace leaks.
- **Secret Hygiene**: Server-side environment variables and proxy routes keep private keys out of client bundles and logs.

### 7. PWA & Offline Strategy (`vite.config.ts`)

- `vite-plugin-pwa` with `registerType: 'autoUpdate'` and `display: 'standalone'`.
- Precaches core shell assets (`js, css, html, ico, png, svg, woff, woff2`) while excluding `vendor-webllm`, `jspdf`, and `sw-background-engine.js`.
- `navigateFallbackDenylist` includes `/^\/api\//`, `/^\/@vite\//`, `/^\/@react-refresh/`, `/^\/src\//`, and `/^\/sw-background-engine\.js$/` so backend routes are never intercepted by the SPA fallback.

---

© 2026 GOGUMA APP Team - Korean Center Global Network.
