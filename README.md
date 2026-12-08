# Trike

Rex 옆에 두는 macOS 뷰어예요. 파일 트리와 코드, Markdown, git 변경, dev 서버 브라우저를 보여 줘요.
Rex 레포뿐 아니라 아무 파일이나 폴더도 열 수 있어요.

아직 만드는 중이에요. 기획은 [docs/PLAN.md](docs/PLAN.md)에 있어요.

## 개발

Swift 껍데기(`Sources/Trike`) 위에 React 화면(`web/`)을 띄워요. 처음 한 번은 `cd web && npm install`을 해요.

- `scripts/bundle.sh`: 웹을 빌드하고 `build/Trike.app`을 만들어요. `release`를 주면 릴리스 빌드예요.
- `bin/trike [경로 ...]`: Trike로 열어요. 경로가 없으면 지금 폴더를 열어요.
- `scripts/dev.sh [경로 ...]`: Vite dev 서버에 붙여서 띄워요. `web/`을 고치면 바로 반영돼요. Swift를 고쳤으면 `scripts/bundle.sh`를 다시 돌려요.
- 웹 인스펙터: 창에서 오른쪽 클릭 › 요소 검사
