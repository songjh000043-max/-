# 게임 채팅 작업 노트 (public/v2/games/)

이 폴더는 Daily Cards v2(카드 학습 PWA) 안의 **게임 모드**다. 카드 사이트 본체는 다른 클로드 채팅("카드 채팅")이 맡는다.
사용자: 송재효(재효). 보고·답변은 항상 한국어로, 짧게(항목별 ✓/✗).

## 규칙
1. **고치는 곳은 `public/v2/games/` 안과 `tests/browser/games-*.spec.mjs`뿐.** 그 밖(app.mjs·study.mjs·style.css·sw.js·index.html·points.mjs·games-host.mjs …)은 읽기만.
   - 테스트는 브라우저 테스트로만(`npm test`는 사이트 단위 테스트 `tests/v2.test.mjs`만 돌려서 다른 단위 테스트 파일은 CI에서 안 돎).
   - 배포 때 `node scripts/release.mjs`가 sw.js·index.html·app.mjs·style.css의 릴리스 번호를 바꾸는 건 괜찮다.
   - 그 밖에는: 카드 사이트 쪽에 바라는 게 있으면 `REQUESTS.md`에 한 줄 쓰고 사용자에게 "카드 채팅에 요청함 확인시켜 달라"고 말한다.
2. 처음이면 `HANDOVER.md`(인수인계서)와 저장소 루트 `TASTE.md`(재효 님 취향 — 게임 채팅도 고쳐 쓸 수 있음)부터. 작업을 시작할 때마다 이 파일 → `BRIDGE.md` → `REQUESTS.md` 순서로 읽는다(카드 채팅의 답이 와 있을 수 있음).
3. 저장소 루트 `CLAUDE.md`는 카드 채팅용이다. 거기서는 **1장(배포 파이프라인)과 커밋·push·CI 확인 방법만** 따른다.
   - push 전 `git pull --rebase origin main`(카드 채팅도 같은 main에 push함).
   - 릴리스 번호는 `node scripts/release.mjs 이름`(충돌 나면 pull 후 다시 실행). 게임만 바꾼 push는 `[fast]` 가능.
   - CI(`gh run watch`) 결과를 본 뒤 보고.
4. **학습 기록은 절대 건드리지 않는다.** `ctx.state`·IndexedDB·Firestore·`dc-points:*`를 직접 읽거나 쓰지 않는다. 포인트는 `api.points`로만.
5. 게임 데이터는 `api.store`(작은 것) 또는 이름이 `dc-game-<id>`로 시작하는 자기 IndexedDB에만. 계정마다 따로(키에 `api.store.key`의 계정 부분을 쓰면 됨).
6. 게임 코드는 게임 모드를 켜고 게임 화면을 열 때만 불러와진다 — 전역 리스너·타이머는 `unmount`에서 반드시 정리, `pause`(다른 화면으로 감) 때는 소리·루프를 멈춘다.
7. 사이트 디자인은 무채색·둥근 모서리. 사이트 CSS 변수(`--surface --ink --muted --line --sub`)를 쓰면 라이트/다크가 맞는다. 게임 CSS는 게임 폴더 안 파일로, 선택자는 `.game-host` 아래로만.
8. 공개 저장소다. 비밀 키를 커밋하지 않는다.

## 폴더
- `index.mjs` — 게임 목록(게임 채팅이 관리). 게임 추가 = 한 줄.
- `<게임 id>/` — 게임 하나. 진입 모듈이 `mount(host, api)`를 내보낸다.
- `BRIDGE.md` — 카드 사이트와의 약속(카드 채팅이 관리, 버전 있음).
- `REQUESTS.md` — 두 채팅 사이 요청함.

## 포인트 제도 (알아 둘 만큼만)
사용자는 카드를 학습해 **학습 포인트**를 모은다(적립 규칙·보관은 카드 채팅 담당). 게임은 `api.points.balance()`로 보고 `api.points.spend(n, 이유)`로 쓴다. 게임이 포인트를 만들어 줄 수는 없다. 포인트는 나중에 테마·스킨 구입 등 다른 곳에도 쓰인다.

## 게임별 메모
### 포켓몬 (`pokemon`, 신오지방 1차 배포 완료 · `release 343` · 2026-12-21)
- **상태**: `public/v2/games/index.mjs` 등록·배포 완료(커밋 `082272a`, CI `50641734808` 전체 통과). 상세 구조·함정·백로그는 `HANDOVER.md` 참고.
- **구성**: `main.mjs` + `engine/{state,pokemon,battle,story}.mjs`(순수 ES, 자체 IDB `dc-game-pokemon`) + `ui/{assets,stage,battle_controls,menus}.mjs` + `style.css` + `data/`(0.66 MB, 232종·457기술·99특성·119도구·17장 48스테이지) + `assets/`(2.26 MB).
- **확정 방향**: 안 A(DS 도트 통일), 필드 걷기 없음(타운맵/공중날기만·배틀 무대 상시 메인), Pt 본가 스토리(`포켓몬스터 Pt 완전 정리.pdf` 대조 반영), 9세대 시스템(비전 스킬 슬롯 없이 해금·학습장치·도구 수치), 포인트 연동(배틀 1턴 `1 P`·센터 `1 P`·다른 곳으로 이동/공중날기/낚시 한 번/소중한 도구/필드 행동 `1 P`씩·같은 마을 안과 회복약은 `0 P`·값은 `data/rules.json` `pointCosts`·스프레이 야생 스킵), 지방 허브(신오 플레이 가능·8지방 `준비중`·챔피언 클리어 후 `전국 은행` 해제).
- **E2E 테스트**: `PW_CHANNEL=chrome npx playwright test tests/browser/games-pokemon.spec.mjs --reporter=line --timeout=60000` (스크린샷: `PK_SHOTS_DIR` 환경변수 지정).
- **참고 자료**: `.claude/ref/`(git 제외, 재효 님 맥 로컬).
