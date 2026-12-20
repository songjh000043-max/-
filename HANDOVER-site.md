# 인수인계서 — 카드 사이트 채팅 (Daily Cards v2)

2026-12-20 저녁 작성, **2026-12-21 새벽 고침**(릴리스 340~342 반영, 지금 이어받을 일은 6장 맨 위). 같은 저장소에서 **게임 채팅**이 따로 돌아간다(인수인계서: `public/v2/games/HANDOVER.md`).
이 문서는 첫 진입용 요약이다. 자세한 규칙·코드 지도·이력은 저장소 루트 `CLAUDE.md`에 있다(길지만 필요한 장만 찾아 읽으면 됨).

---

## 0. 처음 열었을 때 할 일

1. 저장소 `songjh000043-max/-`를 받고 `npm install`을 돌린다.
2. **`TASTE.md`(재효 님 취향·성향 노트)를 꼭 읽는다.** 디자인·움직임·소통에서 무엇을 좋아하고 싫어하는지 실제 한 말과 함께 모아 두었다.
3. `CLAUDE.md`의 1장(배포)과 2장(작업 방식)은 꼭 읽는다. 3장 이후는 작업할 파일이 나올 때 찾아 읽는다.
4. `gh run list --repo songjh000043-max/- --limit 3`으로 마지막 배포가 성공했는지 본다(지금 마지막은 342 `reveal-start`, 커밋 `305f339`, 성공. 작업 트리는 깨끗하다).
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

- `points.mjs`: 지갑. `earn/spend/balance/onChange`. 이 기기의 누적값은 localStorage `dc-points:<계정 키>`에 둔다. **341부터 계정 전체로 합친다**: 기기 id(`dc-device`)마다 누적값을 `settings.points = {earned:{기기:n}, spent:{기기:n}}`에 실어 동기화하고(`stamp` — `app.mjs` `mutate` 직전), 합칠 때는 칸마다 큰 값(`model.mjs` `mergePoints`), 받을 때 `absorb`. `balance()`·`totals()`는 모든 기기의 합. `storage.mjs`가 정해진 칸만 올리기 때문에 최상위가 아니라 `settings` 안에 두었다. 로그(`history`)는 기기별.
- 적립(`study.mjs` `award`): 학습 모드는 다시 보기·암기 완료를 누를 때 카드당 1점, 시험 모드는 채점 때 맞으면 2점·틀리면 1점. 한 번의 학습에서 카드마다 한 번만, 튜토리얼 연습 중엔 없음.
- 표시: 사이드바 메뉴 아래 `#pointsChip`, 설정 '학습 포인트' 칸.
- `games-host.mjs`: `games/index.mjs`의 `GAMES` 목록을 읽는다. 목록이 비어 있지 않으면 설정에 '게임 모드' 스위치가 생기고, 켜면 사이드바에 '게임'이 생긴다. 게임 화면은 route `game`.
- 테스트 '학습 포인트: …', 하니스 `pts.shot.mjs`. 운영 호스트가 아니면 `window.__dcSetGames([...])`로 가짜 게임을 넣어 볼 수 있다.

## 6. 열려 있는 것 (사용자 답을 기다리는 것 포함)

**지금 이어받을 일(2026-12-21 기준, 위에서부터)**

- **A. 주관식 '정답 보기' 끊김 — 미해결일 수 있음.** 사용자 신고: '주관식 정답보기 때 애니, 해설 열려 있을 때 아직 끊기는 거 같다'. 1440×900에서 주관식 4유형(basic 사진 없음 / 사진 있음 / image / 긴 발문+긴 해설)을 매 프레임 재 보니 거의 매끄러웠고, 긴 카드 공개에서 **가끔** 첫 화면 프레임이 33ms로 길어지며 시작이 두 배(발문 63px)로 건너뛰는 것만 잡혔다(다시 재면 안 나옴). 342에서 `study.mjs` `playReveal`을 래퍼로 감싸 공개 때 생기는 애니를 첫 키프레임에 붙잡았다가 두 번째 rAF에 함께 시작하게 했다(본체는 `playRevealNow`). 대가는 출발이 1~2프레임(17~34ms) 늦는 것. **이게 사용자가 본 끊김인지는 확인되지 않았다.** 사용자에게 '사진 있는 카드인지, 시작·중간·끝 중 어디인지'를 물어 둔 상태. 또 끊긴다고 하면 볼 후보(전부 추측): ① 공개 중 `paddingRight`·`marginRight`를 420ms 동안 매 프레임 레이아웃으로 움직이는 곳(`playRevealNow`의 '주관식 side explanation' 블록) → transform으로 바꾸기 ② 사진 있는 카드의 `height` 애니 ③ `bindCardHead`의 `pinTick`. 실제 기기(고주사율 모니터)에서만 보일 수 있으니 측정은 CPU 4~6배 느리게도 한다. 반대로 '한 박자 느려졌다'고 하면 래퍼를 rAF 한 번으로 줄이거나 되돌린다. 측정 하니스는 저장소에 없다(로컬 임시 폴더에만 있었음) — `dev/harness/revealanim.shot.mjs`·`frames.shot.mjs`를 본떠 클릭 뒤 매 rAF마다 발문·사진·정답·해설의 rect·opacity·clip-path와 프레임 간격을 기록하면 된다.
- **B. 포인트 합치기(341) 실제 확인이 안 됐다.** 단위 테스트(`mergePoints`)와 CI만 통과했다. 두 기기를 오가는 브라우저 테스트는 틀이 없어 없다. 사용자에게 '컴퓨터·폰에서 각각 카드 한 장 평가한 뒤 양쪽 포인트가 같은지' 봐 달라고 했고 답을 기다리는 중. 알려진 한계: 게임에서 쓰기만 한 차감은 다음 저장(다음 평가) 때 올라간다 — 거슬린다고 하면 `spend` 뒤에도 저장을 한 번 일으킨다(쓰기 비용 확인). 옛 릴리스가 캐시된 기기가 settings를 덮으면 한쪽 칸이 잠깐 빠질 수 있으나 그 기기의 다음 저장 때 복구된다.
- **C. JSON 다시 가져오기(340) 화면을 눈으로 못 봤다.** 한 줄 요약('수정 n장 · 새 카드 n장 · 그대로 n장')과 '반영' 버튼의 모양을 하니스로 찍어 `TASTE.md` 2장 기준(무채색, 정신 사납지 않게)으로 한 번 확인할 것. 알려진 한계: ① 요약이 떠 있는 동안 같은 카드를 따로 고치면 반영 때 파일을 읽은 시점 내용으로 덮인다 ② 서식 있는 문제·정답은 글자가 바뀌면 서식(`frontHtml`)이 빠진다 ③ 맞추기는 JSON만(CSV·TSV는 늘 새 카드) ④ 파일의 빈 값(`""`, `[]`)은 무시해서 파일로 내용을 비울 수는 없다(의도한 것 — 데이터 보존).
- **D. 맥에서 하니스가 바로 안 돈다.** `dev/harness`가 `/home/claude/...` 고정 경로를 쓴다 → 환경 변수로 바꾸는 작업이 아직 안 됐다(8장).
- **E. 로컬에서 실패하는 테스트 1개**: 'real PDF.js imports…' — 이 맥의 작업 폴더에 `public/v2/vendor`(PDF.js)가 없어서다. CI에서는 통과한다. 'PDF 문제지: deck export…'는 로컬에서 한 번 실패 후 재실행에 통과(원인 미확인, CI는 통과).

**예전부터 열려 있는 것**

1. ~~포인트 계정 동기화~~ — 341에서 끝남(5장, 위 B).
2. **포인트 사용처**: 학습 화면 테마·스킨 상점(사용자 계획, 아직 설계 전).
3. **학습 화면 안의 게임**: 처음 아이디어는 "문제 하나 풀 때마다 포켓몬 동작이 하나 나가는" 방식이었다. 지금은 메뉴의 별도 게임 화면만 있다. 게임 모양이 잡히면 요청함으로 받아 붙이기로 했다(BRIDGE '아직 없는 것' 참고: 학습 화면 안 게임 칸, 정답/오답 이벤트 신호).
4. **튜토리얼에 포인트·게임 단계**: 게임이 실제로 등록되면 넣는다. 사용설명서엔 '학습 포인트' 항목이 이미 있다.
5. **338 피드백 대기**: 넓은 화면에서 정답 전에도 발문을 해설 옆 폭으로 줄바꿈해 두어(발문이 안 움직이게) 발문 오른쪽이 조금 비어 보인다. 사용자가 거슬린다고 하면 "발문 글자 크기를 줄이는 방식"으로 바꾸기로 했다.
6. 사이트 이름 후보(Talk.ak / 딸깍) — 보류.
7. 저장 용량이 1GB 근처가 되면 사진·동영상을 Cloud Storage로 옮기기(설계 초안 `plans/`, CLAUDE.md 3장 account 줄).
8. 예전부터 보류: 즐겨찾기 개편, 빈칸 UI 최종안(CLAUDE.md 6장). JSON으로 기존 카드 수정은 340에서 끝남.

## 7. 오늘(2026-12-20) 배포 흐름 요약

| 릴리스 | 내용 |
|---|---|
| 330 | AI로 만들기 ③ 부탁 팁 10개(사용자 문구), '전부 복사' = 도우미 지시문 원문(`AI_GUIDE`) |
| 331~334 | 튜토리얼 가이드: 누를 것만 밝고 나머지 옅은 회색, 가이드가 대상을 정확히 따라감, 말풍선 깜빡임 없앰, 다크 모드 회색 / 컴퓨터 학습 화면을 모든 유형 같은 '틀 카드'로, 사이트 전반 정리 |
| 335~337 | 학습 모드 버튼(객관식으로 4·5·15·직접 입력 / 주관식으로 / 실루엣으로), 三의 스위치 없앰. 모드 버튼은 action `study-as`(기존 테스트 선택자와 겹쳐서 두 번 실패했음) |
| 338 | 해설 칸 애니: 커튼처럼 열고 닫기, 접기·펴기 때 내용 고정, 발문이 안 움직이게(`sxPre`/`--sx-pw`) |
| 339 | 학습 포인트·게임 모드 뼈대, `games/` 폴더(CLAUDE.md·BRIDGE.md·REQUESTS.md) |
| 340 | **JSON 다시 가져오기**(`fc948f4`): 같은 덱에 JSON을 다시 올리면 이미 있는 카드는 새로 만들지 않고 고친다. 내보내기 파일에 카드 `id` 추가(저장 형식은 그대로). 맞추기는 대상 덱 안에서만 — ① `id` ② 없으면 유형과 문제 글이 글자까지 같고 덱·파일 양쪽에 한 장씩일 때(`model.mjs` `matchImport`). JSON에 **적힌 항목만** 바꾸고(`writtenFields`, 빈 값은 안 적힌 것으로 침), 파일에 없는 카드는 그대로(삭제 없음). 맞은 카드는 기존 카드 id를 단 초안이 되어 워크숍 저장 경로를 그대로 탄다 → 연동 덱 창(`chooseLinkedDecks`) 한 번, 암기 완료 유지, '실행 취소' 한 번으로 전체 복구. 새 카드만 있는 파일은 예전처럼 바로 들어간다. `ai-format.mjs`에 '이미 만든 카드 수정' 절(사용자 결정: 방식이 복잡하니 AI 프롬프트가 잘 알려 주게), 튜토리얼·사용설명서 반영. |
| 341 | **포인트 계정 합치기**(`11eb54a`, 사용자 '포인트 컴퓨터 폰 합쳐'): 5장 참고. `[fast]` 아님. |
| 342 | **정답 공개 애니 시작 튐**(`305f339`, `[fast]`): 6장 A 참고. |

## 8. 환경 메모

- 셸에서 운영 사이트는 프록시로 막힘(403). 운영 확인은 사용자 크롬(Claude in Chrome).
- `npx playwright install`도 막힘 → 브라우저 테스트·하니스는 반드시 `PW_CHANNEL=chrome`(/usr/bin/google-chrome).
- 관련 테스트만: `timeout 150 env PW_CHANNEL=chrome npx playwright test --reporter=line --timeout=40000 --max-failures=2 -g "키워드"`. 전체 스위트(약 7분)는 마지막에 한 번이나 CI에 맡긴다.
- 커밋: `git -c user.name="Claude" -c user.email="noreply@anthropic.com" commit`, push: `git -c push.negotiate=true push -q origin HEAD:main`. `package-lock.json`은 커밋하지 않는다.
- 하니스 목록과 용도는 CLAUDE.md 곳곳에 `/home/claude/tools/이름.shot.mjs`로 적혀 있다. 많이 쓴 것: `tour.shot.mjs`(튜토리얼 전체를 눌러 보며 단계마다 사진, MOB=1/AW/AH/DARK), `sweep.shot.mjs`(사이트 전체 36장), `rev.shot.mjs`·`revlog.shot.mjs`(정답 공개 애니 프레임), `modes.shot.mjs`, `pts.shot.mjs`. 사진 모으기: `python3 /home/claude/tools/mont.py 출력.png a.png b.png …`, `grid.py`.
- **맥(Orca) 환경에서 다른 점**(2026-12-20 밤부터 여기서 작업): `/home/claude/...`를 만들 수 없다(하니스 경로를 바꿔야 함). `timeout` 명령이 없다 → playwright `--timeout`·`--global-timeout`. Chrome은 `/Applications/Google Chrome.app`, `PW_CHANNEL=chrome` 그대로. `gh`는 로그인돼 있다(풀리면 사용자에게 `gh auth login` → `gh auth setup-git` 부탁). 운영 사이트는 셸에서 열리고(`curl`로 `app.mjs?v=번호` 확인 가능), 화면은 Orca 내장 브라우저(`orca tab create --url …` → `orca snapshot`/`orca screenshot`)로 본다 — `orca eval`·`orca tab close`는 안 됐다. 그 브라우저는 로그인이 안 돼 있어 계정 데이터(포인트 합 등)는 못 본다. **읽기·탐색만.**
- 작업 브랜치는 `work/site`, 배포는 `git pull --rebase origin main` → `git push origin HEAD:main`. 로컬에서 전체 브라우저 스위트는 돌리지 않는다(관련 테스트만, 전체는 CI 4샤드).
