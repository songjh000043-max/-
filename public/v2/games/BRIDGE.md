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
  return { unmount(){}, pause(){}, resume(){} };   // 모두 선택
}
```
- `mount`는 게임 화면을 처음 열 때 한 번. 다른 메뉴로 가면 `pause`, 돌아오면 같은 DOM을 다시 붙이고 `resume`(다시 mount하지 않음).
- `unmount`: 게임 모드를 끌 때, 다른 게임을 고를 때, 계정이 바뀔 때.
- `mount`가 오류를 내면 "게임을 불러오지 못했어요"가 보인다(사이트는 멀쩡해야 한다).

## api (version 2)
| | |
|---|---|
| `api.version` | `2` |
| `api.game` | 이 게임의 id |
| `api.user` | `{ email, isAdmin }` — 인증된 관리자 계정 `songjh000043@gmail.com`만 `isAdmin: true`. 게스트는 `email: ''`. mount 때의 값(계정이 바뀌면 다시 mount) |
| `api.points.balance()` | 지금 포인트(정수) |
| `api.points.spend(n, why)` | n점 쓰기. 모자라면 아무것도 안 바뀌고 `false`, 됐으면 `true` |
| `api.points.onChange(cb)` | 포인트가 바뀔 때 `cb(balance)`. 해제 함수를 돌려줌 — unmount에서 부를 것 |
| `api.store.get()` / `.set(v)` | 이 게임·이 계정의 작은 JSON 한 덩어리(localStorage). 큰 데이터는 자기 IndexedDB(`dc-game-<id>`) |
| `api.store.key` | 그 저장 키 문자열(`dc-game:<id>:<계정>`) |
| `api.toast(msg)` | 사이트 아래 알림 |
| `api.theme()` | `'light'` \| `'dark'` |

## 포인트 적립 (카드 채팅 담당 — 참고)
학습 모드: 카드를 평가(다시 보기/암기 완료)할 때 1점. 시험 모드: 채점 때 맞은 카드 2점·틀린 카드 1점. 한 번의 학습에서 카드마다 한 번. 지금은 기기별 보관.

## 아직 없는 것 (필요하면 요청)
학습 화면 안에 게임 띄우기, 카드 풀이 신호(정답/오답 이벤트), 포인트·게임 데이터 계정 동기화, 오프라인용 게임 파일 미리 받기.

## 테스트
운영 호스트가 아니면 `window.__dcSetGames([{id,name,entry}])`로 게임 목록을 바꿔 볼 수 있다(entry는 절대 URL·data: URL도 됨). 예시는 `tests/browser/v2.spec.mjs`의 '학습 포인트: …' 테스트.
운영 호스트가 아니면 `window.__dcSetGameUser({email,isAdmin})`로 `api.user`를 바꿔 볼 수 있다(`null`이면 원래대로, 게임은 다시 mount).
