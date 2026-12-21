# 바이브 캘린더 Vibe Calendar

[한국어](#-한국어) · [English](#-english)

---

## 한국어

**바이브 캘린더(Vibe Calendar)**는 VS Code 스타일의 고밀도 행사 준비·공정 관리 및 일정 워크스페이스입니다. 로컬 우선(Local-First) 제로 지식 암호화 볼트, 자연어 기반 일정 작성, 듀얼 타임존 비교, 멀티 엔진 AI 컨시어지, 실시간 협업 룸 및 E2EE SharePass를 하나의 통합 인터페이스에서 제공합니다.

- 제작: **GOGUMA APP Team - Korean Center Global Network** (`master@goguma.app`)
- 지원 언어: 한국어(`ko`), English(`en`), 日本語(`ja`) — OS 자동 감지(`auto`) 및 수동 전환 지원
- 관련 문서: [DESIGN.md](./DESIGN.md) · [SPEC.md](./SPEC.md)

### 주요 기능

- **로컬 계정 & 격리된 게스트 모드**
  - 브라우저 내 `AES-256-GCM` + `PBKDF2-SHA256` (600,000회) 기반 다중 로컬 계정(`vibe_account_vault_v3:*`)
  - 패스프레이즈(8자 이상), 선택형 빠른 PIN(4/6자리), 일회성 복구 키, WebAuthn 생체 인증 잠금 해제
  - 새 로컬 계정은 하드코딩 샘플 없이 깨끗한 상태로 시작하며, 게스트 모드는 `sessionStorage`에 격리된 샘플 워크스페이스로 체험 후 종료 시 폐기 또는 계정 전환(마이그레이션) 가능
- **고밀도 캘린더 & 공정 워크스페이스**
  - 월간(`M`), 주간(`W`), 일간 아젠다(`D`), 행사 운영 런시트(`O`) 4개 뷰 전환
  - 프로젝트별 필터링, 드래그 앤 드롭 일정 변경, 실행 취소/다시 실행(`Ctrl/Cmd+Z`, `Ctrl/Cmd+Y`), 듀얼 타임존 비교
  - 자연어 일정 입력기 및 칩 기반 빠른 오버라이드, 충돌 감지, 체크리스트/첨부파일/위치 미리보기, 마크다운 메모 렌더링
- **멀티 엔진 AI 일정 컨시어지**
  - 서버 프록시 기반 **Google Gemini** (`@google/genai`) 스트리밍 에이전트, 날짜 그라운딩 탐색, 장소 보강
  - 로컬 **Ollama** 루프백 프록시 및 브라우저 내장 **WebLLM** (`@mlc-ai/web-llm`) 지원
- **실시간 협업 & E2EE SharePass**
  - WebSocket 기반 실시간 협업 룸(`/ws/collab`) 및 시간대 투표·공동 런시트
  - Zero-Knowledge E2EE **Yjs CRDT** 공동 편집 SharePass(`/ws/sharepass`)
- **외부 연동, 내보내기 & PWA**
  - Microsoft Graph OAuth2 + PKCE 및 RFC 4791 CalDAV 양방향 동기화
  - `.ics` 가져오기/내보내기, PDF(`jspdf`) 및 공유 카드 캔버스 내보내기
  - VAPID Web Push 백그라운드 알림, `vite-plugin-pwa` 기반 오프라인 셸 캐싱

### 기술 스택

| 영역 | 기술 |
| --- | --- |
| 프론트엔드 | React 19, TypeScript 5.8, Vite 6, Tailwind CSS 4, `lucide-react`, `i18next` |
| 백엔드 | Express 4 (`server.ts`, `tsx`), WebSocket (`ws`), `zod`, `dotenv` |
| AI / 로컬 LLM | `@google/genai`, `@mlc-ai/web-llm`, Ollama 루프백 프록시 |
| 협업 / 동기화 | `yjs`, `y-protocols`, `lib0`, `fast-xml-parser`, `web-push` |
| 내보내기 / PWA | `jspdf`, `vite-plugin-pwa`, Web Crypto API, WebAuthn |

### 시작하기

#### 1. 의존성 설치 및 환경 변수 설정

```bash
npm install
cp .env.example .env
```

`.env` 주요 환경 변수 (`.env.example` 기준, 비밀 키는 커밋 금지):

| 변수명 | 설명 |
| --- | --- |
| `GEMINI_API_KEY` | 서버 사이드 Gemini AI 기능용 API 키 |
| `VITE_GOOGLE_CLIENT_ID` | 클라이언트 Google 연동용 OAuth Client ID (선택) |
| `MICROSOFT_CLIENT_ID` | Microsoft Graph OAuth2 Client ID (선택) |
| `MICROSOFT_CLIENT_SECRET` | Microsoft Graph OAuth2 Client Secret (선택) |
| `MICROSOFT_TENANT_ID` | Microsoft Tenant ID (기본값 `common`) |
| `APP_URL` | 외부 콜백 및 Same-Origin 검증에 사용할 앱 기준 URL |
| `VAPID_PUBLIC_KEY` | Web Push VAPID 공개 키 (선택) |
| `VAPID_PRIVATE_KEY` | Web Push VAPID 개인 키 (선택) |
| `VAPID_SUBJECT` | Web Push 연락처 URI (기본값 `mailto:concierge@vibecalendar.app`) |

#### 2. 스크립트

| 명령어 | 설명 |
| --- | --- |
| `npm run dev` | Express + Vite 미들웨어 통합 개발 서버 실행 (`server.ts`, 포트 `3000`) |
| `npm run build` | 클라이언트(`vite build`) 및 서버(`esbuild` → `dist/server.cjs`) 통합 빌드 |
| `npm start` | 프로덕션 풀스택 Node/Express 서버 실행 (`node dist/server.cjs`) |
| `npm run lint` | TypeScript 정적 타입 검사 (`tsc --noEmit`) |
| `npm run clean` | 빌드 산출물(`dist`, `server.js`) 정리 |

> **배포 안내 (`/api/*` `405` 방지):**
> Cloud Gemini API 키 검증(`/api/agent/cloud-models`), 스트리밍 에이전트, CalDAV/Microsoft Graph 프록시, Web Push, WebSocket 협업 기능은 모두 Node/Express 서버를 필요로 합니다. 정적 파일만 호스팅하는 환경에서는 `POST /api/*` 요청이 `405` 또는 `404`로 거부되므로 반드시 `npm run build && npm start` 기반 풀스택 환경에서 운영해 주세요.

### 디렉터리 구조

```text
.
├── server.ts                  # Express + Vite/static + WebSocket 통합 엔트리
├── vite.config.ts             # Vite, Tailwind, PWA 설정
├── public/                    # 정적 자산, PWA 아이콘, sw-background-engine.js
└── src/
    ├── App.tsx                # 메인 워크스페이스 오케스트레이션
    ├── index.css              # Obsidian 다크 디자인 토큰 및 유리 표면 스타일
    ├── components/            # 캘린더 뷰, 모달, 사이드바, 공통 UI
    │   ├── chat/              # AI 컨시어지 채팅 및 모델 선택 팝오버
    │   ├── collab/            # 실시간 협업 룸 · SharePass 워크스페이스
    │   ├── composer/          # 일정 작성기 칩 팝오버 · 상세 드로어
    │   ├── notifications/     # 알림 설정 및 상태 UI
    │   ├── sync/              # 외부 캘린더 동기화 UI
    │   └── vault/             # 로컬 계정 게이트, 게스트 종료 모달, 법적 안내
    ├── constants/             # 카테고리, 프로젝트 프리셋, 법적/제작자 정보
    ├── data/                  # 게스트 체험용 샘플 이벤트
    ├── hooks/                 # 캘린더, 단축키, 협업, 동기화, 알림 커스텀 훅
    ├── i18n/                  # 다국어 리소스 (ko, en, ja) 및 로케일 유틸
    ├── server/                # Gemini, 보안, 동기화, Push, WS/Yjs 서버 모듈
    ├── services/              # API 클라이언트, Ollama, WebLLM, Yjs 문서 어댑터
    ├── shared/                # 클라이언트/서버 공유 스키마 및 프로토콜 상수
    └── utils/                 # 암호화, 로컬 계정, 파서, ICS/PDF 내보내기, 레이아웃
```

---

## English

**Vibe Calendar** is a VS Code-inspired, high-density event operations and scheduling workspace. It brings together a local-first zero-knowledge encrypted vault, natural-language event composition, dual time-zone comparison, a multi-engine AI concierge, real-time collaboration rooms, and E2EE SharePass editing in a single cohesive interface.

- Built by: **GOGUMA APP Team - Korean Center Global Network** (`master@goguma.app`)
- Languages: Korean (`ko`), English (`en`), Japanese (`ja`) with OS auto-detection (`auto`) and manual override
- Related Docs: [DESIGN.md](./DESIGN.md) · [SPEC.md](./SPEC.md)

### Key Features

- **Local Accounts & Isolated Guest Mode**
  - Multi-account browser vault encrypted with `AES-256-GCM` and `PBKDF2-SHA256` (600,000 iterations) under `vibe_account_vault_v3:*`
  - Passphrase (min. 8 chars), optional quick PIN (4/6 digits), one-time recovery key, and WebAuthn biometric unlock
  - New local accounts start completely clean with no hardcoded samples; Guest Mode runs in isolated `sessionStorage` with sample schedules and prompts to discard or migrate on exit
- **High-Density Calendar & Operations Workspace**
  - Four synchronized views: Month (`M`), Week (`W`), Day Agenda (`D`), and Operations Runsheet (`O`)
  - Project filtering, drag-and-drop rescheduling, Undo/Redo (`Ctrl/Cmd+Z`, `Ctrl/Cmd+Y`), and dual time-zone comparison
  - Natural-language composer with interactive chip override popovers, conflict detection, checklists, attachments, location previews, and safe React-based Markdown rendering
- **Multi-Engine AI Scheduling Concierge**
  - Server-proxied **Google Gemini** (`@google/genai`) streaming agent, grounded date discovery, and batch location enrichment
  - Local **Ollama** loopback proxy and in-browser **WebLLM** (`@mlc-ai/web-llm`) support
- **Real-Time Collaboration & E2EE SharePass**
  - WebSocket collaboration rooms (`/ws/collab`) for time-slot proposals and shared runsheets
  - Zero-Knowledge E2EE **Yjs CRDT** collaborative SharePass workspaces (`/ws/sharepass`)
- **External Sync, Export & PWA**
  - Bidirectional sync via Microsoft Graph OAuth2 + PKCE and RFC 4791 CalDAV
  - `.ics` import/export, PDF generation (`jspdf`), and share-card canvas export
  - VAPID Web Push background reminders and offline shell caching via `vite-plugin-pwa`

### Tech Stack

| Layer | Technologies |
| --- | --- |
| Frontend | React 19, TypeScript 5.8, Vite 6, Tailwind CSS 4, `lucide-react`, `i18next` |
| Backend | Express 4 (`server.ts`, `tsx`), WebSocket (`ws`), `zod`, `dotenv` |
| AI / Local LLM | `@google/genai`, `@mlc-ai/web-llm`, Ollama loopback proxy |
| Collab / Sync | `yjs`, `y-protocols`, `lib0`, `fast-xml-parser`, `web-push` |
| Export / PWA | `jspdf`, `vite-plugin-pwa`, Web Crypto API, WebAuthn |

### Getting Started

#### 1. Install Dependencies & Configure Environment

```bash
npm install
cp .env.example .env
```

Environment variables (from `.env.example`; never commit secrets):

| Variable | Description |
| --- | --- |
| `GEMINI_API_KEY` | Server-side API key for Gemini AI features |
| `VITE_GOOGLE_CLIENT_ID` | Optional client OAuth Client ID for Google integration |
| `MICROSOFT_CLIENT_ID` | Optional Microsoft Graph OAuth2 Client ID |
| `MICROSOFT_CLIENT_SECRET` | Optional Microsoft Graph OAuth2 Client Secret |
| `MICROSOFT_TENANT_ID` | Microsoft Tenant ID (default: `common`) |
| `APP_URL` | Base origin URL used for OAuth callbacks and same-origin checks |
| `VAPID_PUBLIC_KEY` | Optional Web Push VAPID public key |
| `VAPID_PRIVATE_KEY` | Optional Web Push VAPID private key |
| `VAPID_SUBJECT` | Web Push contact URI (default: `mailto:concierge@vibecalendar.app`) |

#### 2. Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start integrated Express + Vite dev server (`server.ts`, port `3000`) |
| `npm run build` | Build frontend (`vite build`) and bundle backend (`dist/server.cjs`) |
| `npm start` | Start production full-stack Node/Express server (`node dist/server.cjs`) |
| `npm run lint` | Run TypeScript type check (`tsc --noEmit`) |
| `npm run clean` | Remove build artifacts (`dist`, `server.js`) |

> **Deployment Note (Avoiding `405` on `/api/*`):**
> Cloud Gemini key verification (`/api/agent/cloud-models`), streaming AI commands, Microsoft Graph / CalDAV proxies, Web Push, and WebSocket collaboration all require the Node/Express server. Static-only hosting environments reject `POST /api/*` with `405` or `404`. Deploy as a full-stack server via `npm run build && npm start`.

### Project Structure

```text
.
├── server.ts                  # Integrated Express + Vite/static + WebSocket entry
├── vite.config.ts             # Vite, Tailwind, and PWA configuration
├── public/                    # Static assets, PWA icons, sw-background-engine.js
└── src/
    ├── App.tsx                # Main workspace orchestrator
    ├── index.css              # Obsidian dark design tokens and glass surfaces
    ├── components/            # Calendar views, modals, sidebar, shared UI
    │   ├── chat/              # AI concierge chat and model selector popover
    │   ├── collab/            # Live collab rooms & SharePass workspace
    │   ├── composer/          # Event composer chip popovers & details drawer
    │   ├── notifications/     # Reminder and push notification controls
    │   ├── sync/              # External calendar sync UI
    │   └── vault/             # Local account gate, guest exit modal, legal drawer
    ├── constants/             # Categories, project presets, creator/legal metadata
    ├── data/                  # Sample events used strictly in Guest Mode
    ├── hooks/                 # Calendar, shortcuts, collab, sync, reminder hooks
    ├── i18n/                  # Localization bundles (ko, en, ja) and utilities
    ├── server/                # Gemini, security, sync, push, WS/Yjs server modules
    ├── services/              # API client, Ollama, WebLLM, Yjs doc adapters
    ├── shared/                # Shared schemas and protocol path constants
    └── utils/                 # Crypto, local accounts, parsers, ICS/PDF, layout
```

---

© 2026 GOGUMA APP Team - Korean Center Global Network.
