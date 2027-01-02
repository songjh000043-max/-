# 인수인계서 — 게임 채팅 (Daily Cards v2 게임 모드 · 포켓몬 신오지방 v1 배포 완료)

2026-12-21 갱신. 이 채팅은 카드 학습 사이트 **Daily Cards v2 안에 들어가는 게임**을 맡는다. 첫 게임인 **포켓몬 신오지방(Pt 본가 스토리 + 9세대 시스템 + DS 픽셀아트)** 1차 버전이 이미 구현·검증·배포되어 있다(`release 343 pokemon-sinnoh`, 커밋 `082272a`, CI 런 `50641734808` 전체 통과).
카드 사이트 본체는 같은 저장소에서 **카드 채팅**이 맡는다(인수인계서: 저장소 루트 `HANDOVER-site.md`).

---

## 0. 처음 열었을 때 할 일

1. 저장소 `songjh000043-max/-` 최신 동기화(`git pull --rebase --autostash origin main`) 및 `npm install`.
2. 저장소 루트의 **`TASTE.md`**(재효 님 취향·성향 노트)를 꼭 읽는다. 디자인·움직임·소통 취향이 담겨 있다.
3. 이 폴더(`public/v2/games/`)의 `CLAUDE.md`(작업 규칙) → `BRIDGE.md`(사이트와의 약속) → `REQUESTS.md`(요청함) → 이 `HANDOVER.md` 순서로 읽는다.
4. 포켓몬 신오지방 1차 버전이 이미 라이브에 올라가 있으므로, 기존 구조를 파악한 뒤 사용자 요청(신오 고도화 또는 다음 지방 제작 등)을 바로 이어받는다.

## 1. 사용자 & 디자인 취향

- **송재효(재효)**, 의대생. 보고·답변은 **항상 한국어로, 짧게(항목별 ✓/✗)**.
- 속도와 퀄리티를 모두 중요하게 여긴다. 승인 대기보다 체크리스트를 보여 주고 바로 실행하는 걸 선호한다.
- 디자인 취향(`TASTE.md`): 무채색/중립 외곽 크롬, 둥근 모서리(`14px~16px`), 플랫 버튼, 부드러운 회색 다크 모드(순검정 금지), 끊김·깜빡임·튐 없는 자연스러운 애니메이션.
  - 게임 무대 내부는 DS 픽셀아트(`image-rendering: pixelated`)가 돋보이게 두고, 바깥 크롬·모달·글꼴·버튼은 사이트 CSS 변수(`--bg`, `--surface`, `--sub`, `--ink`, `--muted`, `--line`, `--brand`, `--good`, `--bad`)를 따른다.
- **화면은 반드시 직접 찍어 확인한 뒤 보고**한다. "테스트해 보세요"라고 넘기지 않는다.

## 2. 현재 배포 상태 (포켓몬 신오지방 v1 — `release 343`, 커밋 `082272a`)

- **게임 등록 완료**: `public/v2/games/index.mjs`
  ```js
  export const GAMES=[{id:'pokemon', name:'포켓몬', entry:'./pokemon/main.mjs'}];
  ```
  설정에서 **게임 모드**를 켜면 왼쪽 메뉴에 `게임`이 나타난다.
- **확정된 기획·설계**:
  - **화풍(안 A)**: DS 픽셀아트 통일 — 1~4세대 Pt `80×80` / 6~9세대·리전폼 확장 시 Showdown `gen5/` `96×96` 손도트 / NPC Showdown `trainers/` `80×80` / 9세대 도구 `160×160`은 가방·상점 UI에 분리.
  - **플레이 방식**: 오버월드 걷기 없음(**타운맵/공중날기 맵만** 사용). **배틀 화면이 상시 메인 무대**이며, 스토리 대화(마박사·엄마·태홍·핸섬·관장·난천 등)도 배틀 무대 위에서 진행.
  - **스토리**: `포켓몬스터 Pt 기라티나` 본가 스토리, 본편 60스테이지 · 전체 107스테이지 (`포켓몬스터 Pt 완전 정리.pdf` 대조 반영). 데이터의 `chapter`는 내부 묶음일 뿐, **화면에는 장 번호를 표시하지 않는다**(2026-12-23):
    - 떡잎마을 마박사(성별·이름·라이벌 이름을 첫 장면에서 물음, 기본 `용식`)/엄마 → 진실호수 태홍 첫 등장 → 201번도로 파트너 선택(모부기·불꽃숭이·팽도리) & 라이벌 1차전(지면 집에서 회복, 돈은 안 잃음) → **내 집(`ch01_home_rest`)** → 잔모래마을(타운 허브, 도감·학습장치) → **내 집(`ch01_home_farewell`, 엄마의 배웅)** → 202번도로
    - 축복시티(포켓치·타운맵·핸섬·갤럭시단) → 203번도로 라이벌 2차전(들어서자마자, `rivalFirst`) → **무쇠시티(`ch02_oreburgh_city`, 타운 허브)** → 시티 남쪽 무쇠탄갱에서 강석을 만남 → 무쇠시티 체육관 강석(`콜배지`, `바위깨기`)
    - 204번도로 → 꽃향기마을 → 골짜기발전소 앞 → 꽃향기의 꽃밭(발전소키) → 골짜기발전소 마스 → 205번도로 → 영원의숲 모미 → 영원시티 난천(`풀베기`)·유채(`포레스트배지`) → 갤럭시단 영원빌딩 쥬피터
    - 사이클링로드 → 206~207번도로(그 밑에 숨은 미혹의동굴에서 미루) → 연고시티 멜리사(`렐릭배지`) → 209번도로 용식 3차전·신수유적(`안개제거`) → 210~215번도로 → 장막시티 자두(`코블배지`, `공중날기`)
    - 214~213번도로 → 들판시티 용식 4차전 → 맥실러(`펜배지`) → 비전신약 → 봉신마을 태홍 1차전(`파도타기`)
    - 218번도로·운하시티 용식 5차전 → 동관(`마인배지`) → 강철섬 현이(`괴력`) → 운하도서관 폭발 → 입지호수 새턴 → 진실호수 마스 2차
    - 216~217번도로 → 선단시티 무청(`글레이셜배지`, `락클라임`) → **예지호수(`ch11_lake_acuity`: 쥬피터에게 진 용식의 다짐)**
    - 장막시티 갤럭시단 본부 태홍 2차(**마스터볼 보상**)·새턴 2차 → 천관산(핸섬) → 창기둥(용식 회복·붉은쇠사슬·마스·쥬피터)
    - 깨어진세계 태홍 3차 최종전 → 기라티나 오리진폼 Lv.47(포획 가능, 하이퍼볼 5개 지원) + 난천 명대사 → 잔모래마을 연구소 재회(`ch14_home_lab`)
    - 222번도로 → 물가시티 대엽·전진(`비컨배지`, 규리 `폭포오르기`) → 223번수로 → 챔피언로드(용식 6차전)
    - 사천왕 충호·들국화·대엽·**오엽** → 챔피언 난천 → 전당 등록(`championCleared = true`)
    - 엔딩 후: 내 집(`pg_home`) → 연구소 오박사 → 선단시티에서 배로 파이트에리어(용식 재대결) → 하드마운틴(마스·히드런 Lv.50) → 챔피언 난천 재대결. 갤럭시단 본부의 새턴(`pg_galactic_saturn`), 챔피언로드 안쪽 미정(`pg_victory_road_marley`) → 224번도로
    - 주요 보스 에이스 포켓몬에 `자뭉열매`/`오랭열매` 장착(`battle.mjs`에서 `heldItem` 유지).
  - **9세대 현대화**: 비전 머신 8종(`바위깨기`/`풀베기`/`안개제거`/`공중날기`/`파도타기`/`괴력`/`락클라임`/`폭포오르기`)은 기술 슬롯·비전 포켓몬 없이 스토리 진행으로 자동 해금. 학습장치(다섯 지방 모두 박사가 초반 이야기에서 준다. 그곳을 지난 옛 저장에도 들어간다: `progress.mjs` `giveKeyItems`, 가방 중요한 도구에서 켜고 끔: 켬 = 출전 100%·대기 50%, 끔 = 출전만 100%. 경험치는 9세대 식 그대로 `expFor`: 레벨 차이 보정, 트레이너·전설 배율 없음. 지방마다 다른 배율은 없다(557에서 `storyExpRate` 삭제. 3~6마리를 키우면 챔피언과 비슷하고, 한 마리만 키우면 앞선다), 배틀 문구에서 대기 포켓몬은 한 줄), 물리/특수 분화, 특성, 지닌물건, 날씨, 상태이상, 9세대 포획 공식, 9세대 도구 수치 반영.
  - **학습 포인트 연동 (`api.points`)**:
    - 배틀 턴당 `1 P` 소모 (도망·기절 후 강제 교체·무효 입력은 `0 P`).
    - `0 P`일 때는 라이브 배틀 상태를 유지한 채 안내 배너(`카드 학습` / `상태 확인` / 야생 시 `도망`) 표시, 포인트를 모으면 바로 재개 가능.
    - 포켓몬센터 `1 P` 회복 (전멸 시 `1 P` 미만이면 응급 무료 회복 안전망; 스토리 무료 회복 구간 별도 지원).
    - **스피드 모드 = 카드 1점 → 바로 다음 한 턴**(452, 배틀 생략이 아님). 켜 두고 학습만 하면 얻은 점수가 곧바로 배틀 한 턴이 되고(보고 있던 배틀은 화면에서 움직임), 배틀이 끝나면 대사·방문·이동·상대 등장을 0P로 지나 다음 배틀이 만들어진 자리에서 멈춘다(`speed.mjs` `runSpeedMode`, `main.mjs` `drainSpeedQueue`). 켤 때 모아 둔 포인트는 쓰지 않는다. 많이 다치면(`needsRest`) 1P로 센터, 같은 사람에게 두 번 지면 풀숲에서 단련(`rs.speedTrain`). 이름·파트너·되돌릴 수 없는 선택(`set`)·전설·이로치·떠돌이·시설·마지막 보스는 포인트를 지갑에 둔 채 기다리고, 까닭은 한 번만 말한다. 새 기술은 더 센 쪽으로 알아서 바꾸고, 갈라지는 진화만 물어본다. **야생은 싸우기만 하고 잡지 않는다**(524): 볼을 던지지도, 약하게 때려 두지도, 사지도 않는다. 누구를 데려갈지는 플레이어가 정한다.
    - **포인트를 받는 일**(452, `rules.json` `pointCosts`): 배틀 한 턴·센터·게이트(돌아가는 길 포함)·소문 이동·공중날기·낚싯줄 한 번·몸을 바꾸는 도구(`itemUseCost`)·기술머신·꿀·박치기·포켓트레 켜기·지하통로 벽 하나·화석·도구 찾기가 1P, 별명 3P. 새 행동은 `ctx.payFor({ cost, run, … })`에 넣는다: 저장 사본에서 먼저 해 보고 → 받고 → 하므로 안 되는 일은 0P, 두 번 눌러도 한 번. 같은 마을·같은 지도 안, 회복약·스프레이·지닌 도구·포켓트레 `다시 찾기`는 0P.
    - **사람에게 도구 받기 1P**(541, `pointCosts.gift`, `ui/present.mjs`): 말 걸기는 0P, 사람이 건네는 도구·코인·앱은 `받는다 · 1 P`를 눌러야 받는다(주민 모든 종류, 라디오타워 행운의 번호, 집의 선물, 플라워숍 열매·그라시데아꽃, 탐험세트, 마이스터). 엔진의 `meetGiver`·`showDex`·`takeCoins`·`meetPress`·`meetLevelMan`·`drawLottery`·`guessHand`·`measure`는 `{ take: false }`면 말만 하고 아무것도 바꾸지 않는다. 새로 도구를 주는 사람은 `presentButton`(메뉴 줄은 `takePresent` + `presentLabel`)을 쓴다. 포켓몬 선물·교환·리본, 상점, 대회·시설 상품, 이야기 보상은 0P.
    - **트레이너를 모두 이겨야 얻는 것**(`allTrainers: true`): `routeItems`의 도구와 `kind: 'shards'` 사람에게 붙인다. 미혹의동굴 지진(10명), 골풀무제철소 화염방사와 조각 교환(3명). 남은 사람은 `trainersLeft(db, rs, stageId)`가 세고(이미 지나간 장소도 센다), 마지막 한 명을 이기는 순간 바로 받는다(`collectGuarded`). `kind: 'gift'` 사람에게도 붙는다: 마을 사람은 그 마을의 `stageIds`를 모두 세고, 글자(`'trickSolved'`)를 적으면 그 이름의 지방 규칙(`regionRule`)을 본다(`people.mjs` `guardsLeft`). 여러 개를 받고 주는 사람은 `pay: [{ slug, qty }]`, 제 값을 매기는 가게는 `prices`(`priceAt`).
    - **바닥 도구의 조건**(`finds.mjs`): `hm`·`allTrainers`에 더해 `after`(끝난 스테이지), `bike`(`mach`·`acro`), `requireItem`(가진 도구). 못 줍는 까닭은 `lockKo`가 말한다. 리그를 강한 팀으로 처음 이긴 상은 지방 모듈의 `onLeagueWin`이 돌려주고 `leaguePrizes`에 적어 얻는 곳에 나온다. 마을에 남아 몇 번이든 겨루는 보스는 `boss.again: 'always'` + `*_rematches.json`의 `again`.
    - **그림의 주소**: 운영 네 주소에서는 Cloudflare Pages(`CDN_ASSETS_BASE`), 그 밖에서는 `assets/`. 아는 곳은 `ui/assets.mjs`뿐이다: 그림은 `assetUrl`, 캔버스에 그릴 그림은 `loadImage`(CORS), `style.css`의 그림은 `pt_kit_style.mjs`의 `--pk-art-*`. `assets/` 폴더는 지우지 않는다(로컬·CI·폴백). 검사 `assets-cdn.spec`.
    - **포인트 상점**(453, 이름·새로고침 527, `engine/exchange.mjs`·`ui/exchange.mjs`, 값은 `rules.json`의 `pointShop`과 `pointCosts.lure`·`shinyBoost`·`refresh`): 게임 메뉴(`메뉴` 단추)에서 열린다(머리줄의 포인트는 숫자일 뿐이다, 카드 학습으로 가는 단추는 그 창 안). 오늘의 포켓몬 30P = 날짜와 지방으로 정해지는 여섯 마리(가 본 곳에 사는 종, `wild.mjs`의 `wildFolk`·`exchange.mjs`의 `monsToday`), 하루 세 번씩, 어디서나 불러 바로 배틀. 모두 개체값 31이 셋 이상 + 숨겨진 특성(있는 종). 화면에서는 `3V`라고 쓰지 않고 풀어서 말한다. 이로치 부스트 100P = 야생 다섯 번 안에 이로치 한 번, 잡을 때까지 다음 만남이 다시 이로치. 세는 곳은 `createBattle` 한 군데(`boostWild`), 끝내는 곳은 잡을 때(`settleBoost`). 오늘의 도구 = 날짜와 지방으로 정해지는 여섯 개. 새로고침 10P(`refreshShelf`) = 그날 순서의 다음 여섯을 꺼내고 그 진열의 산 개수만 비운다; 바뀔 것이 없으면 잠긴다. 저장은 `rs.shinyBoost = { left, uid? }`, `rs.pointShop = { day, bought, turns? }`(포켓몬은 `mon:<번호>`, `turns` = 진열마다 새로고침한 횟수)이고 없으면 꺼진 것이라 이전 작업이 없다. 스피드 모드는 불러낸 포켓몬 앞에서 멈춘다.
    - 트레이너에게 지면 `최고 레벨 × 배지별 배율`만큼 돈을 낸다(가진 만큼만, 야생은 0).
    - 스프레이는 걸음 수 대신 **야생 스킵(트레이너 직행)**: 트레이너 `repel` 1명, `super-repel` 2명, `max-repel` 3명(`REPEL_TRAINER_COUNTS`). 고르는 창은 마지막에 쓴 종류(`rs.lastRepel`)가 맨 위(487). 켜져 있는 동안은 트레이너를 다 이긴 길에서도 야생이 없고, 다 떨어지면 가방의 모든 종류를 보여 준다(519).
    - **여러 개 한 번에**(487): 이상한사탕·영양제·노력치 내리는 열매는 대상 창 아래에서 개수를 정하고 카드를 누른다. `useFieldItems`는 하나씩 쓴 것과 결과가 같고, 헛될 것은 쓰지 않으며(`itemUsesFor`), 포인트는 쓴 개수만큼이다. 새 기술은 모아서, 진화는 마지막에 한 번 묻는다.
    - **전국 PC 다중 선택**(487): `depositManyToBank`·`withdrawManyFromBank`가 한 번에 옮기고 저장도 한 번. 알은 맡기지 않고, 꺼낼 때는 고른 박스의 빈자리만큼만 나온다.
    - **빠른 회복**(492, 9세대의 자동 회복): 포켓몬 창에서 한 마리는 누르면 바로, `파티 모두 회복`은 무엇을 몇 개 쓰는지 보여 준 뒤에. `planQuickHeal`·`quickHeal`은 상처약~고급상처약과 음료(`QUICK_HEALS`)만 약한 것부터 쓰고, 기절·상태 이상은 그대로 두며, 풀회복약·약초·열매는 건드리지 않는다. 배틀 중에는 나오지 않는다.
    - **값을 치르는 단추는 두 번 눌러도 한 번**(512, `menu_kit.mjs` `tapOnce`): 사고팔기·교환·프런티어 서비스·가구·화석 등은 같은 자리를 0.4초 안에 다시 누르면 버린다(상점은 `shopPane`에 들어 있음). 새 단추도 이것을 거친다.
    - **기호는 우리 글꼴이 그린다**(512, `style.css` `Pk Signs`): ♀ ♂ ★ ▶ ▲ ▼ ◀ ● ◆ ■ ♥ ♪ ✓. 그 밖의 기호를 쓰려면 글꼴에 먼저 더한다. 글자 폭은 `tests/browser/games-looks.mjs`(모든 창·폭에서 잘림·튀어나옴·겹침)가 잰다.
    - **줄바꿈과 창의 종이**(515): 글 줄바꿈은 `.game-host`의 `text-wrap: pretty`, `가 · 나`는 `el()`의 `glueDots`가 붙인다(줄이 `·`로 시작하지 않음). 그림으로 그린 창(`border-image … fill`)에는 `background: #fff padding-box`도 준다. 나아가는 단추는 `ptButton(…, { tone: 'main' })`, 되돌아가는 단추는 `ptRound`.
    - **마지막에 던진 볼**(492): 잡을 수 있는 배틀에서 `가방` 옆 버튼 하나로 던진다(`rs.lastBall`). 마스터볼은 기억하지 않는다. 효과를 끄면 턴이 바로 끝나므로 0.5초 안의 두 번째 누름은 버린다.
    - **PC 정렬·도구**(492): `정렬` → `모든 박스 정렬…`은 박스 18개를 앞에서부터 채우고(`sortAllBoxes`, 박스 이름은 제자리) 그 뒤 아무것도 옮기지 않았으면 `정렬 되돌리기`가 나온다. 알은 종을 짐작할 수 없게 늘 맨 뒤. `다중 선택`의 `도구 회수`는 고른 포켓몬의 도구를 한 번에 가방으로 넣는다. 도감의 `못 잡음`은 만났지만 못 잡은 것.
  - **지방 허브 & 교차 지방 규칙**: 신오지방 플레이 가능, 나머지 8개 지방(관동·성도·호연·하나·칼로스·알로라·가라르·팔데아)은 회색 비활성 `준비중`. 타 지방으로 떠나면 처음부터 다시 키우며, 해당 지방 챔피언을 꺾어 `championCleared === true`가 되어야 PC `전국 PC`(`crossRegionBank`)에서 다른 지방 포켓몬을 꺼내 쓸 수 있다.

## 3. 코드·데이터 구조 맵

- `public/v2/games/pokemon/`
  - 여는 순서: `games/index.mjs`의 `mount`가 페이지에서 처음 열 때 서버의 저장·모듈 전부(`POKEMON_MODULES`)·공용 데이터를 한꺼번에 부르고 `main.mjs`에 `early`로 넘긴다. 모듈을 더하거나 빼면 목록도 고친다(`games-pokemon-open`이 잡는다).
  - `main.mjs`: `export async function mount(host, api, { early })` → `{ pause, resume, unmount }`. JSON 싱글턴 캐시(`loadDB`), `toViewBattle` 어댑터, `reopenIfOpen` 비동기 모달 경쟁 방지 가드, `localhost`/`127.0.0.1` 전용 테스트 훅 `window.__pkDebug`(운영 호스트 비활성).
  - `engine/` (순수 ES 모듈 — `pokemon`/`battle`/`story`는 DOM 무의존, Node에서 직접 import 가능):
    - **저장은 서버에만**(482, 사용자 확정 2026-12-27): 기기에는 모험을 쓰지 않는다. 한 계정에 최신 저장 하나이고 백업은 없다.
      - `ui/save_gate.mjs`가 서버의 저장을 다 받은 뒤에야 게임을 시작한다(받지 못하면 5초마다·연결될 때 다시). 3분 안에 다른 탭·기기가 저장했으면 어디서 할지 먼저 묻는다. 같은 기기의 저장이면 Web Locks로 그 창이 아직 열려 있는지 보고, 닫혔으면 묻지 않는다(`device_save.mjs` `windowLock`, 기기 이름 `dc-game-pokemon-device`).
      - `state.mjs`의 `saveState`는 페이지 메모리에 온전한 사본을 두고(`heldSave`), `engine/cloud.mjs`의 `createServerSave`가 그 사본을 `api.cloud`로 보낸다: 바뀐 뒤 1.5초, 다음 저장까지 평소 10초·배틀 20초, 스테이지 끝·나갈 때와 포인트를 3점 쓸 때마다 바로. 8초 동안 답이 없으면 끊긴 것으로 보고, 실패하면 3초부터 60초 간격으로 다시 보낸다. 쓰기 한도를 학습 저장과 같이 쓰므로 간격(`GAPS`)을 더 줄이지 않는다. 기기의 시계는 뒤로 갈 수 있으니 기다리는 시간은 간격을 넘지 않게 자른다.
      - 다른 창이 먼저 저장했으면(`conflict`) 이 창은 멈추고 하나를 고르게 한다(`askWhichSave`). 고르지 않은 쪽은 사라진다.
      - `api.cloud`가 없으면(로그인 안 함) 체험이다: 머리줄에 `저장 안 됨`이 늘 보이고 탭을 닫으면 사라진다(폰에서 로그인하러 페이지를 떠나도 옮길 수 있게 `sessionStorage`에만 둔다). 개발자 모드에서 한 일은 보내지 않는다.
      - 옛 기기 저장(`dc-game-pokemon`)은 `engine/device_save.mjs`가 읽어 서버로 옮긴 뒤 지운다. 새 코드는 여기에 쓰지 않는다. 거래는 모두 `onStore`로 연다: 페이지를 떠날 때(`pagehide` persisted) 놓고 돌아오면 다시 한다(아이폰 사파리가 열린 거래째 얼려 두면 그 탭의 다음 페이지가 끝없이 기다린다).
      - 검사: `games-pokemon-cloud`. 저장을 다시 여는 검사는 `games-kit.mjs`의 `openGame`·`installServer`·`sentSave`(사이트째 여는 검사는 `withServer`)를 쓴다.
    - `state.mjs`: `createEmptyRegionState`, `depositToCrossRegionBank`, `withdrawFromCrossRegionBank`, PC 입출금, 도감 seen/caught.
    - 꼭 이겨야 하는 사람 = `trainers` + 조건 없는 `extraTrainers`(`trainers.mjs` `mustCount`). 새 곳으로 가는 문·남은 수·안내·스피드 모드가 모두 이것 하나만 센다(`holdsBack`). `hm`·`hours`·`days`·`seatOf`·`seeker` 조건이 있는 사람과 곁길(`side`)은 막지 않고, 나갈 문이 하나도 없으면 잠금을 푼다. 검사는 `games-pokemon-mustwin`.
    - 진화 장면은 하나(`renderEvolutionModal`): 이미 끝난 진화(도구·스피드 모드)는 배틀 뒤 큐에 `{ kind: 'evolved' }`로 넣고 `{ applied, autoMs }`로 연다. `a · b · c` 정보는 `ptFacts`, 닫는 괄호 뒤 조사는 `.pk-joint`가 붙들고, 글자 꺾임은 `games-pokemon-tidy`가 잡는다.
    - `pokemon.mjs`: 개체 생성, 능력치/성격/경험치 곡선, 타입 상성, 학습장치(`grantExpToParty`, `expShareOn`), 기술 습득·교체, 레벨·도구 진화.
    - `battle.mjs`: 9세대 턴 시뮬레이터(`createBattle`, `stepBattle`), `turnCost` 반환, 특성·지닌물건(보스 열매 포함)·날씨·스크린·상태이상·연속기·발버둥·14종 볼 포획 공식·스마트 AI·상금(`prizeMult × 4 × 최고레벨`, 부적금화 ×2).
    - `story.mjs`: `getStage`, `getStageProgressSummary`, `pickStarter`, `advanceStage`(마을 진입 시 보상/플라이/마트 티어 지급 후 타운 허브 정지), `rollWildEncounter`, `applyRepel`, `usePokemonCenter`, `unlockHM`, `flyTo`, 상점(`getMartStock`, `buyItem` 몬스터볼 10개당 프레미어볼 +1, `sellItem`), 필드 아이템 사용, 전당 등록.
  - `ui/`:
    - `assets.mjs`: `new URL('../assets/', import.meta.url)` 기반 경로 해석 + `sdGen5` fallback, 18타입 색/한글, 상태이상 한글, 안전한 `el()` DOM 헬퍼(`innerHTML` 미사용).
    - `stage.mjs`: 상단 헤더와 `메뉴` 단추(`openStart`·`closeStart`, 창은 `start_menu.mjs`), 경로 진행 바, DS `16:10` 픽셀 배틀 무대(배경·바닥·화자 모드·날씨/필드 칩·HUD·6볼 도트·EXP 바·볼 투척/흔들림/포획 FX·VS 컷인), 타이프라이터 대화창, 취소 가능한 `playBattleEvents`.
    - `battle_controls.mjs`: `story`/`starter`/`town`/`route`/`battle`(`root`/`moves` 실시간 상성 배지/`bag`/`party`)/`postgame`/`whiteout` + `0 P` 대기 배너.
    - `menus.mjs`: `<style id="pk-menus-style">` 스코프 주입, 12종 모달(`region-hub`, `starter-picker`, `town-map`, `bag` 7탭+비전스킬 8종, `party`+4탭 상세, `pc-box`+잠금/해제 `전국 PC`, `pokedex` 210, `trainer-card`+`badge_case.png` 실측 홈 좌표 8배지, `shop`, `move-learn`, `evolution`, `hall-of-fame`).
    - Pt 화면: `menus.mjs`는 옛 이름 그대로 내보내는 문이고, 그리는 곳은 `pt_party`·`pt_bag`·`pt_pc`·`pt_detail`·`pt_fly`(각각 `*_style.mjs`와 한 쌍, `ensureMenuStyles()`가 한 번에 넣음). 함께 쓰는 부품은 `pt_kit.mjs`(창·버튼·HP/EXP 게이지·타입·상태·물리/특수/변화 표시), DOM·드래그·모달 도우미는 `menu_kit.mjs`. 색은 라이트·다크 공통 고정값이라 `--ink` 같은 사이트 변수를 쓰지 않는다. 배틀 교체창·배틀 가방도 같은 모듈의 콤팩트판을 `battle_controls.mjs`가 부른다. PC 벽지는 없다(`boxMeta[].wallpaper` 저장 칸만 옛 세이브 호환용).
    - 창·버튼은 새로 만들지 않고 `pt_kit.mjs` 것을 쓴다: 누르면 뜨는 명령 창은 `ptMenu`/`openPtMenu`, 말하는 창 `ptSay`, 큰 버튼 `ptRound`, 하위 화면 머리줄 `ptHead`, 스위치 `ptSwitch`, 게이지 `ptGauge`/`ptHpBar`, 포켓몬 고르기는 `pt_party.mjs`의 `partyCard`. 시설·상점 창은 `pt_fac.mjs`(`shopPane`이 창의 점원에게 값·합계·인사를 말하게 한다: `COUNTER_SAYS`, 말투는 `voice`)의 `facModal`·`facCounter`·`shopPane`, 진화·기술 배우기·스타팅·타운맵·전당 창은 `pt_windows.mjs`. 모든 창의 모양은 `games-pokemon-uniform.spec.mjs`가 검사한다.
    - 배틀 가방이 보여 주는 도구는 `battle.mjs`의 `battleItemKind`/`isBattleItem` 하나가 정한다. 상대가 다음 포켓몬을 낼 때 묻는 상태는 `battle.askSwitch`, 끄면 `rs.askSwitchOff`. 목록에는 그림·이름·개수만 있고(527), 누르면 하위 화면 `item`이 대사창에 `itemBrief`를 말하며 같은 자리에서 쓸지 묻는다. 창의 크기와 배치는 다른 하위 화면과 같게 둔다.
    - 기술머신(527, `engine/machines.mjs`)은 가르쳐도 없어지지 않고 어느 매장에서든 하나만 판다(`buyLimit`·`fullKo`, 매장 줄의 `once`). 옛 저장이나 선물로 여러 개여도 하나와 같다. 볼은 세 지방 백화점이 살 수 있는 열두 가지를 모두 판다.
    - 도구 도감(`pt_item_dex.mjs`)의 구하는 곳은 `engine/item_sources.mjs`가 데이터(상점·`rewardItems`·도로 도구·숨은 도구·교환소)에서 모은다. 새 도구를 넣으면 여기서 `미발견`이 아닌지 확인한다. 상호교류광장은 `engine/amity.mjs`·`ui/amity.mjs`.
    - 키·스크롤: 게임이 보이는 동안 스크롤 키는 페이지를 밀지 않고, `stage.mjs`의 `syncFit`이 무대와 버튼 칸을 창 높이에 맞춘다(`games-pokemon-input.spec.mjs`). 메뉴 안 스크롤을 가두는 `overscroll-behavior: contain`은 창(`.pk-modal`·`.pk-modal-body`)과 층(`.pk-pcx-layer-card`)에만 준다. `*`나 `overflow: hidden` 카드에 주면 그 위에서 휠·스와이프가 먹지 않는다.
    - 공중날기: `main.mjs` `onFly` → `stageUI.playFlySequence` → `pt_fly.mjs` `playFly`(컷인 800 · 이륙 650 · 암전 120 · 착지 750ms, 동작 줄이기는 250ms 암전). 도착 화면은 암전 중 `onDark`에서 한 번만 바뀐다. 배틀의 공중날기·구멍파기 등은 `volatile.semiInvuln` 동안 스프라이트 `data-away`.
    - 비전머신 기술(524): `travelThroughGate`가 돌려주는 `move`(`{ hm, door, first }`) → `main.mjs` `showFieldMove` → `stageUI.playMoveSequence` → `pt_move.mjs` `playFieldMove`. 장면은 `SCENES`(160점 높이 캔버스, `draw(g, t)`)이고 `cross`인 기술(파도타기·폭포오르기·록클라임·바다회오리·다이빙)은 다시 지날 때도 컷인 없이 나온다. 컷인·암전·건너뛰기는 공중날기와 함께 쓰는 `stage_show.mjs` `playShow`. 누가 하는지는 그 기술을 아는 포켓몬, 없으면 지방의 대표(`config.fieldMons`, 공중날기는 `fallbackFlyKey`)이고, 타고 앉은 주인공은 `playerArt(…, 'ride')`.
    - 이로치의 별(524, `ui/shiny_show.mjs`): 원작 배틀 입자 27번의 두 방출기를 같은 숫자로 옮긴 캔버스(일곱 별이 돌며 퍼지고 꼬리가 남음 → 작은 별 여덟, 초당 30장, 소리 없음). 트는 곳은 `stage.mjs` `noteOnField` 하나: `uid`가 새로 자리에 설 때마다 한 번(야생·상대·내 포켓몬, 다시 그려도 되풀이 안 함), 정체를 모르는 상대와 움직임 줄이기에서는 안 뜬다. 다음 줄은 일곱 별이 끝날 때까지 기다리고 누르면 넘어간다. 배틀 밖으로 바뀌는 새 화면은 `clearField()`를 불러야 한다.
  - `style.css`: 모든 규칙이 `.game-host[data-game="pokemon"]` 및 `html[data-theme="dark"]` 하위로 엄격 스코핑. 데스크톱 `1280×800` 한 화면 수납, 모바일 `390×844` 가로 오버플로우 없음, `prefers-reduced-motion` 대응.
  - `data/` (약 2.5 MB): `pokedex.json`(454종·신오도감 210), `moves.json`(624기술), `abilities.json`(160특성), `items.json`(333도구), `rules.json`, `regions.json`, `sinnoh_story.json`(132스테이지), `sinnoh_world.json`(마을·게이트·야생), `sinnoh_map_info.json`, `frontier.json`, `battleground.json`, `sinnoh_rematches.json`, `sprite_metrics.json`.
  - `assets/` (약 17 MB): `bg/`(43), `grounds/`(82), `pokemon/{front,back,box}/`, `eggs/`, `trainers/`(120), `items/`(331, 도구 그림은 모두 여기), `maps/`(`town_map.png`, `fly_map.png`), `ui/`(화면별 폴더와 `badge_case.png`·`badge_1..8.png`·`ball_throws/`). 상태이상 표시는 그림이 아니라 `pt_kit.mjs` `ptStatus`가 그린다.
- `tests/browser/games-pokemon.spec.mjs`: 포켓몬 전체 핵심 루프·포인트 연동·7개 메뉴·전국 PC 잠금/해제·모바일 오버플로우·pause/resume/unmount E2E 테스트.

### 이야기 장면 규칙 (2026-12-23)
- 배틀 앞뒤 대사는 `stage.scenes`에 둔다: `names`(이름 묻기) / `rival`·`rivalWon`·`rivalLost` / `boss` / `wildBoss` / `trainer:<순번>`(그 트레이너 바로 앞). 진행은 `stageProgress.scenes`, 요약의 `phase`는 `dialogue` 그대로다. 말없이 배틀이 시작되거나, 승부를 건 사람 말고 다른 사람과 먼저 싸우는 순서를 만들지 않는다.
- 라이벌·조수 이름은 `{rival}`·`{assistant}`·`{player}`로 쓴다(뒤에 붙는 조사는 받침에 맞춰진다). 데이터에 `용식`을 박지 않는다.
- 스테이지가 주는 중요한 도구를 나중에 더할 때는 `state.mjs`의 `KEY_GIFTS`에도 넣어 옛 저장이 받게 한다.

- 스토리 가이드(`engine/guide.mjs`)는 스테이지의 `goalKo`(그곳에서 이루려는 것), `winKo`(이기면 어떻게 되는지)에 장소·남은 수·다음 장소를 붙여 만든다. 새 스테이지에는 `goalKo`를 꼭 넣는다. 좁은 화면에서 두 줄까지 보인다.
- 기술을 잊거나 배우는 장면은 `pt_learn.mjs`의 `playLearn` 하나를 쓴다. 떠올리기(`story.remindMove`)는 어디서나 하트비늘 한 개. 진화 문장은 진화 창 안에서만 말한다.

### 이동 게이트 규칙 (2026-12-23)
- `sinnoh_world.json` `gates`는 **지도에서 맞닿은 곳끼리만** 잇는다(`games-pokemon-roads.spec.mjs`의 이웃 표가 검사). 다음 이야기가 멀면 `story.nextStoryHop`이 첫 게이트를 골라 `다음 목적지`·가이드·스피드 모드가 함께 쓴다 — `nextStageId`는 이야기 순서일 뿐 이동이 아니다.
- 게이트 필드 `after`/`until`(그 이야기가 지난 뒤/전까지만 보임), `unlock.*`. 지나가는 도로는 `passage:true`(트레이너는 선택, 게이트는 늘 열림): `rt_route_208·211·211_east·212`, `rt_mt_coronet_1f`.
- 비전기술로 막힌 길(16곳)은 `unlock.requireHm` + `unlock.hmPath`로 쓴다. 막는 말(`lockKo`)과 처음 지날 때 한 번 나오는 말(`passKo`)은 `sinnoh_world.json` `hmPaths`에 있고, 지난 길은 `rs.hmPassed`에 남는다. 이미 그 너머에 가 본 저장은 조건 없이 지나간다(`canPassHm`). 테스트는 `games-pokemon-ways.spec.mjs`.
- 꽃향기마을 앞뒤 순서(백금): 꽃향기마을 → 골짜기발전소 앞(`ch03_windworks_gate`) → 꽃향기의 꽃밭(`side_floaroma_meadow`, 이름만 side고 이야기 스테이지) → 골짜기발전소 → 205번도로 → 영원의숲. 205번도로는 `storyAfter:'ch03_valley_windworks'`: 그 전에는 지나가는 길(`isWayThrough`)이고, 트레이너를 먼저 다 이겨도 `storyPos`가 앞서가지 않는다. `hmPaths.*.strict`는 그 너머에 가 봤어도 비전기술이 꼭 있어야 하는 길(205번도로↔영원시티).
- 체육관·리그가 아닌 곳은 배틀 사이마다 나갈 수 있다(`getWaysOut`). 이긴 배틀·들은 대사는 `stageProgressMemo`에 남고, 밖에서는 안내가 `…로 돌아가 …를 마저 이기세요 · 1/2`가 된다(`guide.mjs` `awayPlace`·`restOf`). 적 건물·유적은 `stageToTownId`에 넣지 않는다(포켓몬센터가 생긴다). 이미 지나온 곳으로 가는 게이트는 `requireCurrentCleared`를 무시하므로, 싸움 뒤에만 있어야 할 출구는 `after`에 자기 스테이지를 쓴다. 테스트는 `games-pokemon-leave.spec.mjs`.
- 함께 걷는 사람은 스테이지의 `partner`(`nameKo·sprite·fromTrainer·toTrainer·lines·backKo`, 안내 문구가 다르면 `goalKo·winKo`)로만 쓴다. 배틀에 이길 때마다 다음 말과 회복(`partner:<n>`), 나갔다 돌아오면 `backKo` 한마디(`partner:back`). 부탁하는 줄의 거절 답은 `choices[].retry:true`(한마디 듣고 같은 부탁을 다시 받는다). 이름은 듣고 난 다음에만 부른다. 테스트는 `games-pokemon-companions.spec.mjs`.
- 가이드는 머리줄 `스피드` 옆 스위치 하나(`rs.guideOn`, 처음엔 꺼짐). **켜도 꺼도 그림·단추 크기가 같다**(467): 안내 줄은 그림과 같은 격자 칸에 있고, 그 자리(`--pk-guide-h`)를 켜면 그림 위, 끄면 단추 아래에 둔다(`has-guide`). 그래서 `syncFit`은 가이드를 모르고, 스위치는 `slideGuide`가 `transform`으로 자리만 옮긴다. 가이드 말고도 사이에 줄을 넣을 때는 이 방식을 쓴다. 바뀌는 것은 단추 색뿐이라 `repaintControls`로 단추만 다시 그린다. 머리줄 스위치는 글자 아래 작은 막대(폭 40px)라 441~600px 칸에서도 알약이 모두 한 줄에 선다. 켰을 때만 안내 한 줄이 나오고 다음 길·다음 할 일 단추가 파래진다(`.is-guiding`). 꺼져 있으면 모든 단추가 같은 모습이다. `원래 위치로` 단추는 없다: 날아온 마을에서 제 길로 떠나고, 이야기가 기다리는 마을이면 그 자리에 내린다(`landOnStory`). 리그 도전 중에 날아왔을 때만 `포켓몬리그로 돌아가기`가 있다.
- 공중날기로 간 마을에서는 `flyHubStage`의 게이트로 걸어 나간다(두고 온 곳의 진행은 보존, 리그 도전 중에는 불가).

### 야생 포켓몬 규칙 (2026-12-24)
- 표는 원작 Pt 그대로. 손으로 고치지 말고 `.claude/tools/pk/wild.py <워크트리>`로 다시 만든다(원작 야생에 없어 남긴 줄은 `wild_keep.json`). **`wild.py` 뒤에는 `r412/looks2.cjs`(안농 글자·동쪽 바다)와 `r422/dual.py`(GBA 카트리지 24종)를 차례로 돌려야** 나중에 더한 줄이 살아남는다. 줄만 더할 때는 `dual.py`처럼 따로 넣는다.
- GBA 카트리지 종(422): 원작이 풀숲 4% 칸 둘(8·9번)을 바꾸던 24종을, 카트리지가 없으니 다섯 소프트 것을 모두 덧붙였다(그래서 `rate` 합이 100을 넘는다). 처음부터 나온다. 버터플·독침붕·나인테일·윈디·쏘콘·로파파·다탱구는 진화로만. 종을 더하는 도구는 `r422/add31.cjs`(칸 전부), 그 뒤 `egg_moves`·`tm_full`·`looks`·`species/tut.mjs`.
- 모양: `encounters: { targetWins?, landKo?, spots?: [{ id, nameKo, kind, bg?, enemyGround?, playerGround?, hm? }], pool: [{ key, minLv, maxLv, rate, spot?, championOnly?, daily? }], swarms?: [{ key, spot, pool }], radar?: { [spot]: pool } }`. 스테이지와 `sinnoh_world.json`의 `towns[]` 모두 같다. `spot`이 없으면 그 길의 본 풀숲(동굴), 물은 `surf`·`old`·`good`·`super`(적기만 하면 `engine/wild.mjs`가 이름·배경·조건을 붙인다). `daily`는 그 가운데 하루 한 종. `rate`는 숫자 하나(언제나 같음) 또는 `[아침, 낮, 밤]`.
- `targetWins`가 있어야 도로(트레이너 사이에 야생이 끼어듦)이고, 없으면 `모험하기`로 야생만 만난다(호수·발전소 앞·귀혼동굴).
- **`모험하기` 하나로 야생과 트레이너를 만난다**(426, `engine/adventure.mjs` `nextMeeting`): 차례가 된 이야기 트레이너는 처음엔 꼭 나오고, 한 번 붙은 뒤(`stageProgress.faced`)에는 절반만 나온다. 야생은 트레이너 한 명에 평균 한 번 이상이다(519, `wildStepsBeforeTrainer`: `targetWins`를 트레이너 수로 나누되 1 아래로는 안 내려간다). 이야기 곁의 꼭 이겨야 하는 트레이너와는 반반, 그 밖의 `extraTrainers`는 30%. 스프레이를 켜면 야생이 빠지고, 이 트레이너들을 이겨도 스프레이 인원이 준다. 길에 트레이너를 미리 세워 두지 않는다: 만나면 모습과 대사(`stepUp`)가 먼저, 그다음 배틀. 찾을 자리를 고르는 창은 없다(442): `searchSpots`(걸어서 가는 열린 자리 모두, 땅이 없는 바다는 물)에서 고르게 뽑고, 대량발생한 자리가 있으면 넷 중 셋은 그리로 간다. 도로의 물은 `야외 활동`의 `파도타기`(`wild_surf`), 물속 대량발생은 그 단추에 적힌다.
- 사이클링로드(426, `ch05_cycling_road`): 206·207번도로에서 떼어 낸 야생 없는 길. 영원시티 → 사이클링로드(여덟 명을 차례로 모두) → 206번도로 → 207번도로 선물 → 천관산. `trainersStay: true`면 이긴 사람을 id로도 기억하고(`trainerWins`), 이미 지나간 저장에서 안 만난 사람은 선택 승부로 남는다. `isRoadStage`는 아니지만 화면은 도로와 같다(`main.mjs` `onRoad`). 옛 저장은 `STORY_REV` 10이 옮긴다. 검사 `games-pokemon-cycling`.
- **장소 그림**(도로 527, 마을·시티와 원작 대조 529, `ui/road_paint.mjs`·`ui/town_paint.mjs`·`ui/road_scene.mjs`): 이야기할 사람이 없으면 무대에 타운맵 대신 그곳의 그림(256×160)이 선다. 그림 파일은 없고 한 줄 구성(`바탕 far:먼산 path:s center:x,y,style …`)을 `paintRoad`가 배경과 같은 격자·시간대 색으로 칠한다(동굴·방은 시간대 없음, 밤에는 창문에 불). 도로는 스테이지의 `scenery.picture`, 마을과 이야기 장소는 `<지방>_world.json`의 `pictures`(이름 → 구성). 건물 낱말은 `town_paint.mjs`, 모든 낱말은 `ROAD_WORDS`. 이름이 같은 곳은 같은 그림(`main.mjs` `pictureOf`), 없으면 지도(시험용 지방, 검사에서는 `mapOnStage`). 눌러도 아무 일도 없다. **구성은 원작 화면을 옆에 놓고 적는다**(Serebii Pokéarth: 신오 Pt·BDSP, 성도 HGSS, 관동 FRLG·LGPE; 받은 그림은 넣지 않는다): 바탕과 바위 색, 지붕 색, 물이 있는 쪽, 그곳의 명물을 맞춘다. 바다는 `shore:…,left`가 오른쪽, `right`가 왼쪽. 새 지방은 모든 곳에 한 줄씩 있어야 한다(`games-pokemon-roadview.spec.mjs`).
- **숨은 곳**(429, `ui/bridge_scene.mjs`·`story.mjs` `hiddenPlaceFrom`·`findPlace`): 미혹의동굴은 이야기 사슬에 없는 선택 장소다. 206번도로 그림(사이클링로드 다리) 아래 그늘을 눌러 살펴야 입구가 나오고, 그 뒤로만 길 단추·공중날기에 선다. 다리가 들리며 입구가 드러나는 장면은 들어갈 때마다 나온다(524, `main.mjs` `stoopUnder`). 찾은 곳은 `rs.foundPlaces`뿐이다: 숨기기 전에 가 본 저장도 직접 찾아야 하고(442, rev 12), 그때 동굴 안에 서 있던 저장만 길을 안다. 찾기 전에는 도감·도구 설명·타운맵에 이름 대신 `stage.hiddenKo`가 나온다(`veilHidden`). 다음 숨은 곳은 `gates[].hidden`과 `hiddenKo`를 적고 살펴볼 그림을 따로 그린다. 검사 `games-pokemon-secret`.
- **전설·환상은 난천 재대결(`pg_cynthia_rematch`) 뒤**(429): `sinnoh_world.json` `leads[]`에서 `early: true`만 그 전에 열린다. 첫 승리(`championCleared`)는 지방 클리어(전국도감·PC 은행·엔딩 뒤 이야기). 이미 가 본 전설 장소는 그대로 갈 수 있다. 전설을 여는 검사에는 `completedStages`에 재대결을 넣는다.
- 도구 찾기(426, `ui/finds.mjs`): 버튼 하나, 한 번에 1P로 도구 하나. 다우징머신(207번도로에서 조수가 줌, 옛 저장은 `KEY_GIFTS`)이 있으면 그 버튼이 「다우징머신으로 찾는다」가 되어 떨어진 것 다음에 숨은 것도 찾는다(524, 3P로 켜던 스위치는 없앰). `rs.dowsing` = 다우징머신을 쓴 곳(떠나면 지워짐, 206번도로 다리 밑 힌트용). 야생에게 이겨도 숨은 도구는 나오지 않고, 다 찾은 도로에서만 가끔 덤(오랭열매·하트비늘). 찾을 것이 없으면 단추가 잠겨 포인트를 받지 않는다. 이야기에 필요한 `questItems`는 기계 없이도 나온다.
- 낚시(426, `engine/fishing.mjs`·`ui/fishing.mjs`): 버튼을 누르면 낚싯대부터 고른다. 하나뿐이면 묻지 않고 바로 던지고, 버튼이 값을 말한다(487, `fishLabel`; 연못은 배틀 뒤 저절로 다시 열려서 늘 묻는다). 입질 25·50·75%, `!` 뒤 45·30·15프레임(30fps) 안에 당겨야 하고, 이르거나 늦으면 달아난다. 도로·마을 물가·대습초원·연못이 같은 창을 쓴다. 낚싯대는 `stageProgress.spot`에 저장하지 않는다. 검사 `games-pokemon-fishing`.
- 트레이너·라이벌·전설이 기다려도 찾을 수 있다(`canSearchWild`). 들어서자마자 싸우는 라이벌(`rivalFirst`)과 갤럭시단이 있는 호수는 이긴 뒤부터.
- 마을 물가·신수유적의 배틀은 `special: { kind: 'wild' }`, `stageId: null`이라 이야기를 움직이지 않는다.
- 대량발생: 원작 22곳(한 스테이지에 둘일 수 있어 배열). 전국도감을 받은 뒤 하루 한 곳, 자정에 바뀐다(`swarmToday`). `swarms[].pool`은 더하는 줄과 빼는 줄(`rate`가 음수)이고 그 자리의 40%를 차지한다. 알려 주는 곳은 잔모래마을 `대량발생 소식`, 타운맵 `신오의 소문`과 `!`, 그 길의 `모험하기` 버튼.
- 포켓트레(`engine/radar.mjs`·`ui/radar.mjs`): 마박사가 `pg_rowan_lab`에서 준다(예전 저장은 `KEY_GIFTS`). 9×9 풀숲의 네 고리에서 하나씩 흔들리고, 연쇄가 이어질 확률은 바깥부터 88·68·48·28%(잡으면 +10), 세게 흔들리는 곳은 `radar[spot]` 표, 이로치는 `1/(8200-200×연쇄)`(40연쇄에서 1/200). 원작의 50걸음 충전은 4초로 바꿨다. 다른 종·도망·다른 곳으로 가면 끊긴다. 배틀은 `special: { kind: 'radar' }`, `stageId: null`. 연쇄는 창 위의 줄(`[data-pk-chain]`)·배틀의 `.pk-radar-tag`·길 버튼에 나오고, 끊어지면 그 까닭과 함께 조용한 풀숲이 다시 열린다(`show(…, ended)`). 다른 곳으로 가거나 져서 끊기면 알림으로 말한다.
- 원작 대조로 채운 것(412, 412종): 떠도는 프리져·썬더·파이어와 레지 유적 3곳, 주민 44명(`engine/people.mjs`·`ui/people.mjs`: 선물·교환·매일 부탁·리본), 트레이너 237팀(`stages[].extraTrainers`, 골라서 싸우는 상대, `engine/trainers.mjs`), 배틀서처와 단계별 재대결 팀(`data/sinnoh_rematches.json`), 도구 115종과 효과, 야생이 지닌 도구·픽업, 조각 기술가르침·윌마.
- 길에 떨어진 도구(`engine/finds.mjs`·`world.routeItems`): 원작 자리·개수 그대로 564개. 놓인 도구(`field`)는 트레이너를 이기며, 숨은 도구(`hidden`)는 다우징머신이 있으면 `도구 찾기`에서 얻고, 마을은 `도구 찾기`. 비전기술이 필요한 자리는 `hm` 조건.
- **배틀 밖의 단추 판**(426, `ui/hub.mjs`·`ui/battle_controls.mjs`): 세 줄 안에서 끝내 위 그림이 배틀과 같은 크기를 지킨다. 이름만 적고 설명은 `withTip`(마우스를 올리면 바로, 폰은 없어도 되는 말만), 꼭 볼 수는 작은 글씨(`note`). 새 시설은 `마을 시설`, 밖에서 하는 일은 `OUTDOORS`에 id를 넣으면 `야외 활동`에 묶인다(하나뿐이면 묶지 않는다). `!`로 끝나는 상태(`흔들려요!`, `3명 !!`)는 묶음 단추에도 보인다. 잠긴 단추는 `aria-disabled`이고 누르면 까닭을 말한다. 단추 높이는 40px 이상. 검사에서는 `openPlace(page, id)`(`data-pk-hub-holds`)로 연다.
- 학습 포인트를 내는 행동(426): 값은 `rules.json`의 `pointCosts`(`look` 1, `rename` 3), 내는 함수는 `engine/points.mjs`의 `payPoints` 하나. 별명은 능력치 화면(파티·PC)에서 바꾼다. 작명가·기술 매니아·기술을 잊게 하는 사람은 없앴다(떠올리기는 능력치 화면에서 하트비늘 한 개).
- 모습(`engine/looks.mjs`, 413): 수치가 같은 모습(암수 그림, 도롱충이 도롱이, 깝질무·트리토돈 바다, 안농 글자, 아르세우스 플레이트)은 `mon.look`과 `pokedex.looks`, 수치가 다른 모습(도롱마담 `413-sandy`·`413-trash`, 로토무, 기라티나 오리진)은 따로 선 종이다. 전국 도감은 번호마다 한 줄이고 다른 모습은 `모습` 칸(`dexLooks`·`seenLooks`)에 모인다. 도롱이는 싸운 바닥으로 바뀌고(`changeCloaks`), 기라티나는 백금옥으로 바뀐다(`settleOrbForm`: 지닌 도구가 바뀔 때, 배틀 끝, 깨어진세계를 나올 때).
- 열매 밭(`engine/berries.mjs`·`ui/berries.mjs`·`world.berryFields`, 413): 원작 31곳 118그루. 실제 시각으로 자라고 저장은 처음과 다른 흙만 한다. 물뿌리개는 꽃향기마을 꽃집, 비료는 208번도로.
- 지하통로(`engine/underground.mjs`, 413): 원작 보물 전부와 화석 7종, 구슬 교역. 화석은 무쇠시티 탄갱박물관에서 되살린다(전국도감 뒤에 나오는 화석이 따로 있다).
- 배우는 기술(413): `tmMoves`는 원본의 전체 목록(예전엔 앞 20개에서 잘려 있었다), 카탈로그는 Pt + 9세대 기술머신. 다시 만들 때는 `.claude/tools/pk/r412/tm_full.cjs`. `eggMoves`는 원작 유전기술이고 `inheritedMoves`(daycare)가 부모에게서 이어 준다(`egg_moves.cjs`).
- 교체하는 기술(414): 유턴·볼트체인지·퀵턴·배턴터치·막말내뱉기·순간이동(트레이너전)은 플레이어도 다음 포켓몬을 고른다. `battle.pivot`(`{ foe, turnState, pass }`)이 끊긴 턴을 갖고 있다가 `switch` 뒤에 이어 간다(`goBack`, 넘기는 것은 `passOn`). 따라가때리기는 `chase`가 떠나기 전에 먼저 때리고, 그 턴은 `turnState.chased`로 끝난다.
- 기술 고유 효과(414): 9세대 규칙으로 채웠고 검사는 `games-pokemon-svmoves`. 고양이돈받기의 동전은 `battle.payDay`→이긴 뒤 `battle.coins`(결과 화면 돈에 더함), 잠재파워 타입은 `hiddenPowerType`(개체값). 효과를 더하면 `moves.json`의 `descKo`도 같이 고친다.
- **배틀 규칙 대조**(494): 데미지·턴 끝·기술·특성·도구를 공개 계산기(`@smogon/calc`)와 시뮬레이터(`@pkmn/sim`)에 무작위로 맞대어 맞췄다(도구는 저장소 밖 `.claude/tools/pk/simdiff/`). 턴 끝(`runEndOfTurn`)은 **효과마다 빠른 쪽부터**(트릭룸이면 거꾸로): 날씨(끝나는 턴에는 아프지 않다) → 미래예지 → 희망사항 → 그래스필드·탈피·먹다남은음식 → 아쿠아링 → 뿌리박기 → 씨뿌리기 → 독 → 화상 → 악몽 → 저주 → 조이기 → 도발·앙코르 등 → 하품 → 멸망의노래 → 벽·필드·룸 → 가속 등 특성 → 구슬·바늘. 한쪽에 싸울 포켓몬이 없으면 거기서 멈춘다. 일부러 다른 것: `싸라기눈` 기술은 9세대의 눈을 부르고, 둘 다 마지막이 함께 쓰러지면 이긴 것으로 본다.
- 게임이 화면에서 내려가 있으면(`isAway`) 낚시·포핀 냄비·룰렛이 쉰다(494, `nextFrame`·`backInView`). 새 `requestAnimationFrame` 되풀이는 `nextFrame(node, step)`으로 잇는다.
- 게임 CSS의 `:has()`는 맨 끝이 클래스를 가진 요소로 끝나야 한다(497, `audit.py`+`stylecost.spec`). 아니면 옆 학습 화면이 조금만 바뀌어도 게임 전체의 모양을 다시 계산한다. 상태는 되도록 만들 때 클래스로 적는다(`has-dev`·`has-moves`·`has-board`).
- 스피드 모드는 걸음마다 `goesOn()`을 묻는다(497): 나가거나 끄면 그 자리에서 멈추고 포인트를 더 쓰지 않는다. 답을 받지 못한 물음(`asking`)은 다른 창이 자리를 빼앗아도 `waitingAsks`로 돌아가 다시 묻는다.
- 값을 치른 일은 그 자리에서 저장한다(500). 배틀이 끝나는 턴만 장면 뒤에 정산하는데, 화면이 숨겨지면 장면을 끊고 바로 정산해 보낸다(`onVisibility`). 하루 한 번 재대결은 시작한 날로 도장을 찍는다(`meet.at`·`special.at`). 자료 파일은 `readJson`으로만 받는다(감사 「readJson 없는 fetch」). 다른 창이 저장을 가져가면(`stale`) 스피드 모드도 그 턴에서 멈춘다(`goesOn`). 화면이 숨겨진 뒤의 스피드 모드 턴은 장면 없이 끝까지 가서 바로 저장하고, 끊긴 장면은 새 타이머를 만들지 않는다(502).
- 양쪽의 마지막 포켓몬이 한 번에 쓰러지면 진다(원작의 무승부 = 패배, 순서와 상관없다). 시뮬레이터가 따르는 대인전 규칙(나중에 쓰러진 쪽 승리)과 다르다. 스피드 모드는 남은 포켓몬이 하나면 자신도 쓰러질 기술을 맨 뒤로 미룬다(`endsUs`).
- 맞은 쪽에게 돌아가는 뒤처리(변색, 나쁜손버릇 …)는 `dragOut` 뒤에 `defSide`가 다른 포켓몬일 수 있다. 쓰기 전에 `getActive(…) === defender`를 본다(`stays`).
- Pt 기술 전부(415): `moves.json` 624개 = Pt 467개 전부 + 뒤 세대 157개. 다시 만들 때는 `.claude/tools/pk/r412/pt_moves.cjs`, 기술머신은 `tm_full.cjs`(원작 100개 + 우리 종들의 최신작 기술머신 = 297), 트레이너 팀 대조는 `teams_cmp.py`. 다른 기술을 부르는 기술은 `CALLING`, 도구를 막는 것은 `mon.embargo`·`battle.magicRoomTurns`(둘 다 `activeItem`이 본다). 검사 `games-pokemon-ptmoves`.
- 트레이너의 도구(415): `trainer.healItems`는 원작 목록 그대로다. 배틀용 도구는 나온 첫 턴, 상태 회복약은 상태 이상일 때, 상처약은 HP가 적을 때 쓴다(`useEnemyItem`).
- 무대 크기(414): 단추 묶음이 바뀌면 그 프레임에 `stageUI.fitNow()`로 맞춘다(`renderControlsForCurrent` 끝). 관찰자가 다음 프레임에 맞추면 한 번 넘쳤다가 줄어든다.
- **`다음 ▶` 판**(429, `ui/stage.mjs` `.pk-next-cover`): 배틀의 글이 흐르거나 이벤트가 누르기를 기다리는 동안 단추 자리를 통째로 덮고 그 밑은 `inert`다. 새 장면을 만들 때 아래 단추를 남겨 둔 채 기다리게 하지 않는다. 배틀 중 판의 높이는 언제나 `명령 넷` 높이(`padSize`)라 위 그림의 크기가 바뀌지 않는다.
- **한 줄 배치**(442, `syncFit`·`fitCard`): 429의 옆 배치(`is-side`)는 없앴다. 머리글(옆에 `메뉴` 단추)·가이드·그림·단추가 늘 한 너비(`--pk-col`)이고 단추는 언제나 아래다(게임 칸과 학습 화면 옆 창이 같은 모습). 그림이 제 너비를 못 받으면 먼저 `is-low`(여백·단추를 촘촘히, 배틀 파티는 두 줄), 그래도 모자란 좁은 칸은 `is-lower`(머리글 한 줄, 배지·돈 숨김). 판단은 지금 떠 있는 판이 아니라 비워 둔 단추 높이로 하므로 판을 바꿔도 움직이지 않는다. **창 높이 `@media`로 단추 크기를 바꾸지 말 것.** 새 단추 판은 1710×892(사이트 틀)·1280×600·390×664에서 볼 것. 그림이 가장 작은 224px까지 줄면 `is-lowest`(칸을 다시 넓히고 단추를 낮춤)이고, 그래도 넘치면 아래가 흐려져 더 있음을 알린다(`is-more`). 크기 계산(`planCard`)은 **앞 결과를 읽지 않는다**: 읽으면 동작 줄이기 설정에서 배치가 끝없이 떨린다(사이트가 `transition-duration: .01ms`를 걸어서, 게임 안은 그때 `transition: none`). 검사 `games-pokemon-flow`.
- **체육관 바닥은 빈자리까지 커진다**(558, `fitFloor`): 체육관 퍼즐은 아래에 단추 한 줄뿐이라, `syncFit` 끝에서 그림을 단추 바로 위까지 아래로 키운다. 얼마나 길어도 되는지는 그림 칸의 `data-pk-tall`(`gym_puzzle.mjs`의 `tallOf`, 가장 긴 방의 높이÷너비)이 말한다. 배틀·마을은 1.6:1 그대로다. 방이 여럿인 바닥(`sections`)은 좁은 화면에서 한 방씩 보이고, 구석의 작은 지도를 누르면 다른 방을 보고 거기 있는 것을 바로 누를 수 있다.
- **들를 곳**(`visits`, phase `visit`): 마을이면 마을 단추 줄에, 마을이 아니면(봉신마을 유적, 너도밤나무숲) `main.mjs`가 그 단추 하나를 그린다. 마을에서만 그리던 때 이야기가 거기서 멈췄다(444). 검사: `games-pokemon-visits`.
- **건너뛴 체육관**: `storyPos`는 배지 없는 체육관이나 `mustPlay` 장면을 지나쳐 간 저장을 그 앞으로 되돌려 안내한다(이미 한 일은 그대로 남는다). 검사: `games-pokemon-order`.
- **폰 배치**(444, `is-pocket`, 칸 너비 440px 이하이고 `is-lower`까지 간 때): 컴퓨터 화면을 그대로 작게 한 모습이 목표다. 그림 밑의 자리 `--pk-deck`(182px, 단추 네 줄)은 고정이고, 말하는 창은 그 안에서만 산다. `data-pk-talk`(`stage.mjs` `syncTalk`)이 셋을 가른다: `flow` = 그림 아래(대사, 배틀 명령·기술), `over` = 그림 아래쪽에 겹쳐 잠깐(장소의 말, 고르는 판에서 안 되는 까닭. 읽을 시간이 지나거나 누르면 사라지고 같은 말은 다시 뜨지 않음), `off` = 없음. 자리가 모자란 판은 저절로 `over`가 된다. 그래서 새 판은 170px(네 줄) 안이면 그림 크기가 그대로다. 그림이 이미 칸 너비를 다 받고도 높이가 남는 폰은 `is-roomy`가 붙어 자리가 254px이 되고, 말하는 창이 컴퓨터처럼 제자리에 있다. 머리글·가이드·메뉴 줄은 40px보다 낮으므로 보이지 않는 누르는 자리(`::after`)를 위아래로 넓혀 둔다. HP 창은 그림 340px 이하에서 함께 작아져 상대를 가리지 않는다. 검사는 `games-pokemon-phone.spec.mjs`.
- **게임 메뉴**(537, `ui/start_menu.mjs`, 전 지방 공통): 원작 Pt의 X버튼 메뉴. 머리글 옆 `메뉴` 단추나 X키로 열리고 도감·포켓몬·가방·플레이어 이름(트레이너 카드)·PC·지방·포인트 상점·닫는다가 세로로 선다. 고른 줄만 아이콘에 색이 돌고 주황 테두리가 붙는다. 아이콘은 자기 칸 안에서만 움직인다. 마지막에 쓴 줄을 기억하고 끝에서 처음으로 돌아간다. 메뉴로 연 창을 ×나 Escape로 닫으면 메뉴로 돌아오되, 대사·배틀 중에는 돌아오지 않는다(`main.mjs` `atEase`). 그림은 `assets/ui/start_menu/`: `icons.png`는 한 줄에 한 메뉴(32×32 도트, 왼쪽 회색·오른쪽 색, 순서는 `ITEMS`와 같다. 도감·포켓몬·가방·트레이너 카드·닫는다는 원작, PC·지방·포인트 상점은 원작 팔레트로 그린 것), `cursor.png`는 원작 커서, 창 틀은 `ui/hub/standard_field.png`. 크기는 `--dot`(원작 1도트 = 2px, 한 줄 24도트)으로 정하고 창이 낮으면 `is-tight`(1.33px). 새 메뉴는 `ITEMS`와 시트에 한 줄씩. 머리글의 배치는 `@container pk-head`(단추를 뺀 너비)로 나눈다. 브라우저 검사에서는 `games-kit.mjs`의 `openFromMenu(page, id)`로 연다.
- **창은 ×나 Escape로만 닫힌다**(442, `ui/menu_kit.mjs` `createModal`): 바깥을 눌러도 닫지 않는다. 닫기 전에 물을 것이 있으면 `beforeClose`가 `true`를 돌려준다(기술을 배우지 않을 때 `renderMoveLearnModal`). 비쳐 보이는 `메뉴` 단추는 예외로, `main.mjs` `LINE_WINDOWS`에 든 창에서만 그 창을 닫고 바로 메뉴를 연다. 창은 게임 한가운데에 뜬다(`--pk-mid`). 창 안의 배치는 브라우저 크기 `@media`가 아니라 `@container pk-modal`로 나눈다(학습 화면 옆 창은 브라우저가 넓어도 391px다). 검사 `games-pokemon-menubar`·`-uniform`.
- **연타 막이**(442, `ui/battle_controls.mjs` `armTapGuard`): 대사를 연타하다 새 단추 판이 뜨면 처음 0.32초 동안 **연타하던 바로 그 자리(30px)의 누름만** 삼킨다. 삼킬 때마다 시간을 늘리지 말 것: 전에는 그래서 `싸우기`가 누르는 내내 안 눌렸다. 배틀의 저장은 뒤에서 한다(`saveBehind`, 저장할 사본은 그 자리에서 뜬다). 검사 `games-pokemon-input`.
- **가방 검색**(442, `ui/pt_bag.mjs` `search`): 어느 주머니에서 쳐도 가방 전체(도구 → 기술머신 → 비전머신)에서 찾고 `전체`로 넘어간다. 주머니 그림은 `POCKETS`의 네 번째 값(`pockets.png`의 칸)이고 `전체`는 글자다. 천둥의돌 칸(4)은 쓰지 않는다. 검사 `games-pokemon-ptbag`.
- **폰의 뒤로 가기**(538, `handle.back()`으로 이전, `main.mjs` `back()`·`stepBack()`, `BRIDGE.md`): 사이트는 뒤로 가기(아이폰 가장자리 쓸기, 안드로이드 뒤로 단추)를 받으면 먼저 게임의 `handle.back()`을 부른다(`app.mjs` `backGame` + `touchBack()`, 숨은 `data-action="home"` 단추 제거). 창 → 메뉴 → 배틀의 고르는 판 순서로 한 걸음씩 돌아가면 `true`, 더 돌아갈 곳이 없으면 알린 뒤 3초 동안 `true`(그 안에 한 번 더 하면 `false`로 나감). 학습 화면 옆창에서는 `false`로 사이트에 맡긴다. 새 창은 `pkEscape`·닫기 단추만 제대로 있으면 저절로 된다. `popstate`를 직접 받지 말 것(사이트가 먼저 받는다). 검사 `games-pokemon-input`.
- **폰에서 `backdrop-filter`를 쓰지 않는다**(538): 화면에서 무엇이든 움직이면 매 장면 다시 계산한다. 타운맵이 안 가 본 마을마다 걸어 두어, 지도를 열어 두기만 해도 그래픽 처리를 35% 썼다(지금 3%). 가방·도감의 긴 목록은 보이는 줄만 그린다(`content-visibility`). 검사 audit「뒤 화면을 다시 그리는 필터」, `games-pokemon-input`.
- **타운맵은 메뉴에 없다**(556, 전 지방 공통): 그림(무대)의 오른쪽 위 모서리에 붙은 `타운맵` 스위치(`.pk-map-switch`, 배틀·기절 중에는 숨김)로 켜고 끈다(`main.mjs` `syncMap`, `ui/town_map.mjs`, `stage.showMap`). 마을·도로를 가리키거나 누르면 그 설명이 대사창에 나온다. 검사 `games-pokemon-mapview`.
- **이야기가 끝난 던전·건물도 계속 들어갈 수 있다**(556): 길에 `until`만 걸어 닫지 말고 집(`houses[].after`)이나 길을 남긴다. 다시 들어갔을 때의 글은 스테이지의 `revisitNpc.text`이다(없으면 밋밋한 기본 글). 떠난 배처럼 원작에서도 사라지는 곳만 닫는다. 검사 `games-pokemon-reentry`.
- **버튼 밑에 설명을 달지 않는다**(556): 배틀의 네 버튼과 시설·메뉴의 버튼은 이름과 값(P·원·개수)만 쓴다.
- 무대의 타운맵도 안 가 본 마을을 회색으로 덮는다(442, 538부터 `town_map.mjs` `createUnseen`: 색을 뺀 지도 그림 한 장을 마을 자리만 남기고 오려 덮는다. 색은 타운맵 창과 같은 규칙). 개발자 모드는 모두 열려 있어 덮지 않는다. 검사 `games-pokemon-handy`.
- 스토리 다시 보기(560, `engine/story_review.mjs` 목록 · `ui/story_review.mjs` 재생, 개발자 모드 창에서만): 지방의 모든 이야기·배틀 앞뒤 말·받는 것·곁길·마을 사람·선물·집·소문을 데이터에서 바로 읽어 장면으로 늘어놓고 무대에서 다시 들려준다. 갈래(주인공·첫 파트너·이야기 속 선택)는 창에서 고르고, 세이브는 사본으로만 읽어 그대로다. 배틀시설 안내 말은 넣지 않는다. 대사가 담기는 새 칸을 데이터에 만들면 `stageEvents`/`placeEvents`에도 넣는다(검사 `games-pokemon-story-review`가 빠진 대사를 잡는다).
- 시설 단추는 `renderControlsForCurrent`의 기본 `onOpenFacility`로 열린다(442, 전에는 넘기지 않은 자리에서 30개가 눌러도 조용했다). 지방을 떠날 때 남는 것이 있는 기능은 `leave()`를 내놓는다(`rocket_trap.mjs`). 지방 바꾸기·초기화는 배틀 중 거절한다(`refuseBusy`): 바꾸면 이긴 배틀이 사라졌다.
- **사이트 공통 스타일이 게임에 샌다**(442): `public/v2/style.css`는 누르는 것(`button`, `[role="button"]`)을 모두 `scale(.97)`로 줄인다. 게임에서는 장면·지도·대사창 전체가 단추라 테두리가 드러나므로 `pokemon/style.css` 맨 앞에서 끈다. 새로 누를 수 있는 것을 만들면 누르고 있는 모습도 볼 것.
- **배틀의 처음과 끝**(429, `ui/stage.mjs`·`engine/battle.mjs`): 처음은 `승부를 걸어왔다 → 내보냈다 → 가랏`, 끝은 `이겼다 → 상대가 다시 나와 한마디(outro) → 상금`. 지면 검은 화면에서 한 줄씩(`whiteoutLines`). 쓰러진 포켓몬은 체력 창도 함께 사라진다. 야생은 `상대 ○○`가 아니라 `야생 ○○`(`wildName`). 이야기에 없는 배틀(시설·승부처)은 `ctx.startBattle(opts, { word })`로 상대의 첫마디를 먼저 보인다. 트레이너의 `outro`는 모두 있어야 한다.
- 배경의 저녁·밤(429): 이름이 정해진 배경만 바뀐다(`TIMED_BG`). 실내는 `bg/gym_*_day.png`처럼 다른 이름을 쓰면 언제나 밝다. 노을 진 바다(`water_evening` 셋)는 원작 그림이 용암처럼 보여 낮·밤 그림을 섞어 새로 만들었다. 물 발판에는 헤엄치는 사람과 포켓몬만 세우고, 다른 사람은 물가라도 풀밭·모래 발판에 세운다(한 명만 다르면 그 트레이너에 `bg·enemyGround·playerGround`를 적는다, `trainerScene`). 한 장면의 발판은 `sceneCut` 없이 바꾸지 않는다(`games-pokemon-story`가 잡는다).
- 잃어버린 물건(415): 주민의 `need.item`은 돌려주면 가방에서 빠지고, 숨은 도구의 `for: '<주민 id>'`는 그 주민을 이미 도운 세이브에 나오지 않는다(룸키 → 하양비드로).
- 대습초원의 오늘의 희귀종(`engine/safari.mjs`)은 전국도감 앞뒤로 표가 다르다(`SAFARI_RARES`, `SAFARI_RARES_NATIONAL` = 원작 망원경 표 32칸, 우파·누오는 뺌). 파라스·아라리·캥카·버섯꼬·꼴깍몬·켈리몬은 뒤쪽 표에만 있다.
- 포핀(`engine/poffin.mjs`·`ui/poffin.mjs`·`ui/poffin_kit.mjs`, 418): 굽기·먹이기 식은 원작 Pt 그대로이고, 냄비만 절반 길이다(한 단계 10초 또는 8바퀴, 시간은 두 배로 센다). 케이스는 가방의 `poffin-case`, 안의 포핀은 `rs.poffins`(100개, 가방 도구가 아니다). 저장하는 컨디션은 `mon.sheen`·`mon.beauty` 둘뿐이고 화면에는 수치를 보이지 않는다. 빈티나는 `beauty` 170에서 레벨업(`minBeauty`)으로 밀로틱이 된다. 케이스는 연고시티 이야기, 예전 저장은 애호가 클럽 회장(`fan_chairman`)이 준다. 파는 곳은 장막 백화점 B1F. **콘테스트는 이 게임에 없다**: 글에도 쓰지 않는다(검사가 본다).
- 게임코너(418, `engine/game_corner.mjs`·`ui/game_corner.mjs`, 장막시티 시설 `game_corner`): 원작 슬롯 대신 하트골드·소울실버의 찌리리공 뒤집기(판 80가지·레벨은 원작 C 함수를 컴파일해 대조함). 저장 `rs.gameCorner = { coins, history, round, tm64 }`이고 판의 결과와 코인은 뒤집은 카드에서 계산한다. 뒤집는 즉시 저장하므로 닫았다 열어도 되돌릴 수 없다. 코인은 돈·학습 포인트와 바꾸지 않는다. 코인케이스는 주민 `veilstone_clown`(종류 `hand`), 코인 20·50개는 종류 `coins`. 기술머신 「대폭발」은 Lv.5 이상 첫 클리어(원작은 슬롯 보너스 10연속). 검사 `games-pokemon-voltorb`.
- 배틀서처(418, `useSeeker`·`ui/seeker.mjs`): 이긴 트레이너마다 50%로 `!!`, 그 사람과만 다시 겨룬다. `rs.seeker = { place, ready }`는 이기면 그 id가 빠지고, 다른 곳으로 가면 버린다(`onView`). 원작의 100걸음 충전은 8초(`SEEKER_CHARGE_MS`)로 바꿨다. 체육관·포켓몬리그에서는 못 쓴다. 길의 단추(`vs-seeker`)와 가방이 같은 창을 연다.
- 숨겨진 특성(418): `pokedex.species[].hiddenAbility`(없으면 `null`), `mon.hiddenSlot`. 야생·선물은 늘 보통 특성이고 특성패치로만 바뀐다. 진화·폼은 `carryAbility`, 알은 `engine/daycare.mjs`(60%)가 이어 준다. 특성캡슐은 장막백화점 4층, 특성패치는 배틀프런티어 64BP와 챔피언 뒤 포켓몬리그 재도전 보상(`LEAGUE_PRIZE`).
- 포켓러스(424, `engine/pokerus.mjs`): 원작 Pt 코드 규칙 그대로. 배틀이 끝날 때마다 3/65536(`POKERUS_ODDS`)로 파티 한 마리가 걸리고, 1/3로 바로 옆 포켓몬(알 포함)에게 옮고, 자정마다 파티에서만 하루씩 준다(`rs.pokerusDay`, `syncNight`와 배틀 끝에서 센다). `mon.pokerus` = 종류×16 + 남은 날, 나은 뒤에도 노력치 두 배(교정깁스·파워 도구 덤까지, 영양제는 아님). 시설 승부·개발자 모드에서는 걸리지도 옮지도 않는다. 간호순은 한 번만 말한다(`rs.pokerusTold`).
- 가방 정렬(469, `engine/bag_order.mjs`): `최신순`(기본)·`이름순`(`rs.bagSort = 'name'`). `rs.bag`을 늘리는 곳이 30군데가 넘어 그곳에서는 적지 않는다: `noteBagOrder(rs)`가 지난번 개수(`rs` 객체마다 `WeakMap`)와 견주어 늘어난 것을 `rs.bagOrder` 맨 뒤로 옮긴다. 저장 직전·화면을 그릴 때·가방을 열 때 부른다. 새 저장을 읽으면 객체가 달라 견주지 않는다. **도구를 주는 새 코드는 `rs.bag`만 늘리면 된다.** 비전머신은 번호순, 배틀 가방·상점 팔기 목록은 정렬하지 않는다.
- 백화점 찾기(467, `pt_fac.mjs` `storeSearch`): 장막·금빛·무지개백화점이 함께 쓴다. 모든 층에서 지금 살 수 있는 것과 기술머신을 찾아 그 자리에서 산다. 찾는 동안 층 탭은 모두 꺼지고(`tabs.set(null)`), 새 층·매장은 `goods()`에 넣으면 저절로 찾아진다(목록이 따로인 매장은 `links`). 찾기 칸은 줄을 새로 차지하지 않는다: 넓은 창은 층 탭 오른쪽, 폰은 돈 왼쪽. 이름 비교는 가방·도구 도감과 같은 `wordsMatch`/`itemMatches` 하나.
- 가게 창의 높이(476, `pt_fac_style.mjs`): `산다`는 스크롤 없이 보여야 한다. 층 탭은 좁은 창에서 늘 한 줄로 나눠 서고, 목록만 줄어든다(`--shop-list`, `--shop-less`, 기술머신 목록 `--tm-list`). 기술머신 칸의 찾기·거르기는 넓은 창 한 줄, 폰 두 줄. 높이 700px 아래의 폰에서만 기술머신 `산다`를 보려면 한 번 민다(층 위의 찾기 칸으로 사면 바로 보인다).
- 걷는 퍼즐 판(476, `dungeon_puzzle_style.mjs`): 넓은 창(560px 이상)에서는 바위 방과 화살표 바닥 모두 단추가 판 옆에 선다. 화살표 바닥의 칸은 창에 층 전체가 들어가는 가장 큰 정수 px(8~16)이고, 캔버스는 그 크기에 맞춰 다시 그린다(`drawFloor`).
- **체육관 퍼즐**(`features: gymPuzzle`, 자료 `data/<region>_gym_puzzles.json`): 규칙은 `engine/gym_puzzle.mjs`(DOM 없음), 무대·버튼은 `ui/gym_puzzle.mjs`, 그림은 `ui/gym_paint.mjs`. 새 지방은 자료 파일만 만들면 되고(`kind` 열여덟 가지, `theme`은 그림. 카트·발판·얼음 블록의 규칙은 `engine/gym_machines.mjs`, 그 그림은 `ui/gym_paint_more.mjs`. 스위치 통·벨 나무·워프 패널·보이지 않는 벽·퀴즈 문·화살표 바닥의 규칙은 `engine/gym_locks.mjs`, 그 바닥 그림은 `ui/gym_paint_flat.mjs`), 체육관마다 새 화면을 만들지 않는다. 자료의 칸·높이·사람 자리는 원작에서 뽑은 것이라 손으로 고치지 않는다. 사람은 코드로 그리지 않는다: 원작 오버월드 그림을 `assets/ui/gym_sprites/<region>.png`에 한 사람 한 줄(위·아래·왼쪽·오른쪽 × 선 자세·두 발, 32×32)로 모으고, 자료의 `people.rows`에 `[줄, 키, 반너비]`를, 사람마다 `art`(그 줄의 이름)를 적는다. 이긴 뒤 모습이 다르면 `won`, 둘이 함께 싸우면 같은 `id`를 두 번(자리만 다르게) 적는다. 한 화면에 다 넣으면 너무 작은 방은 `sections`(줄 범위)로 나눠 보여 준다. 방 여러 개가 한 층이면 `sections`를 상자(`[x0, z0, x1, z1]`)로 적고 `parts: 'rooms'`를 둔다: 맵이 작아질 때만 한 방씩 보여 주고 구석에 배치도를 그린다. 석상·쓰레기통·퀴즈 머신 같은 원작 소품은 `people.props`(`[x, y, 너비, 높이]`, 시트 `people.things.props`)에서 그린다. 길이 보이지 않는 방(`falls`)은 밟은 칸만 길로 치고, 보이지 않는 벽(`x`)은 부딪히기 전까지 열린 바닥으로 친다. 두 곳 모두 안내·버튼·표시가 답을 알려 주면 안 된다. 퍼즐이 옛 창(`dungeonPuzzle`)에서 옮겨 온 체육관은 `SOLVED_BEFORE`로 옛 저장의 푼 기록을 이어받는다.
  - 조작은 **맵을 눌러서** 한다(화면에 방향키 패드를 두지 않는다). 처음부터 맵 전체가 보이고, 두 손가락이나 트랙패드(Ctrl+휠)로 부드럽게 확대·축소한다(`watchView`·`moveView`, 전환 버튼은 없다). 커진 그림은 끌거나 스크롤해 옮기고 걸으면 주인공을 따라가며, 더 갈 곳이 없는 쪽 스크롤은 페이지의 것이다(`painter.view.free`). `def.near`는 좁은 화면에서 확대한 채로 시작한다. 갈 수 있는 바닥·길·누를 것은 `engine/gym_route.mjs`가 규칙(`moveGym`)과 같은 누름으로 계산한다. **할 수 있는 일을 아래에 글자 버튼으로 늘어놓지 않는다**: 아래에는 메뉴(되돌리기·처음부터·건너뛰기·나가기)만 있고, 퀴즈를 물을 때만 그 자리에 `예`/`아니오`가 선다(`fillAnswers`). 두 쪽으로 밀 수 있는 샌드백은 맵 위 화살표로 고른다. 지금 할 수 있는 것이 하나도 없으면 대사(`stuckKo`)로 알린다. 얼음은 한 번 누르면 한 번 미끄러지고 풀이를 대신하지 않는다. 어두운 방은 손전등이 비춘 것만 보여 준다. 새 장치는 `triggerOn`에 더하면 맵에서 눌린다. 물 높이가 바뀌는 체육관(`theme: pool`)의 바닥·벽·물·판자는 `ui/gym_paint_pool.mjs`가 그린다: 바닥 돌 색은 높이마다 다르고, 깊을수록 어둡고, 판자는 길과 같은 높이일 때만 폭이 통로에 꼭 맞는 일자 판자로 길에 맞닿는다(옆으로 튀어나온 + 모양 금지). 원작에 없는 표시(발판·색 테두리)는 덧그리지 않는다(`raftLinks`, 규칙과 같은지 스펙이 잰다). 높이 한 칸의 픽셀은 그림마다 다르다(`painter.rise`, 화면에는 `data-pk-rise`). 화살표·WASD·Enter·R은 PC 단축키로만 남는다.
  - 저장 `rs.gymPuzzle = { boards, solved, skipped }`. 관장 앞에 서면 `solved`와 `stageProgress.puzzleReachedBoss`가 켜져 남은 트레이너 없이 관장전이다. 건너뛰기(3 P)는 `solved`·`skipped`뿐이라 트레이너가 차례로 나온다.
  - 퍼즐 속 배틀은 `battle.gymPuzzle = { stageId, trainerId }`이고 `special`이 아니다(상금·경험치·패배가 여느 체육관과 같다). 이긴 사람은 이름으로 남고(`trainerWins`) 이야기 순서는 `passBeaten`이 건너뛴다.
  - **이긴 체육관**에는 재대결이 없다. 퍼즐이 있으면 들어가자마자 새 판이고(`visitGym`, 저장·포인트·상금 그대로) 트레이너와 관장은 말만 한다. 퍼즐이 없으면 관장이 무대에 나와 한마디 한다(`main.mjs` `greetIn`). 그 말은 이야기 자료의 `talkKo`이고 체육관의 모든 사람에게 있어야 한다(`games-pokemon-gym-visit`).
  - 체육관을 지나는 스펙이 트레이너 버튼을 바로 봐야 하면 `gymPuzzle: { solved: [id], skipped: [id] }`를 넣는다.
- 끝난 배틀의 정산(476): 배틀을 끝낸 턴은 지갑이 거절하거나 던져도, 장면이 끊겨도 정산하고 한 번에 저장한다(`payTurn(…, { over })`, `sceneLost`). 끝나지 않은 턴의 거절은 그 자리에서 멈춘다.
- 긴 목록의 그림(478): 가방·배틀 가방·가게·도구 도감·PC의 도구 줄은 `itemImg(item, size, { lazy: true })`로 만든다. 보이는 줄의 그림만 받는다(도구를 다 가진 가방 381장 → 80장). 새 긴 목록도 같은 옵션을 쓴다.
- 병뚜껑(424): 은색(고른 능력 하나, 20,000원)·금색(모든 능력, 60,000원). 장막 백화점 4층에서 챔피언이 된 뒤부터(`item.afterChampion` → `onSale(item, rs)`), 어느 레벨에서나 가방에서 바로 쓴다. `mon.ivs`는 태어난 그대로 두고 `mon.hyper`에 특훈한 능력을 적는다. **능력치를 셈하는 곳은 `mon.ivs`가 아니라 `statIvs(mon)`**, 알에게는 태어난 개체값이 이어진다.
- 부적(424, `engine/charms.mjs`): 213번도로 호텔그랜드레이크의 게임 디렉터(`people`의 `kind: 'dex'`)가 신오도감 210종을 만나면 둥근부적, 환상·타 지방 6종을 뺀 전국 434종을 만나면 빛나는부적을 준다. 오박사(`pg_rowan_lab`)·마박사 평가·스토리 가이드가 호텔로 보낸다. 부적은 `rs.bag`에 있어 **그 지방에서만** 듣는다. 새 야생·알을 만드는 곳은 `createMon`에 `shinyRolls: shinyRolls(rs)`를 넘긴다(안농·바위깨기·곤충채집 대회는 497부터. 고정 전설·선물·떠돌이·포켓트레의 반짝이는 풀숲은 제외). 다음 지방을 만들면 그 지방의 도감과 사람을 따로 둔다.
- 넣지 않은 것: 원작 신오에서 못 만나는 48종(관동·성도·호연 스타팅, 다른 지방 전설 등. 그 지방을 만들 때), 더블배틀·포켓치 앱·볼 캡슐·음원(2026-12-24 사용자 보류).

### 밤낮 규칙 (2026-12-24)
- 시각은 `engine/clock.mjs` 하나만 쓴다(기기 시계, 아침 06~10 · 낮 10~18 · 밤 18~06). `new Date().getHours()`를 직접 쓰지 않는다.
- 배경·발판은 데이터에 `_day`로 적으면 `timedScene`이 노을(17~18시)·밤 그림으로 바꾼다. `_night`·`_evening`으로 적은 장면, 동굴·실내는 그대로이고, 발판은 늘 배경의 빛을 따른다. 배틀은 `createBattle`이 시작할 때 한 번 정해 저장한다(배틀 중에 바뀌지 않음).
- 새 바깥 배경을 넣으면 `_evening`·`_night` 그림도 같이 넣고 `clock.mjs`의 목록에 더한다. 228번도로 사막은 원작 그림이 없어 원작 모래 발판의 색 변화를 그대로 입혀 만들었다.
- 다크볼은 `isDarkBattle`(동굴·깨어진 세계·밤 장면·밤에 시작한 바깥 배틀). 스카이폼 쉐이미는 밤에 배틀 밖에서 랜드폼으로 돌아온다(`endSkyForme`).
- 개발자 창의 `시간`은 저장되지 않는다. 검사는 낮과 밤 두 번 돌려 본다(`TZ=Etc/GMT-9`처럼 지금이 낮·밤이 되는 값).

## 4. 로컬 참고 자료 & 스크립트 위치 (재효 님 맥 전용, git 미포함)

- **`.claude/ref/`** (`.git/info/exclude`로 git 제외됨):
  - `GAME_DESIGN_DIRECTION.md`
  - `pokemon-gen9/`: 1~9세대 도구 `2,223`종 구체 수치(`items_mechanics.jsonl`/`.csv`), `moves_mechanics.jsonl`, `machines_enriched.jsonl`, 160×160 원본 이미지(`Pokemon_Gen9_AI/images/`)
  - `pokemon-gen9-pokedex/`: 1~9세대 `1,351`종(리전폼 58·메가진화 97·거다이 34 포함) 도감(`pokemon.jsonl`), `920`기술(`moves_all.jsonl`), `315`특성(`abilities.jsonl`), `learnsets_pt.json`, `learnsets_latest.json`, `core_rules.json`, `sprites_option_a_manifest.json`
  - `pokemon-pt/`: Pt `7,303` PNG, 실제 DS UI `258`장(`ui/`), `encounters.json`(158맵), `mart_shops.json`, `trainer_prize_multipliers.json`, `story_chapters.json`, `pt_guide.txt`, `pt_complete_guide.txt`(`포켓몬스터 Pt 완전 정리.pdf` 전문 추출, 48,883줄)
- **`/Users/songjaehyo/Downloads/`**: 원본 PDF/ZIP (`포켓몬스터 Pt 완전 정리.pdf`, `Pokemon_Pt_Atlas.pdf`, `Pokemon_Pt_AI.zip`, `Pokemon_Gen9_AI.zip`, `포켓몬 도구·기술머신 총정리 (1~9세대).pdf`).
- **빌드·엔진 테스트 스크립트** (재효 님 맥 이전 세션 scratch 폴더):
  `/Users/songjaehyo/Library/Application Support/orca/agy-sessions/820f99046de7af838bea5d80b7292113/brain/fefff1ab-80df-4fc5-8049-385da1445a60/scratch/`
  - `build_pokemon_game_bundle.py`: `.claude/ref/` → `public/v2/games/pokemon/{data,assets}/` 번들 생성 및 깨진 참조 0건 검증
  - `test_pokemon_engine.mjs`: 순수 엔진 8개 테스트 스위트 (`node ...`로 실행)
  - 다른 기기/세션에서 이 scratch 폴더가 없으면 `public/v2/games/pokemon/data/*.json`을 직접 편집하거나 새 스크립트를 작성하면 된다.

## 5. 작업 규칙 & `BRIDGE.md` 요약 & 카드 채팅 소통

- **수정 범위**: `public/v2/games/` 안과 `tests/browser/games-*.spec.mjs`만 수정.
  - 예외 1: `node scripts/release.mjs <이름>` 실행 시 `public/v2/{sw.js,index.html,app.mjs,style.css}`의 릴리스 번호가 갱신된다.
  - 예외 2(기완료): `pokemon` 등록으로 인해 `tests/browser/v2.spec.mjs` **1795행**에 `await page.evaluate(()=>window.__dcSetGames([]));` 1줄을 추가해 빈 게임 목록 검증을 유지하고 `REQUESTS.md`에 기록했다.
- **절대 건드리지 않을 것**: `ctx.state`, 사이트 IndexedDB(`dailycards`), Firestore, `dc-points:*`. 포인트는 `api.points`로만, 세이브는 `api.cloud`로만.
- **`BRIDGE.md` v1**: `mount(host, api)` → `{ unmount, pause, resume }`, `api.points.{balance, spend, onChange}`, `api.store.{get, set, key}`, `api.toast`, `api.theme`.
- **카드 채팅 소통**: 요청은 `public/v2/games/REQUESTS.md`에 `- [ ] 날짜 · 게임 → 카드 · 내용`으로 남기고 사용자에게 확인을 부탁한다.
- **공개 저장소**: 비밀 키 커밋 금지. 포켓몬 공식 이미지는 공개 저장소에 넣어도 됨(2026-12-20 재효 님 결정). 음원은 넣기 전에 사용자와 먼저 상의.

## 6. 테스트·검증·배포 방법 & 알려진 함정

- **문법·사이트 단위 테스트**:
  ```bash
  find public/v2 -name '*.mjs' -not -path '*/vendor/*' -exec node --check {} \;
  npm test
  ```
- **포켓몬 E2E 브라우저 테스트**:
  ```bash
  PW_CHANNEL=chrome npx playwright test tests/browser/games-pokemon.spec.mjs --reporter=line --timeout=60000
  ```
  스크린샷을 저장하려면 `PK_SHOTS_DIR=/tmp/pk-shots` 환경변수를 지정한다(미지정 시 저장 생략 — Linux CI 호환).
- **릴리스·푸시·CI 확인**:
  ```bash
  git pull --rebase --autostash origin main
  node scripts/release.mjs <이름>
  git -c http.postBuffer=524288000 -c http.version=HTTP/1.1 -c push.negotiate=true push origin HEAD:main
  gh run watch <run-id> --repo songjh000043-max/- --exit-status
  ```
  게임 폴더 변경은 커밋 메시지에 `[fast]`를 넣을 수 있다(`.md`만 수정한 커밋은 `paths-ignore`로 재배포하지 않음).
- **알려진 함정 모음**:
  1. `ui/ball_throws/*.png`는 단일 아이콘이 아니라 `32×185` 세로 스프라이트 시트다(`.pk-ball-sprite`에서 프레임 크롭 처리됨).
  2. `badge_case_sprites.png`는 64px가 아니라 **65px**(64px + 1px 검은 구분선) 간격이다.
  3. Showdown `gen5-back/`의 9세대 포켓몬(`#906~#1025`, 팔데아폼)은 실제 뒷모습이 아니라 좌우 반전된 앞모습이다(팔데아 추가 시 참고).
  4. `main.mjs`의 `reopenIfOpen` 가드: `await persist()` 완료 뒤 모달을 재렌더할 때, 사용자가 이미 `Escape`로 닫은 모달이 다시 열리지 않도록 유지한다.
  5. `tests/browser/v2.spec.mjs`의 `학습 포인트` 시험 모드 연속 Enter 검증은 로컬 macOS에서 가끔 타이밍 레이스가 나지만 GitHub Actions CI 4개 샤드에서는 정상 통과한다(`study.mjs`는 건드리지 말 것).
  6. 사천왕 Lucian 이름은 `포켓몬스터 Pt 완전 정리.pdf`에 `오곤`으로 적혀 있으나, 현재 한국 공식 표기 **`오엽`**을 사용한다.
  7. 대용량 PNG를 여러 장 푸시할 때 HTTPS `HTTP 401 curl 56`으로 끊길 수 있으니 위 `http.postBuffer=524288000 -c http.version=HTTP/1.1` 옵션을 붙인다.
  8. 셸 프록시에서 운영 사이트 접근은 403으로 막힐 수 있다. 운영 확인은 사용자 크롬으로 읽기만.
  9. 스테이지를 끼워 넣거나 대사 줄을 다른 스테이지로 옮기면 **예전 세이브의 위치가 어긋난다.** `engine/state.mjs`의 `STORY_REV`를 올리고 `migrateStoryLayout`에 이전 규칙을 추가한다(무쇠시티 신설 rev 2, 이야기 장면·내 집 rev 5, 백금옥 rev 6, 꽃향기마을·신수마을 신설과 `hmPassed` rev 7, 꽃향기마을 셋으로 나누기(`splitFloaroma`)와 건물 안 센터 정리(`leaveIndoorCenters`) rev 8, 늘어난 대사(`GROWN_TALKS`)와 새 다섯 곳(`JOINED_PLACES`) rev 9, 사이클링로드 rev 10, 미혹의동굴을 본 이야기에서 뺀 것 rev 11, 동굴 안에 서 있던 저장이 길을 아는 것 rev 12, 합쳐져 있던 17곳 나누기 rev 13(옛 합친 id는 뒤쪽 절반: 204북·205남·207·209·신수마을·215·213·217), 212번도로 북쪽 `rt_route_212_north`·남쪽 `rt_route_212`(옛 id)와 저택 뒤뜰·레스토랑·카페 산장 rev 14(한 장소에 원작 이름 하나. 예외는 split 스펙의 `SAME_PLACE`뿐). 성도는 rev 2(`migrate_johto.mjs` `splitPlaces`: 벼랑끝 게이트·낭떠러지동굴·방울소리좁은길·절구산 안쪽을 따로, 장소 108. `leads[].atPlace` 소문은 그 장소를 끝내야 문이 열림), `regions.json`의 `storyRev`도 `STORY_REV`와 **같은 수로 함께** 올린다(다르면 새 저장이 다음에 열 때 한 번 더 옮겨진다), 테스트는 `games-pokemon-split`·`places`·`leave`·`meetings`). 이야기·문·안내를 고치면 `games-pokemon-walk`를 돌린다(페이지 없이 두 지방을 끝까지 걷고 옛 저장도 이어 본다. `PK_ROOT`로 다른 워크트리, `PK_SEEDS`로 씨앗 수). 문의 `after`가 자기 마을이면 이야기를 다 들은 그 자리에서 열린다.
  10. pret/pokeplatinum의 **팔레트 없는(회색조) 타일 PNG는 색 번호가 뒤집혀 있다**(`번호 = 15 - 회색값/17`). 그대로 읽으면 `bag_ui_main`이 형광초록이 된다. 트레이너 카드 앞·뒷면 NSCR은 1바이트짜리 아핀 타일맵, 파티 패널은 `menu_panels.NSCR`의 왼쪽 16칸 × 6줄씩(선두·뒤·빈 칸)이다(2026-12-23 `assets/ui/` 재추출).

## 7. 다음 AI를 위한 이어받기 우선순위 (백로그)

1. **추가 지방 제작 (관동·성도·호연·하나·칼로스·알로라·가라르·팔데아)**:
   - `regions.json`에서 해당 지방 `playable: true` 전환 → `<region>_story.json` 작성 → `createEmptyRegionState`로 지방별 독립 세이브(타 지방 이동 시 처음부터 육성, 해당 지방 챔피언 클리어 후 `crossRegionBank` 잠금 해제).
   - 6~9세대·리전폼은 `.claude/ref/pokemon-gen9-pokedex/sprites_option_a_manifest.json`의 Showdown `gen5/` 도트 활용, 번들 용량 관리 유의.
2. **신오지방 디테일 고도화(선택)**:
   - `pt_complete_guide.txt`에 정리된 관장·사천왕·챔피언·갤럭시단의 **실제 전용 기술배치(moves)** 반영(현재는 레벨업 기준 자동 편성).
   - 보스 트레이너 회복약 사용 AI, 배틀 이펙트/날씨 시각 연출 강화, 비전 스킬 필드 보너스 이벤트 추가.
   - 음원은 사용자와 먼저 상의 후 진행.
3. **카드 채팅 연동 요청 후보 (`REQUESTS.md`)**:
   - 학습 화면 내 게임 연동 또는 오프라인용 게임 파일 프리캐시.
