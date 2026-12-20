# 인수인계서 — 카드 사이트 채팅 (Daily Cards v2)

2026-12-20 저녁 작성. 같은 저장소에서 **게임 채팅**이 따로 돌아간다(인수인계서: `public/v2/games/HANDOVER.md`).
이 문서는 첫 진입용 요약이다. 자세한 규칙·코드 지도·이력은 저장소 루트 `CLAUDE.md`에 있다(길지만 필요한 장만 찾아 읽으면 됨).

---

## 0. 처음 열었을 때 할 일

1. 저장소 `songjh000043-max/-`를 받고 `npm install`을 돌린다.
2. **`TASTE.md`(재효 님 취향·성향 노트)를 꼭 읽는다.** 디자인·움직임·소통에서 무엇을 좋아하고 싫어하는지 실제 한 말과 함께 모아 두었다.
3. `CLAUDE.md`의 1장(배포)과 2장(작업 방식)은 꼭 읽는다. 3장 이후는 작업할 파일이 나올 때 찾아 읽는다.
4. `gh run list --repo songjh000043-max/- --limit 3`으로 마지막 배포가 성공했는지 본다(지금 마지막은 339 `points-games`, 성공).
5. `public/v2/games/REQUESTS.md`에 게임 채팅이 남긴 요청이 있는지 본다.
6. 화면 확인 도구(하니스)를 준비한다. 하니스는 `dev/harness/`에 있고, 파일 안 경로가 `/home/claude/...`로 고정돼 있다.
   ```
   mkdir -p /home/claude/shots && cp -r dev/harness /home/claude/tools
   ln -s "$(pwd)" /home/claude/-   # 저장소가 /home/claude/- 가 아니면
   cd /home/claude/tools && npm i @playwright/test@1.57.0   # pw.config가 여기서 돌 때 필요하면
   ```
   실행: 저장소 루트에서 `PW_CHANNEL=chrome npx playwright test -c /home/claude/tools/pw.config.mjs 이름.shot`. 결과는 `/home/claude/shots/`.

## 1. 프로젝트 한눈에

- 의대생 송재효(재효)의 카드 학습 PWA. 운영 주소 `https://daily-cards-8fe0b.web.app/v2/`.
- 순수 ES 모듈(빌드 없음) + Firebase(Auth, Firestore) + 서비스워커. 코드는 `public/v2/`.
- 저장소는 **공개**다. 비밀 키를 커밋하지 않는다.
- 사용자 실데이터: 덱 40여 개, 사진 수백 장(약 54MB), 공유 드라이브(관리자 = 재효)에 포켓몬 1~5세대 덱 등.

## 2. 사용자와 일하는 법 (지켜 온 약속)

- **보고·답변은 항상 한국어로, 짧게.** 항목별 ✓/✗, 원인 한 줄·고친 것 한 줄.
- 요청이 오면 체크리스트를 한 줄씩 보여 주고 바로 시작한다(승인 대기 없음). 항목이 끝날 때마다 "✓ 2/4 …" 한 줄.
- **속도가 최우선.** 화면만 바뀌는 수정은 끝나는 대로 하나씩 `[fast]`로 배포한다. 저장·동기화·학습 기록이 걸린 수정은 `[fast]` 없이 전체 테스트 후 배포한다.
- **CI 결과를 본 뒤에 보고한다**(`gh run watch <id> --exit-status`). 로컬 통과가 CI 통과는 아니다.
- **기능·버튼·단축키·화면을 바꾸면 튜토리얼(`tutorial.mjs`)과 사용설명서(app `guide`)도 같은 커밋에서 고친다.** 사용자가 말하지 않아도 매번. 보고에 "튜토리얼도 고침" 한 줄.
- 화면은 직접 찍어 보고 확인한다. 사용자에게 "테스트해 보세요"라고 넘기지 않는다.
- 디자인·움직임·문구 취향은 `TASTE.md`에 자세히. 새로 알게 된 취향은 그 파일의 해당 줄을 고쳐 쓴다.
- "왜 오래 걸렸어?" 같은 질문엔 3줄(원인/고친 것/앞으로). 시간을 지어내지 않는다.

## 3. 하지 말 것

- 저장 형식·id 변경, 학습 기록이 덮이거나 리셋될 수 있는 변경. 필요하면 먼저 물어본다.
- `account.mjs`·`remote.mjs`·`storage.mjs`(동기화)는 요청 없이는 건드리지 않는다.
- 운영 사이트에서 카드 수정·삭제·동기화 버튼·학습 평가 누르기(실데이터). 운영 확인은 사용자 크롬(Claude in Chrome)에서 읽기·탐색만.
- Firestore REST 목록·집계를 진단용으로 여러 번 돌리기(무료 할당량이 바닥났던 적 있음).
- `public/v2/games/` 안의 게임 코드 수정(게임 채팅 담당). 이 채팅은 그 폴더의 `BRIDGE.md`·`REQUESTS.md`만 고친다.
- 결제·카드 정보 입력.

## 4. 게임 채팅과의 분업

| | 카드 채팅(여기) | 게임 채팅 |
|---|---|---|
| 고치는 곳 | `public/v2/games/` 밖 전부 | `public/v2/games/` 안, `tests/browser/games-*.spec.mjs` |
| 포인트 | 적립 규칙·보관·표시·사용처 전부 관리 | `api.points`로 잔액 보기·쓰기만 |
| 약속 문서 | `games/BRIDGE.md` 관리(바꾸면 버전 올림) | 읽기만, 바꾸고 싶으면 요청 |

- 소통은 **`public/v2/games/REQUESTS.md`(요청함)**. 사용자가 "요청함 확인해"라고 하면 읽고 처리한 뒤 `[x]`와 `→ 답:`을 적는다.
- 게임 채팅도 같은 main에 push한다. 작업 시작과 push 전에 `git pull --rebase origin main`.
- 릴리스 번호(`node scripts/release.mjs 이름`)가 두 채팅에서 겹칠 수 있다. rebase 충돌이 나면 pull 후 release를 다시 돌린다.
- api를 바꾸면 `games-host.mjs`의 `API_VERSION`과 `BRIDGE.md`를 먼저 고치고, 요청함에 알린다.

## 5. 학습 포인트·게임 모드 (오늘 만든 것, 릴리스 339)

- `points.mjs`: 지갑. `earn/spend/balance/onChange`. localStorage `dc-points:<계정 키>`에 보관한다(학습 기록과 따로, **지금은 기기별**).
- 적립(`study.mjs` `award`): 학습 모드는 다시 보기·암기 완료를 누를 때 카드당 1점, 시험 모드는 채점 때 맞으면 2점·틀리면 1점. 한 번의 학습에서 카드마다 한 번만, 튜토리얼 연습 중엔 없음.
- 표시: 사이드바 메뉴 아래 `#pointsChip`, 설정 '학습 포인트' 칸.
- `games-host.mjs`: `games/index.mjs`의 `GAMES` 목록을 읽는다. 목록이 비어 있지 않으면 설정에 '게임 모드' 스위치가 생기고, 켜면 사이드바에 '게임'이 생긴다. 게임 화면은 route `game`.
- 테스트 '학습 포인트: …', 하니스 `pts.shot.mjs`. 운영 호스트가 아니면 `window.__dcSetGames([...])`로 가짜 게임을 넣어 볼 수 있다.

## 6. 열려 있는 것 (사용자 답을 기다리는 것 포함)

1. **포인트 계정 동기화** — 사용자에게 물어본 상태, 아직 답 없음. 지금은 폰·컴퓨터 포인트가 따로다. 테마·스킨 구입까지 가려면 합쳐야 한다. 클라우드 저장 형식에 항목을 하나 더하는 일이라 **답을 받은 뒤** 진행(받으면 `remote/storage` 쪽 작업 → `[fast]` 금지, 전체 테스트).
2. **포인트 사용처**: 학습 화면 테마·스킨 상점(사용자 계획, 아직 설계 전).
3. **학습 화면 안의 게임**: 처음 아이디어는 "문제 하나 풀 때마다 포켓몬 동작이 하나 나가는" 방식이었다. 지금은 메뉴의 별도 게임 화면만 있다. 게임 모양이 잡히면 요청함으로 받아 붙이기로 했다(BRIDGE '아직 없는 것' 참고: 학습 화면 안 게임 칸, 정답/오답 이벤트 신호).
4. **튜토리얼에 포인트·게임 단계**: 게임이 실제로 등록되면 넣는다. 사용설명서엔 '학습 포인트' 항목이 이미 있다.
5. **338 피드백 대기**: 넓은 화면에서 정답 전에도 발문을 해설 옆 폭으로 줄바꿈해 두어(발문이 안 움직이게) 발문 오른쪽이 조금 비어 보인다. 사용자가 거슬린다고 하면 "발문 글자 크기를 줄이는 방식"으로 바꾸기로 했다.
6. 사이트 이름 후보(Talk.ak / 딸깍) — 보류.
7. 저장 용량이 1GB 근처가 되면 사진·동영상을 Cloud Storage로 옮기기(설계 초안 `plans/`, CLAUDE.md 3장 account 줄).
8. 예전부터 보류: 즐겨찾기 개편, 빈칸 UI 최종안, JSON으로 기존 카드 수정(CLAUDE.md 6장).

## 7. 오늘(2026-12-20) 배포 흐름 요약

| 릴리스 | 내용 |
|---|---|
| 330 | AI로 만들기 ③ 부탁 팁 10개(사용자 문구), '전부 복사' = 도우미 지시문 원문(`AI_GUIDE`) |
| 331~334 | 튜토리얼 가이드: 누를 것만 밝고 나머지 옅은 회색, 가이드가 대상을 정확히 따라감, 말풍선 깜빡임 없앰, 다크 모드 회색 / 컴퓨터 학습 화면을 모든 유형 같은 '틀 카드'로, 사이트 전반 정리 |
| 335~337 | 학습 모드 버튼(객관식으로 4·5·15·직접 입력 / 주관식으로 / 실루엣으로), 三의 스위치 없앰. 모드 버튼은 action `study-as`(기존 테스트 선택자와 겹쳐서 두 번 실패했음) |
| 338 | 해설 칸 애니: 커튼처럼 열고 닫기, 접기·펴기 때 내용 고정, 발문이 안 움직이게(`sxPre`/`--sx-pw`) |
| 339 | 학습 포인트·게임 모드 뼈대, `games/` 폴더(CLAUDE.md·BRIDGE.md·REQUESTS.md) |

## 8. 환경 메모

- 셸에서 운영 사이트는 프록시로 막힘(403). 운영 확인은 사용자 크롬(Claude in Chrome).
- `npx playwright install`도 막힘 → 브라우저 테스트·하니스는 반드시 `PW_CHANNEL=chrome`(/usr/bin/google-chrome).
- 관련 테스트만: `timeout 150 env PW_CHANNEL=chrome npx playwright test --reporter=line --timeout=40000 --max-failures=2 -g "키워드"`. 전체 스위트(약 7분)는 마지막에 한 번이나 CI에 맡긴다.
- 커밋: `git -c user.name="Claude" -c user.email="noreply@anthropic.com" commit`, push: `git -c push.negotiate=true push -q origin HEAD:main`. `package-lock.json`은 커밋하지 않는다.
- 하니스 목록과 용도는 CLAUDE.md 곳곳에 `/home/claude/tools/이름.shot.mjs`로 적혀 있다. 많이 쓴 것: `tour.shot.mjs`(튜토리얼 전체를 눌러 보며 단계마다 사진, MOB=1/AW/AH/DARK), `sweep.shot.mjs`(사이트 전체 36장), `rev.shot.mjs`·`revlog.shot.mjs`(정답 공개 애니 프레임), `modes.shot.mjs`, `pts.shot.mjs`. 사진 모으기: `python3 /home/claude/tools/mont.py 출력.png a.png b.png …`, `grid.py`.
