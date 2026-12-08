# Trike — 기획

Rex 옆에 두는 네이티브 macOS 뷰어예요. 파일 트리, 코드, Markdown, git 변경, dev 서버 브라우저를 보여 줘요.
이름은 트리케라톱스의 애칭이에요. Rex의 짝꿍 공룡이고, 뿔 세 개는 세 가지 모드(파일, 변경, 브라우저)를 뜻해요.
지금은 뷰어지만 나중에 편집기나 ADE로 커질 수 있어요.

## 정한 것

- **무엇이든 열어요.** Rex 레포뿐 아니라 아무 파일이나 폴더를 열 수 있어요.
  - 여는 방법: ⌘O, 창에 끌어다 놓기, Finder "다음으로 열기", CLI `trike <경로>`, 최근 항목, Rex 패널에서 ⌘⇧E
  - git 레포가 아닌 폴더에는 변경 모드가 없어요.
  - git 밖의 파일 하나를 열면 트리 없이 그 파일만 보여요. 사이드바의 "폴더 보기 ⌘⇧O" 버튼으로 그 폴더를 열어요.
- **Plan B 구조**
  - 사이드바 맨 위 "열린 항목" 목록에 레포, 폴더, 파일을 섞어서 나열해요. Rex 세션 목록처럼 생겼어요.
    - ⌘1–9로 바로 가고, `+`(⌘O)로 하나 더 열어요.
    - 에이전트 작업 표시(●)는 해 보고 뺐어요(2026-12-08). Rex가 이미 보여 주고, "바뀌었다"만으로는 할 일이 분명하지 않아서예요.
  - 그 아래에는 고른 폴더의 트리가 와요. 제목 줄에 폴더 이름, 오른쪽에 체크아웃된 브랜치가 강조색으로 보여요.
    - 브랜치는 보기만 해요. Trike는 checkout을 하지 않아요. 터미널에서 바꾸면 `.git/HEAD` 변경을 보고 바로 따라가요.
    - ⌘←로 트리를 모두 접어요(Cursor처럼). 접기 버튼은 없어요.
    - 트리에 포커스가 있으면 키로 움직여요: ↑↓ 이동, → 폴더 열기, ← 닫기 또는 위로, ↵ 탭으로 열기, 스페이스 미리보기 탭.
    - 변경 모드에서는 트리 대신 변경 파일 목록이, ⌘⇧F 중에는 검색 결과가 와요.
  - 사이드바 오른쪽 끝을 끌어 폭을 바꿔요(200–480, 두 번 클릭하면 기본 268). ⌃⌘S로 숨겨요.
  - 연 파일은 카드 위쪽에 탭으로 떠요.
    - 한 번 클릭하면 미리보기 탭(기울임체)으로 열리고, 다음 클릭이 그 탭을 대신해요.
  - 카드 헤더 오른쪽에는 모드 버튼(파일 / 변경 / 브라우저, 아이콘만)과 편집기 버튼 두 개가 있어요.
    - 기본 코드 편집기로 열기, Finder에서 보기. 버튼은 앱 아이콘이에요(`trike://appicon`이 여백을 잘라 내줘요).
    - 편집기는 설치된 것을 찾아요(VS Code 계열, JetBrains, Zed 등). VS Code 계열과 JetBrains는 그 레포 창에서 파일을 열어요.
  - 파일, 폴더, 열린 항목에 우클릭하면 네이티브 메뉴가 떠요: Open in, Open With(Finder 목록), Reveal in Finder, Copy Path, Close.
  - 열린 폴더는 FSEvents로 지켜봐요. 트리, 파일, diff, HTML이 바로 갱신돼요.
- **생김새는 Rex를 따라요.**
  - 창 배경(사이드바) 위에 둥근 카드(radius 10)가 떠 있는 형태예요.
  - 신호등 버튼은 사이드바 맨 위 줄에 있어요.
  - 파일과 폴더 아이콘은 Symbols 아이콘 테마예요. herdr-mods의 code-explorer와 같은 규칙으로 골라요.
  - 나머지 아이콘은 Lucide(얇은 선, `strokeWidth 1.5`)예요. 사이드바 접기 버튼만 SF Symbol `sidebar.left`이고, `trike://symbol`이 그려 줘요.
- **테마는 Rex 내장 테마 42개(라이트 13, 다크 29)를 써요.**
  - 기본은 Rex를 따라가요. Rex의 다크와 라이트 테마 설정을 읽고, 시스템 모드에 맞는 쪽을 써요.
  - Settings(⌘,)에서 모드마다 다른 테마를 고를 수 있어요. 고르지 않으면 "Follow Rex"예요.
  - 앱이 앞으로 올 때마다 다시 읽어서, Rex에서 테마를 바꾸면 따라 바뀌어요.
  - 라이트 테마의 경고색은 글자용으로 진해서, ⌘F 강조는 라이트일 때 옅게 깔아요.
- **코드 하이라이트는 Shiki예요.** VS Code와 같은 TextMate 문법을 써요.
  - 테마는 Rex 테마의 ANSI 16색(`--super-tt-0…15`)을 TextMate 범위(scope)에 매핑해서 직접 만들어요.
  - 색은 `var(--tt-N)` 같은 CSS 변수로 넣어요. 그러면 테마가 바뀌어도 다시 칠하지 않고 변수만 바꾸면 돼요.
  - 큰 파일은 먼저 색 없이 보여 주고, 색은 나중에 입혀요.
- **Markdown**
  - markdown-it으로 그려요. GFM 표, 체크박스, 각주를 지원하고 DOMPurify로 걸러요.
  - 코드 블록은 Shiki로 칠해요.
  - 오른쪽에 목차를 두고, 스크롤하면 현재 위치를 표시해요.
  - 보기 / 원문 토글이 있어요. 원문 쪽은 나중에 편집기(CodeMirror 6 후보)가 들어갈 자리예요.
  - .md 기본 앱으로 등록할 수 있어요. 첫 실행 때 묻고, 나중엔 Settings › General에서 해요.
- **HTML 파일**: 보기 / 원문 토글이 있고, 보기는 네이티브 WKWebView를 카드에 얹어 그려요. 같은 폴더의 CSS, 스크립트, 이미지를 읽을 수 있고, 파일이 바뀌면 다시 불러요.
- **변경 모드**
  - 사이드바에 변경 파일 목록과 +/- 줄 수를 보여 줘요. 모드 버튼에 변경 개수 배지가 붙어요.
  - 카드에는 모든 파일의 diff가 이어서 나와요(@pierre/diffs, Rex 색으로 만든 `rex-diff` 테마). 바뀌지 않은 부분은 접어요.
  - unified와 split을 토글할 수 있어요.
- **브라우저 모드**
  - WKWebView예요. 뒤로·앞으로·새로고침 버튼과 주소창이 있어요.
  - 그 폴더에서 돌고 있는 dev 서버 포트를 칩(`:4321 astro`)으로 보여 줘요. 어디서 띄웠든 `lsof`로 찾아요(Rex 없이도 돼요).
- **⌘P 빨리 열기**: 파일 이름으로 찾는 팔레트예요. git 레포는 `git ls-files`, 아니면 폴더를 훑어요(의존성·빌드 폴더는 건너뛰어요).
- **⌘F 파일 안 찾기**: VS Code처럼 내용 위 오른쪽에 뜨는 찾기 창이에요. 대소문자, 단어 단위, 정규식, 개수, ⌘G / ⇧⌘G.
  - 코드와 Markdown은 화면 글자에서 찾아 CSS Custom Highlight API로 칠해요(DOM을 건드리지 않아요).
  - diff는 @pierre/diffs의 검색을 써요. 스크롤 밖의 파일까지 찾아요.
  - HTML 보기는 WKWebView 기본 찾기예요. 개수와 정규식은 없어요. 브라우저 모드에는 없어요.
- **⌘⇧F 폴더 찾기**: 사이드바에 트리 대신 결과가 파일별로 나와요. ⌘P와 같은 파일 목록을 Swift가 훑어요(1MB 넘는 파일과 바이너리는 건너뛰고, 결과는 2,000개까지).
  - 줄을 누르거나 ↑↓·↵로 고르면 그 파일이 열리고, ⌘F 찾기 창이 그 결과에 맞춰져요.
- **Settings (⌘,)**: Rex 설정 창처럼 생긴 별도 창이에요. 같은 웹 페이지를 `?settings`로 열어요.
  - General: Open in 편집기, .md 기본 앱
  - Themes: 라이트와 다크 모드마다 Follow Rex 또는 Rex 테마 하나

## 구조

Mac 전용이에요. Swift 껍데기 위에 화면 전부를 웹으로 그려요. Rex는 순수 네이티브(AppKit)지만, Trike는 코드, Markdown, diff, 브라우저가 어차피 웹이라 이렇게 해요.

- **Swift 껍데기** (`Sources/Trike`, SwiftPM, Swift 6, macOS 14+)
  - 창: 투명 타이틀바, 신호등 버튼, 창 전체를 채우는 WKWebView 하나
  - 다리: 웹이 `await trike.call("이름", 인자)`로 부르면 Swift가 답해요(`WKScriptMessageHandlerWithReply`). Swift는 웹에 이벤트(`open`, `theme` …)를 보내요.
  - 웹이 못 하는 일: 파일 읽기, `git`과 `rex` 실행, 테마 읽기, 단일 인스턴스, CLI, Finder 열기, 메뉴와 단축키
  - 브라우저 모드: 네이티브 WKWebView를 하나 더 만들어 카드 자리에 얹어요. 자리는 웹이 알려 줘요.
  - 리소스와 로컬 파일은 `trike://` 스킴으로 내줘요.
- **웹 UI** (`web/`, React + Vite + TypeScript, shadcn 없이): 사이드바, 트리, 탭, 카드, 코드, Markdown, diff, ⌘P, ⌘F, ⌘⇧F, 설정. 빌드 결과는 `Sources/Trike/Resources/Web`으로 가요.
- **`trike://` 호스트**: `app`(웹 빌드), `file`(로컬 이미지), `symbol`(SF Symbol PNG), `appicon`(앱 아이콘 PNG, 여백을 잘라요).
- **테마**: Swift가 `themes.json`의 `cssVariables`를 그대로 웹에 넘기면 `:root`에 넣어요. 창 배경처럼 네이티브로 칠하는 곳만 Swift가 같은 값을 읽어요.
- **개발**: `TRIKE_DEV_URL`을 주고 띄우면 앱이 Vite dev 서버를 불러와서, 웹을 고치면 바로 반영돼요.
- **단일 인스턴스**: `.app` 번들이라 LaunchServices가 하나만 띄워요. `trike` CLI는 `open -b dev.kimmojae.trike`로 경로를 넘기고, 앱은 `application(_:open:)`에서 받아요.
- **배포**: App Store 밖에서 해요. Developer ID 서명, 공증, DMG/Homebrew cask, Sparkle이에요. `git`과 `rex`를 실행해야 해서 샌드박스는 쓰지 않아요.

## 디자인

Doop 캔버스 `trike`: http://localhost:4300/c/aVycC0JSby (MCP `doop`, canvas id `aVycC0JSby`)

- **Page 1**: 화면 1–9 (Plan B)
  1. 파일: 트리와 코드
  2. Markdown: 렌더링과 목차
  3. 변경: 목록과 이어지는 diff
  4. 브라우저: dev 서버와 포트
  5. ⌘P
  6. git 밖 단일 파일
  7. 라이트 모드
  8. 빈 상태: 최근 항목과 끌어다 놓기
  9. git 아닌 폴더
- **Components**: 디자인 토큰(색, 반경, 글자 크기)과 컴포넌트가 있어요. TreeRow, OpenItems, FileTab, ModeSwitch, ChangeRow, PortChip, PaletteRow, RecentRow 등이에요.
- **"로고 — Trike"**: 로고 스케치예요.
  - 방향은 Ghostty 아이콘처럼 간결한 선으로 그린 캐릭터예요. `~/.config/ghostty/Ghostty.icns` 느낌이에요.
  - 정했어요. 원본은 `App/Logo/triceratops.svg`(PNG도 같은 곳)예요. 머리 하나에 뿔 셋, 눈 하나인 캐릭터예요.
- **앱 아이콘**: `App/AppIcon.icon` (Icon Composer 형식). `scripts/make-icon.sh`가 로고로 만들고, `scripts/bundle.sh`가 `actool`로 컴파일해요(`Assets.car`와 예전 macOS용 `AppIcon.icns`).
  - 레이어는 앞에서부터 뿔, 머리와 눈이에요. macOS 26이 레이어마다 Liquid Glass 광택을 입혀요.
  - herdr처럼 따뜻한 미색(`#E6E1D6`) 바탕 가운데에 아이콘의 88% 크기로 놓아요. 색과 그라데이션은 원본 로고 그대로예요.
  - 고치려면 Icon Composer로 `App/AppIcon.icon`을 열어도 돼요.
- **"탭 구조 — A안 / B안"**: 비교용으로만 남겨 둔 페이지예요. 결정은 B안이에요.
- 화면 8에 아직 `rexviewer ~/notes`라고 적혀 있어요. `trike`로 바꿔야 해요.
- 그 뒤에 만든 화면(Settings, ⌘F, ⌘⇧F, 편집기 버튼)은 캔버스에 없어요. 코드가 기준이에요.

## Rex와 맞물리는 부분

- **테마**
  - 테마 목록: `/Applications/Rex.app/Contents/Resources/SuperUI_SuperDesignTokens.bundle/Contents/Resources/themes.json` (42개). Trike에 복사하지 않고 Rex 안에서 읽어요. Rex가 없으면 목록이 비어요.
  - 테마마다 `source`(background, foreground, cursor, selectionBackground, ansi[16]), `semantic`, `cssVariables`, `displayP3Variables`가 있어요.
  - UI 색은 `cssVariables`에서 가져와요.
    - 바탕과 면: `--super-bg`, `--super-sidebar`, `--super-raised`, `--super-pane`
    - 선과 상태: `--super-border`, `--super-hover`, `--super-selected`
    - 글자: `--super-text`, `--super-text-secondary`, `--super-text-tertiary`
    - 강조와 신호: `--super-accent`, `--super-success`, `--super-warning`, `--super-danger`, `--super-info`
    - 터미널 색: `--super-tt-*`
- **설정**: defaults 도메인은 `com.superlogical.rex`예요. 쓰는 키는 `Workspace.darkThemeID`(예: basalt-shore), `Workspace.lightThemeID`(예: merino-light), `Workspace.terminalFontName`(코드 글꼴)이에요.
  - Trike 자신의 설정(UserDefaults `dev.kimmojae.trike`): `themeLight`, `themeDark`(없으면 Rex를 따라요), `editor`(Open in 편집기), `recents`(최근 항목 30개), `askedMarkdownDefault`.
- **CLI** (`rex`): 경로 후보는 `$REX_BIN`, `~/Library/Application Support/com.superlogical.rex/RexServer/Versions/Current/Rex Server.app/Contents/MacOS/rex`, `/opt/homebrew/bin/rex`예요.
  - `rex ls --json`: 세션 목록
  - `rex session inspect <id> --json`: 창, 레이어, 블록
  - `rex block call -b <id> process`: 전경 프로세스, cwd, 조상 프로세스
  - `rex block call -b <id> ports`: 열린 포트
  - `pwd`, `program_status` 액션도 있어요.
- **Rex 단축키**: `~/.config/rex/init.lua`의 `open_in_trike` 액션(⌘⇧E, ⌃Space→V)이 지금 패널의 cwd를 `open -b dev.kimmojae.trike <cwd>`로 Trike에 넘겨요. 예전 `open_rex_viewer` 액션은 지웠어요(2026-12-08). Rex 앱은 건드리지 않고 사용자 설정 파일만 써요.
- **원칙**: Rex가 Trike를 부르고, Trike는 Rex를 계속 지켜보지 않아요. 앱이 앞으로 올 때 한 번씩 물어봐요.

## 예전 코드 (참고용)

`~/Dev/Kimmojae/Repositories/rex-viewer` (git 아님, 961줄)

- `App.swift`
  - 단일 인스턴스예요. `$TMPDIR`의 lock 파일에 flock을 걸고, 이미 떠 있으면 `DistributedNotificationCenter`로 경로를 넘기고 끝나요.
  - 번들 없이 `swift build`로 만든 실행 파일이라 메뉴를 직접 만들어요.
- `Theme.swift`: themes.json을 읽어 동적 NSColor를 만들어요. `SymbolIcons`에는 code-explorer와 같은 아이콘 고르기 규칙이 있어요.
- `Rex.swift`: 위 CLI를 감싼 코드예요. 패널의 cwd와 에이전트 감지(claude, codex …), 포트를 다뤄요.
- `Git.swift`: `status --porcelain`과 `diff HEAD`를 다뤄요.
- `Symbols/`: Symbols 아이콘(`icons.json`과 `icons/files`, `icons/folders`, LICENSE)이에요. **그대로 가져다 쓰면 돼요.**
- `Web.swift`, `Views.swift`: highlight.js와 marked로 만든 첫 시도예요. 새로 짤 거라 구조만 참고해요.

## 참고하는 레포

- **code-explorer** (`~/Dev/Kimmojae/Repositories/herdr-mods/code-explorer`): Herdr 앱의 Files 패널 mod예요.
  - 아이콘 고르기 규칙, git 색과 폴더 ● 표시, 숨기는 파일
  - 에디터 찾기와 "열기" 동작
  - 변경 보기(HEAD와 나란히, 바뀐 단어 표시, 좁으면 한 열), 파일이 바뀌면 따라가기
- **Markdown Preview** (`~/Downloads/markdown-preview-main`, [pluk-inc/markdown-preview](https://github.com/pluk-inc/markdown-preview), MIT): 네이티브 macOS Markdown 뷰어예요. Xcode 프로젝트에 NSDocument 구조이고, 렌더링은 swift-markdown이라 Trike와 달라요. 구조는 따라가지 않고 아래만 참고해요.
  - 1단계
    - CLI: `Resources/bin/markdown-preview`. `open -b <번들 ID> "$@"` 한 줄이고, 인자가 없으면 `.`을 열어요.
    - 여는 경로: `md-preview/App/AppDelegate.swift`의 `application(_:open:)`에서 폴더와 파일을 나눠요. `applicationShouldHandleReopen`도 있어요.
    - 문서 타입: `Info.plist`. .md 말고도 .mdown, .mkd, .mdx 같은 확장자를 UTI로 선언해요.
  - 2단계
    - 로컬 이미지 스킴: `md-preview/Rendering/MarkdownAssetSchemeHandler.swift`
    - 미리 띄워 두는 WKWebView: `md-preview/Rendering/SpareReaderPool.swift`
    - 다시 연 문서의 첫 화면을 저장해 둔 이미지로 바로 보여 주기: `md-preview/Rendering/DocumentSnapshotCache.swift`
  - 3단계: 목차 사이드바와 현재 위치 표시. `samples/`의 Markdown 파일은 렌더링 테스트에 써요.
  - 7단계
    - ⌘P: `md-preview/Features/FileSearch`. 건너뛰는 폴더(`node_modules`, `build`, `DerivedData` 등), 12단계 깊이 제한, 최근 파일을 먼저 보여 주기
    - 첫 실행 때 .md 기본 앱 등록을 묻기, URL 스킴 `md-preview://file/<경로>`

## 만드는 순서 (합의)

1. **바탕**
   - SwiftPM 앱 `Trike`와 `.app` 번들 스크립트(Info.plist에 문서 타입 .md 등과 폴더), `trike` CLI, 단일 인스턴스
   - 창 하나에 웹뷰, 다리(`ping` 왕복), `trike://` 스킴
   - `web/`에 React + Vite 뼈대, 개발 모드
   - Rex 테마를 CSS 변수로 넣기
   - 다 됐다는 기준: `trike <경로>`로 창이 뜨고, Rex 테마 색으로 칠한 웹 화면에 그 경로가 보여요.
2. **웹 뷰어**
   - Shiki로 코드 보기. 페이지는 하나만 계속 띄워 두고 내용만 바꿔 넣어요.
   - 로컬 이미지를 `trike://`로 내주기
3. **Markdown**: Shiki 코드 블록, 목차, 보기 / 원문.
4. **Plan B 화면** (웹): 열린 항목, 트리, 파일 탭, ⌘O, 끌어다 놓기, git 밖 파일과 폴더, 빈 상태와 최근 항목.
5. **변경 모드**: diff도 Shiki로 칠해요.
6. **브라우저 모드**: `lsof`로 그 폴더의 dev 서버 포트를 찾아요.
7. **⌘P**, .md 기본 앱 등록.

1–7은 다 했어요. 그 뒤에 더한 것(2026-12-08): Rex 단축키, FSEvents 갱신, Liquid Glass 앱 아이콘과 새 로고, Lucide 아이콘, 사이드바 폭 조절과 브랜치 표시, HTML 보기, 편집기 열기와 우클릭 메뉴, ⌘F, ⌘⇧F, 라이트 테마 손보기, Settings, 트리와 검색 결과의 키보드 이동.

## 아직 안 정한 것

- 설치 위치(`/Applications` 또는 `~/Applications`)
