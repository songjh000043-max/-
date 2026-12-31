# BRIDGE — 카드 사이트 ↔ 게임 약속 (v2, 2026-12-21)

관리: 카드 채팅. 바꾸고 싶으면 `REQUESTS.md`에 요청. 구현은 `public/v2/games-host.mjs`·`points.mjs`.

## 게임 등록
`games/index.mjs`:
```js
export const GAMES=[{id:'pokemon', name:'포켓몬', entry:'./pokemon/main.mjs'}];
```
- `id`: 영소문자·숫자·`-`. `entry`: games/ 폴더 기준 경로.
- 목록이 비어 있지 않으면 설정에 **게임 모드** 스위치가 생기고, 켜면 왼쪽 메뉴에 **게임**이 생긴다. 게임이 둘 이상이면 게임 화면 위에서 고른다.

## 진입 모듈
```js
export function mount(host, api) {   // async 가능
  // host: 빈 <div class="game-host"> — 이 안에만 그린다
  return { unmount(){}, pause(){}, resume(){}, back(){} };   // 모두 선택
}
```
- `mount`는 게임 화면을 처음 열 때 한 번. 다른 메뉴로 가면 `pause`, 돌아오면 같은 DOM을 다시 붙이고 `resume`(다시 mount하지 않음).
- 학습 화면 옆 게임창(v2, 2026-12-21): 컴퓨터(851px 이상)에서 게임 모드면 카드 오른쪽에 같은 게임이 뜬다. 게임 화면 ↔ 학습 화면은 같은 인스턴스를 옮겨 붙이고 `resume`만 부른다(사이에 `pause`가 없을 수 있으니 `resume`은 여러 번 불려도 안전해야 한다). 카드를 넘기거나 정답을 열 때는 아무것도 부르지 않는다. 창을 숨기면 `pause`, 다시 열면 `resume`.
- 옆창의 폭은 320~600px — 창 너비(`@media`)가 아니라 `host` 폭에 맞출 것. 게임의 `position:fixed` 창은 옆창 안에만 깔린다(카드를 가리지 않음) — `host` 밖(`body`)에 붙이지 말 것. `api.isEmbedded()`가 `true`일 때 **글자 키·Space·Enter·화살표 단축키는 학습 화면 것**이므로 게임은 `document`/`window` 키 입력을 무시한다.
- `unmount`: 게임 모드를 끌 때, 다른 게임을 고를 때, 계정이 바뀔 때. **로그아웃 단추**를 누르면 로그아웃하기 전에 부르고, 돌려준 약속이 풀릴 때까지 최대 4초 기다린다(마지막 저장용, 2026-12-31).
- `back`(2026-12-31): 게임 화면에서 뒤로 가기를 하면 먼저 부른다. 게임 안에서 한 걸음 돌아갔으면 바로 `true`(약속 말고 값). `true`가 아니면 `#main` 안의 보이는 `<button data-action="home">`(꺼져 있지 않은 첫 단추)을 누르고, 그것도 없으면 홈으로 간다. 사이트 창(확인 창·메뉴)이 열려 있으면 그것부터 닫히고 `back`은 불리지 않는다. 학습 화면 옆 게임창에서는 부르지 않는다.
- 게임 화면에서 페이지가 새로 열리면(새로고침, 폰이 메모리를 비울 때) 사이트가 게임 화면을 다시 연다(2026-12-31): 같은 탭·같은 계정·6시간 안·그사이 아무것도 안 눌렀을 때. 새 페이지이므로 `mount`부터 다시 한다. 1분 안에 잇달아 세 번 넘게 새로 열리면 홈에 둔다.
- `mount`가 오류를 내면 "게임을 불러오지 못했어요"가 보인다(사이트는 멀쩡해야 한다).

## api (version 2)
| | |
|---|---|
| `api.version` | `2` |
| `api.game` | 이 게임의 id |
| `api.user` | `{ email, isAdmin }` — 인증된 관리자 계정만 `isAdmin: true`. 게스트는 `email: ''`. mount 때의 값(계정이 바뀌면 다시 mount) |
| `api.points.balance()` | 지금 포인트(정수) |
| `api.points.spend(n, why)` | n점 쓰기. 모자라면 아무것도 안 바뀌고 `false`, 됐으면 `true` |
| `api.points.onChange(cb)` | 포인트가 바뀔 때 `cb(balance)`. 해제 함수를 돌려줌 — unmount에서 부를 것 |
| `api.store.get()` / `.set(v)` | 이 게임·이 계정의 작은 JSON 한 덩어리(localStorage). 큰 데이터는 자기 IndexedDB(`dc-game-<id>`) |
| `api.store.key` | 그 저장 키 문자열(`dc-game:<id>:<계정>`) |
| `api.cloud` | 기기끼리 공유하는 이 게임·이 계정의 저장(2026-12-25). 로그인 안 했거나 쓸 수 없으면 `null` |
| `await api.cloud.load()` | `{rev, savedAt, data}`(`data`는 저장한 문자열 그대로), 저장한 적 없으면 `null`. 오프라인·오류·30초 무응답은 throw. 머리와 첫 조각을 함께 읽는다 |
| `await api.cloud.save(data, baseRev)` | `{ok:true, rev}`. 서버의 rev가 `baseRev`(처음이면 `null`)와 다르면 아무것도 안 바꾸고 `{ok:false, conflict:true}`. 비교와 쓰기는 한 트랜잭션. 약 8MB까지. 한 번에 문서 2개를 쓰고 무료 쓰기 한도(하루 2만)를 학습 저장과 같이 쓰므로, 바뀐 것이 있을 때만 평소 10초·배틀 중 20초에 한 번까지 + 스테이지 끝·나갈 때 + 포인트 3점마다(2026-12-27) |
| `api.toast(msg)` | 사이트 아래 알림 |
| `api.theme()` | `'light'` \| `'dark'` |
| `api.isEmbedded()` | 지금 학습 화면 옆 게임창(`#studyGameSlot`) 안이면 `true`, 게임 화면이면 `false`. **부를 때마다의 값** — 저장해 두지 말 것 |

## 포인트 적립 (카드 채팅 담당 — 참고)
학습 모드: 카드를 평가(다시 보기/암기 완료)할 때 1점. 시험 모드: 채점 때 맞은 카드 2점·틀린 카드 1점. 한 번의 학습에서 카드마다 한 번. 포인트는 학습 자료와 함께 저장돼(`settings.points`) 로그인하면 기기끼리 합쳐진다(2026-12-23 문구 갱신).

## 아직 없는 것 (필요하면 요청)
카드 풀이 신호(정답/오답 이벤트), 오프라인용 게임 파일 미리 받기. (포인트는 이미 계정 동기화됨)

## 테스트
운영 호스트가 아니면 `window.__dcSetGames([{id,name,entry}])`로 게임 목록을 바꿔 볼 수 있다(entry는 절대 URL·data: URL도 됨). 예시는 `tests/browser/v2.spec.mjs`의 '학습 포인트: …' 테스트.
운영 호스트가 아니면 `window.__dcSetGameCloud({load,save})`로 `api.cloud`를 가짜로 바꿔 볼 수 있다(`null`이면 원래대로). 저장 코드는 `public/v2/game-cloud.mjs`, 서버 칸은 `users/<uid>/games/<id>`.
운영 호스트가 아니면 `window.__dcSetGameUser({email,isAdmin})`로 `api.user`를 바꿔 볼 수 있다(`null`이면 원래대로, 게임은 다시 mount).
