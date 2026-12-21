# DESIGN.md — 바이브 캘린더 디자인 시스템 / Design System

[한국어](#-한국어) · [English](#-english)

---

## 한국어

### 1. 디자인 철학

바이브 캘린더의 UI는 **초 미니멀리즘 · 고밀도 워크벤치 · 정제된 유리 표면**을 지향합니다. 현재 코드베이스(`src/index.css`, `src/utils/eventTheme.ts`)는 **Cool Obsidian Surface + Pure Jewel Inlay** 원칙을 따릅니다.

- **무채색 옵시디언 캔버스**: 깊은 쿨 다크 톤(`#0a0c10` ~ `#151822`)을 기본으로 하여 장시간 행사 공정 관리에서도 시각적 피로를 낮춥니다.
- **절제된 색채 사용(Jewel Inlay)**: 일정 카드 전체를 원색으로 채우지 않고, 중립 유리 표면 위 좌측 **2px 수직 인레이**, 도트, 호버 1px 그라데이션 테두리에만 프로젝트/카테고리 색상을 응축합니다.
- **명확한 정보 계층**: VS Code 워크벤치처럼 좌/우 보조 패널과 중앙 캘린더 캔버스를 직각에 가까운 얇은 헤어라인 경계(`rgba(255, 255, 255, 0.07)`)로 구분합니다.
- **모바일 미니멀리즘**: 첫 화면(특히 `VaultIntroGate`)은 모바일 한 뷰포트 안에 핵심 진입 요소가 안정적으로 담기도록 여백과 부가 항목을 축소하고, 고급 옵션은 접힘 영역으로 정리합니다.

### 2. 핵심 컬러 토큰 (`src/index.css`)

| 토큰 | 값 | 용도 |
| --- | --- | --- |
| `--bg-canvas` | `#0a0c10` | 앱 전체 기본 배경 캔버스 |
| `--bg-surface` | `#0e1017` | 사이드바, 인스펙터, 기본 패널 표면 |
| `--bg-elevated` | `#151822` | 모달, 팝오버, 상승 레이어 표면 |
| `--bg-surface-muted` | `#0c0e13` | 보조 헤더, 비활성 영역 |
| `--bg-hover` | `rgba(255, 255, 255, 0.06)` | 인터랙티브 항목 호버 배경 |
| `--bg-active` | `rgba(255, 255, 255, 0.12)` | 활성 선택 배경 |
| `--border-subtle` | `rgba(255, 255, 255, 0.07)` | 그리드 및 패널 기본 헤어라인 |
| `--border-strong` | `rgba(255, 255, 255, 0.15)` | 강조 경계선 |
| `--text-primary` | `#f4f6fa` | 주요 제목, 본문, 활성 값 |
| `--text-secondary` | `#a1abbf` | 보조 레이블, 메타데이터 |
| `--text-muted` | `#6f798e` | 비활성/힌트 텍스트 |
| `--accent-primary` | `#e2e8f0` | 중립 모노크롬 주요 강조 |
| `--glass-popover-bg` | `linear-gradient(180deg, rgba(24,28,39,0.94) ... rgba(12,14,21,0.96))` | 팝오버/드롭다운 유리 배경 |
| `--chip-surface-bg` | `rgba(23, 27, 38, 0.68)` | 월간 이벤트 칩 배경 |
| `--block-surface-bg` | `linear-gradient(180deg, rgba(24,28,39,0.80) ... rgba(18,21,30,0.86))` | 주간/일간 시간 블록 배경 |
| `--selected-surface-bg` | `rgba(27, 32, 46, 0.92)` | 선택된 일정 표면 |

### 3. 프로젝트 & 카테고리 주얼 액센트 (`src/utils/eventTheme.ts`)

| 프로젝트 / 카테고리 | 클래스 | RGB / Hex 액센트 |
| --- | --- | --- |
| 새틴 샴페인 골드 | `.luxury-accent-gold` | `#e6c875` (`230 200 117`) |
| 임페리얼 인디고 | `.luxury-accent-indigo` | `#8b96f8` (`139 150 248`) |
| 세이지 에메랄드 | `.luxury-accent-emerald` | `#56d4a8` (`86 212 168`) |
| 미드나잇 사파이어 | `.luxury-accent-sapphire` | `#73b0fa` (`115 176 250`) |
| 로즈 브론즈 | `.luxury-accent-rose` | `#f28799` (`242 135 153`) |
| 리걸 아메시스트 | `.luxury-accent-amethyst` | `#c596f8` (`197 150 248`) |
| 에스프레소 앰버 | `.luxury-accent-amber` | `#e3ab5b` (`227 171 91`) |
| 플래티넘 슬레이트 | `.luxury-accent-slate` | `#cbd5e1` (`203 213 225`) |
| 업무 (Work) | `.luxury-accent-work` | `127 166 248` |
| 방문·출장 (Travel) | `.luxury-accent-travel` | `88 209 168` |
| 식사·모임 (Dining) | `.luxury-accent-dining` | `223 181 115` |
| 개인 (Personal) | `.luxury-accent-personal` | `184 156 246` |
| 행사·세미나 (Seminar) | `.luxury-accent-seminar` | `230 143 160` |
| 기타 (Other) | `.luxury-accent-other` | `148 163 184` |

### 4. 타이포그래피 & 스케일

- **서체**: `Pretendard Variable`, `Pretendard`, `-apple-system`, `BlinkMacSystemFont`, `system-ui`, `sans-serif`
- **OpenType 기능**: `font-feature-settings: "cv02", "cv03", "cv04", "cv11"`, 시간·날짜·카운터에 `.tabular-nums` (`font-variant-numeric: tabular-nums`) 필수 적용
- **크기 계층**:
  - `text-[11px]`: 미세 캡션, 타임스탬프, 배지 메타데이터
  - `text-xs` (`12px`): 칩, 입력 필드, 버튼, 컨트롤 레이블
  - `text-sm` (`14px`): 본문 내용, 일정 제목, 기본 패널 타이틀
- **컨트롤 높이 규격**:
  - 컴팩트 칩/필: `h-7` (`28px`)
  - 기본 입력/셀렉트: `h-8` (`32px`)
  - 주요 액션 버튼: `h-9` (`36px`)

### 5. 레이아웃, 반응형 & 터치 인체공학

- **동적 뷰포트 높이**: 모바일 브라우저 주소창 클리핑 방지를 위해 `100vh`/`h-screen` 대신 `h-dvh`, `min-h-dvh` 사용
- **Safe Area 지원**: 하단 액션 바 및 드로어에 `pb-[env(safe-area-inset-bottom)]` 적용
- **최소 터치 영역**: 모바일(`< sm`) 환경의 아이콘 전용 버튼 및 닫기 컨트롤은 시각 크기를 간결하게 유지(`w-3.5 h-3.5` ~ `w-4 h-4`)하면서 최소 `32px × 32px` 히트박스(`min-h-8 min-w-8` 또는 `p-2`)를 보장
- **가로 오버플로 방지**: `html, body`에 `overflow-x: clip; overscroll-behavior-x: none;` 적용
- **스크롤바**: `6px` 슬림 커스텀 스크롤바(숨김이 필요한 탭/바에는 `.no-scrollbar` 사용)

### 6. 표면 효과, 모션 & 접근성

- **유리 테두리(`.luxury-glass-border`)**: 내부 블러 간섭이 없는 `1px` CSS 마스크 기반 방향성 그라데이션 링(`145deg`)
- **카드/칩 호버**: `::before`(중립 헤어라인)와 `::after`(주얼 액센트 링) 간 `opacity`만 `150ms cubic-bezier(0.16, 1, 0.3, 1)`로 전환해 레이아웃 리플로 최소화
- **피드백 애니메이션**:
  - `.vault-shake`: 잘못된 패스프레이즈/PIN 입력 시 `180ms` 미세 수평 흔들림
  - `.chip-detected-pulse`: 자연어 파싱으로 속성이 감지된 칩에 `380ms` 펄스 강조
- **접근성**:
  - `prefers-reduced-motion: reduce` 감지 시 모든 트랜지션/키프레임 비활성화
  - 키보드 포커스 링(`*:not(input):not(textarea):not(select):focus-visible`) 유지
  - 아이콘은 `lucide-react` 단색 선형 아이콘으로 통일(장식성 Sparkles 계열 대신 직관적 기능 아이콘 우선)

### 7. 다국어(i18n) UI 원칙

- 모든 고정 문구는 `ko`, `en`, `ja` 리소스 및 `useLocaleText`로 번역하여 언어 전환 시 미번역 문자열이 노출되지 않도록 유지
- `auto` 모드에서는 `navigator.languages` → `navigator.language` → `Intl.DateTimeFormat` 순으로 언어 감지(미지원 언어는 `en` 폴백)

---

## English

### 1. Design Philosophy

Vibe Calendar is built around **minimalist calm, high-density workbench ergonomics, and precision glass surfaces**. The current implementation (`src/index.css`, `src/utils/eventTheme.ts`) follows the **Cool Obsidian Surface + Pure Jewel Inlay** principle.

- **Achromatic Obsidian Canvas**: A deep cool-dark foundation (`#0a0c10`–`#151822`) reduces visual fatigue during extended event operations planning.
- **Restrained Color (Jewel Inlay)**: Instead of flooding event cards with saturated fills, project and category hues are concentrated in a **2px vertical left inlay**, subtle status dots, and 1px directional hover rings over neutral glass surfaces.
- **Crisp Workbench Hierarchy**: Inspired by VS Code, the center calendar canvas and side panels are separated by ultra-thin hairlines (`rgba(255, 255, 255, 0.07)`) with minimal ornament.
- **Mobile Minimalism**: Entry screens (especially `VaultIntroGate`) prioritize calm single-viewport framing on mobile by hiding secondary marketing stacks and tucking extra parameters inside collapsible controls.

### 2. Core Color Tokens (`src/index.css`)

| Token | Value | Usage |
| --- | --- | --- |
| `--bg-canvas` | `#0a0c10` | Primary application backdrop |
| `--bg-surface` | `#0e1017` | Sidebars, inspector, default panels |
| `--bg-elevated` | `#151822` | Modals, popovers, elevated layers |
| `--bg-surface-muted` | `#0c0e13` | Secondary strips and muted headers |
| `--bg-hover` | `rgba(255, 255, 255, 0.06)` | Interactive hover surface |
| `--bg-active` | `rgba(255, 255, 255, 0.12)` | Active/pressed surface |
| `--border-subtle` | `rgba(255, 255, 255, 0.07)` | Grid and panel hairlines |
| `--border-strong` | `rgba(255, 255, 255, 0.15)` | Emphasized borders |
| `--text-primary` | `#f4f6fa` | Headings, primary copy, active values |
| `--text-secondary` | `#a1abbf` | Labels and secondary metadata |
| `--text-muted` | `#6f798e` | Hints and muted metadata |
| `--accent-primary` | `#e2e8f0` | Neutral monochrome primary accent |
| `--glass-popover-bg` | `linear-gradient(180deg, rgba(24,28,39,0.94) ... rgba(12,14,21,0.96))` | Translucent popover surface |
| `--chip-surface-bg` | `rgba(23, 27, 38, 0.68)` | Month-view event chip fill |
| `--block-surface-bg` | `linear-gradient(180deg, rgba(24,28,39,0.80) ... rgba(18,21,30,0.86))` | Week/Day time block fill |
| `--selected-surface-bg` | `rgba(27, 32, 46, 0.92)` | Selected event surface |

### 3. Project & Category Jewel Accents (`src/utils/eventTheme.ts`)

| Project / Category | Class | RGB / Hex Accent |
| --- | --- | --- |
| Satin Champagne Gold | `.luxury-accent-gold` | `#e6c875` (`230 200 117`) |
| Imperial Indigo | `.luxury-accent-indigo` | `#8b96f8` (`139 150 248`) |
| Sage Emerald | `.luxury-accent-emerald` | `#56d4a8` (`86 212 168`) |
| Midnight Sapphire | `.luxury-accent-sapphire` | `#73b0fa` (`115 176 250`) |
| Rose Bronze | `.luxury-accent-rose` | `#f28799` (`242 135 153`) |
| Regal Amethyst | `.luxury-accent-amethyst` | `#c596f8` (`197 150 248`) |
| Espresso Amber | `.luxury-accent-amber` | `#e3ab5b` (`227 171 91`) |
| Platinum Slate | `.luxury-accent-slate` | `#cbd5e1` (`203 213 225`) |
| Work | `.luxury-accent-work` | `127 166 248` |
| Travel / Visit | `.luxury-accent-travel` | `88 209 168` |
| Dining / Gathering | `.luxury-accent-dining` | `223 181 115` |
| Personal | `.luxury-accent-personal` | `184 156 246` |
| Event / Seminar | `.luxury-accent-seminar` | `230 143 160` |
| Other | `.luxury-accent-other` | `148 163 184` |

### 4. Typography & Sizing Scale

- **Font Stack**: `Pretendard Variable`, `Pretendard`, `-apple-system`, `BlinkMacSystemFont`, `system-ui`, `sans-serif`
- **OpenType & Numerals**: `font-feature-settings: "cv02", "cv03", "cv04", "cv11"`; clocks, dates, and counters use `.tabular-nums` (`font-variant-numeric: tabular-nums`)
- **Scale**:
  - `text-[11px]`: Subtle captions, timestamps, metadata badges
  - `text-xs` (`12px`): Chips, inputs, buttons, and control labels
  - `text-sm` (`14px`): Body content, event titles, primary headers
- **Control Heights**:
  - Compact chips / pills: `h-7` (`28px`)
  - Standard inputs / selects: `h-8` (`32px`)
  - Primary action buttons: `h-9` (`36px`)

### 5. Layout, Responsiveness & Touch Ergonomics

- **Dynamic Viewport Height**: Uses `h-dvh` / `min-h-dvh` instead of `100vh` / `h-screen` so mobile browser chrome does not clip bottom bars.
- **Safe Areas**: Bottom bars and drawers apply `pb-[env(safe-area-inset-bottom)]`.
- **Touch Targets**: Icon-only buttons and dismiss controls keep crisp visual glyphs (`w-3.5 h-3.5`–`w-4 h-4`) while maintaining at least a `32px × 32px` hit area (`min-h-8 min-w-8` or `p-2`) on mobile (`< sm`).
- **Overflow Control**: `html, body` enforce `overflow-x: clip; overscroll-behavior-x: none;`
- **Scrollbars**: Slim `6px` custom scrollbars with `.no-scrollbar` utility for compact horizontal strips.

### 6. Surface Craft, Motion & Accessibility

- **Glass Borders (`.luxury-glass-border`)**: 1px masked gradient ring (`145deg`) avoiding inner-blur bleeding.
- **Hover Transitions**: Opacity-only crossfade between `::before` (neutral hairline) and `::after` (jewel accent ring) over `150ms cubic-bezier(0.16, 1, 0.3, 1)`.
- **Micro-Feedback**:
  - `.vault-shake`: `180ms` horizontal feedback shake on invalid passphrase/PIN entry.
  - `.chip-detected-pulse`: `380ms` subtle highlight when natural-language parsing detects a new field.
- **Accessibility**:
  - Full `prefers-reduced-motion: reduce` support disabling transitions and animations.
  - Visible keyboard focus rings for non-input controls.
  - Consistent monochrome line icons from `lucide-react` (preferring functional icons over decorative sparkle motifs).

### 7. Localization (i18n) Guidelines

- All UI labels must come from `ko`, `en`, `ja` locale dictionaries and `useLocaleText` so switching languages leaves no untranslated strings.
- `auto` mode resolves priority from `navigator.languages` → `navigator.language` → `Intl.DateTimeFormat`, falling back to `en` for unsupported browser locales.

---

© 2026 GOGUMA APP Team - Korean Center Global Network.
