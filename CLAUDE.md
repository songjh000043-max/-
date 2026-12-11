# Daily Cards v2 — 작업 노트 (CLAUDE.md, 2026-12-10)

저장소 `songjh000043-max/-`(로컬 클론 `/home/claude/-`). 이 파일은 public/ 밖이라 배포되지 않음. `/home/claude/...`의 tools·preview는 세션 작업공간이라 없으면 다시 만들 것. 운영 `/v2/`. 의존성 없는 순수 ES 모듈 + Firebase(Auth/Firestore) + PWA.
사용자: **송재효**(의대생, 이름 '재효'. 준호는 동기 — 사용자 아님). 사용자 성향: 핸드오버 PDF 요약 → 둥글·생기·날렵, 클릭 최소, 관리화면 고밀도/학습화면 큰 글씨, 데이터 보존,
센스 있는 관련 디테일 추가 환영(보고 시 "추가로 넣은 것" 분리), 보류: 즐겨찾기 개편·빈칸 UI 최종안.

## 1. 배포 파이프라인 (시간의 대부분)
- `main` push → `.github/workflows/firebase-hosting-merge.yml` (2026-12-10 개편):
  verify(node --check + `npm test`) ∥ browser 4샤드(`--fully-parallel --workers=1 --retries=1 --shard=i/4`)
  → 모두 통과 시 build_and_deploy(Firestore rules는 변경 시에만 → Hosting live).
  concurrency는 deploy 잡에만: 테스트는 동시에, 배포는 순차·최신 대기본만 남음. `**.md`만 바뀐 커밋은 배포 안 함.
  (개편 전: 단일 잡 ~5.5분, 연속 push 시 줄 서서 ~11분)
- 테스트 실패 시 배포 안 됨(안전장치). 그래서 로컬에서 전체 브라우저 스위트(~4.5분)를 매번 돌릴 필요 없음.
- 확인: `gh run list --repo songjh000043-max/- --limit 2`, `gh run watch <id> --exit-status`.
- 커밋: `git -c user.name="Claude" -c user.email="noreply@anthropic.com" commit`, push는 `-c push.negotiate=true`.
- `package-lock.json`은 untracked(커밋 안 함). 운영 사이트는 샌드박스 셸에서는 접속 불가(프록시 403) → **사용자 크롬(Claude in Chrome)으로 확인** (10장).

## 2. 작업 방식 (사용자 지시: 최대한 빠르게, 기다리지 않기)
1. 시작: 요청을 체크리스트로 한 줄씩 보여주고 바로 시작(승인 대기·긴 계획 설명 없음). 순서: 쉬운 버그 → 화면 기능 → 기록·데이터(가장 조심, 마지막).
   항목이 끝날 때마다 SendUserMessage로 "✓ 3/8 …" 한 줄.
2. 고치기 전: 바꾸거나 없앨 data-action/data-mode/클래스/문구/함수를 쓰는 테스트를 `grep -n`으로 **전부** 찾아 한꺼번에 고치고, 그 테스트들만 돌림. 원인 코드를 찾은 뒤 고침(짐작으로 여러 곳 수정 금지).
   코드는 조금씩 여러 번 읽지 말고 필요한 범위를 한 번에 넓게 읽기.
3. 문법·모델: `find public/v2 -name '*.mjs' -not -path '*/vendor/*' -exec node --check {} \;` + `npm test`(1초).
4. 브라우저 테스트: 작업 중엔 관련 것만 `timeout 150 env PW_CHANNEL=chrome npx playwright test --reporter=line --timeout=40000 --max-failures=2 -g "키워드"`.
   **전체 스위트는 작업 중 돌리지 않음** — 맨 마지막 한 번(`--fully-parallel --workers=2`) 또는 CI(4샤드)에 맡김.
   1~2분 출력 없으면 끊고 테스트 하나만 돌려 원인부터. 실패하면 그 테스트의 기대값부터 읽기, 테스트를 지워서 통과시키지 않기.
   일괄 바꾸기 스크립트(python replace 등)가 한 번 실패하면 디버깅하지 말고 Edit로 직접 고치기.
   (Chrome은 /usr/bin/google-chrome. `npx playwright install`은 프록시로 막힘 → 반드시 PW_CHANNEL=chrome)
5. 화면 확인(레포 밖 하니스, ~10초): `PW_CHANNEL=chrome npx playwright test -c /home/claude/tools/pw.config.mjs -g 이름`
   (`/home/claude/tools/helpers.mjs`: open/newDeck/basic/mcq/cloze/commitAndStudy/shot/dark, `*.shot.mjs`, 결과 `/home/claude/shots/*.png`). 직접 보고 확인, 사용자에게 "테스트해 보세요" 떠넘기지 않기.
6. 한 커밋으로 묶어 push(sw.js 캐시 bump 포함) → 미리보기 갱신(8장) → **바로 답변**. CI·운영 확인(10장)은 다음 요청 시작 때 `gh run list`로, 실패면 그것부터 고침.
7. 끝낼 때: 항목별 ✓/✗, 못 한 것과 이유, 사용자가 확인할 것 한 줄. **보고·답변은 항상 한국어로**(사용자 요청).
8. "왜 오래 걸렸어?" 같은 질문은 3줄(원인/고친 것/앞으로). 표·스프레드시트 만들지 않기. 분 단위 시간 지어내지 않기.
9. 기록·데이터: 저장 형식/id 변경 금지(필요하면 먼저 질문). 기존 학습 기록이 덮이거나 리셋되는 경로가 없는지 확인.
10. 배운 규칙은 덧붙이지 말고 이 파일의 해당 부분을 현재 상태로 고쳐 쓰기.

## 3. 파일 지도 (public/v2)
| 파일 | 역할 / 자주 만지는 곳 |
|---|---|
| index.html | 셸: header(#menu,#brand,#globalSearch,#theme,#guide,#login), aside#sidebar(#nav,#syncStatus), main#main, dialog#modal(제목줄 .modal-heading 안 .modal-actions: [.modal-cancel(취소 문구가 따로 있을 때만)][#modalDiscard][#modalOK][X=.modal-close=취소], sticky; footer 없음; info:true면 OK 숨김), #modalBody, #toast |
| app.mjs (70KB, 허브) | `ctx` 전역 상태, IndexedDB(read/store), `mutate(fn,{render})`(구조복제→fn→M.validate→저장→draw), `route(r)`, `draw()`(route별 view 함수로 main.innerHTML 교체), `onAction`(data-action 디스패처, L227~), 설정 화면 `settings()`, 가이드 `guide()`, 워크숍 열기 `openWorkshop`, `bindMobileStudy`(학습 화면 **글씨 자동맞춤 fitText**, L428~), 이벤트 위임(click/change/input/paste/dblclick/keydown) |
| model.mjs | 순수 데이터 모델. 스키마 v2, `validate`, 폴더/덱 CRUD, `trashItems/restore/purge`, MCQ(`answerIndices,grade,choiceOrder`), 검색, 클로즈, 연결카드(`linkedEditPlan/applyLinkedEdits`), **JSON 가져오기 `parseImportJSON`**(별칭·정답번호/문자/원문자·코드펜스) |
| library-ui.mjs | 홈/덱 관리/검색/즐겨찾기/휴지통 view, 덱 타일 버튼(같은 크기 2개, 진행 바가 넓음) [▶ 학습(continue, 옆 small=아직 체크 안 한 장수만; 0장이면 '✓ 학습 완료'·disabled(.study-done) — 다시 하려면 학습 초기화/오답 복습, 2026-12-11)][오답 복습(missed, 0장이면 장수 숨김)] (처음부터 버튼은 사용자 요청으로 없음). **학습 완료 화면**(덱 세션, 2026-12-11): [오답 복습 · n장](study-deck-missed = 덱 전체 오답, startDeckStudy 'missed') [오답 AI용 복사(이번 세션)] [초기화 후 재학습](study-reset-restart: 확인창 → M.resetDeck → startDeckStudy continue, 되돌리기 토스트) [홈으로] — '처음부터 다시 보기'·'이번 오답 다시 학습'은 즐겨찾기 세션(덱 없음)에만, 진행률 바는 파랑·빨강에만 %(아무것도 안 했으면 0%), 제목 옆 `.deck-total` = (암기완료+오답)/전체 — 바와 같은 값(세션 위치는 ▶ 학습 버튼 small에만), `esc, icon(이름), ib(icon button), star, progressBar, counts, mediaImg` |
| workshop.mjs | **덱 편집은 "워크숍"(작업본)에서** → `commitWorkshop` 때 실제 반영. 나갈 때 "변경사항을 저장할까요? 저장/저장 안 함"(app.mjs leaveWorkshop; 저장=work-commit, 임시저장은 자동). 카드 수정(edit-card)은 study.mjs `quickCardForm` 모달(가림막 카드만 전체 에디터). 덱 편집의 '학습 설정'은 한 줄 `compactSwitches`(왼쪽 정렬)(랜덤 순서·선지 섞기 스위치 칩 + 채점 개별/일괄 세그먼트, 설명은 title; 2026-12-11 '한 줄에'). 덱 학습설정 PREFS(random, gradingMode, shuffleChoices; **새 덱 기본값 = model `NEW_DECK_STUDY`: 개별·선지섞기 끔·랜덤 끔**(설정 없는 덱의 기본값도 개별), createDeck/makeWorkshop에서 명시 저장, 기존 덱은 자기 설정 유지. **덱 편집 작성본은 그 안에서 바꾼 학습 설정 키(`d.prefsTouched`, `touchWorkshopPref`)만 소유** — 나머지는 `syncWorkshopPrefs`가 열 때·저장할 때 실제 덱 값으로 맞춤, 충돌 검사(`contentOf`)·변경 감지에서 studySettings·star 제외(2026-12-11 버그: 옛 작성본의 일괄이 저장 때 개별 덱을 덮어씀). **기존 덱도 한 번 개별로**(2026-12-11 사용자 '개별이 기본으로 선택돼 있어야'): `normalizeLibrary`가 settings.gradingIndividual 없으면 모든 덱 gradingMode=individual 후 플래그(M.empty에 포함, account 로그인 때 `gradingIndividualPending`이면 저장·동기화) — 그 뒤 일괄로 바꾼 덱은 유지. (그 전에 있던 '일괄로 바꾸기' 마이그레이션 gradingDefaultOff는 제거됨), 개별(왼쪽)/일괄(오른쪽) 슬라이딩 thumb(.grading-segment::before, radio라 누른 쪽만 선택). **일괄(gradingMode=batch)=세션 끝에 한꺼번에 채점**: 학습 중 객관식은 선택만 기억(study-choice가 채점 안 함, dock 가운데 '다음 문제 →' .study-batch-next = 정답 보기 단축키), 마지막 카드 지나면 study `gradeBatch`가 attempts 선택으로 채점→ratings/events 기록, `batchReviewView`(정오 요약 표 + 문제|정답·해설 나열, 표 행 클릭=해당 문제로 스크롤) → '결과 보기'(study-batch-done) → 학습 완료 화면. **일괄/개별은 원래 방식 그대로 유지**(2026-12-11 사용자: 오후에 단답·다중을 바꿔 봤지만 '채점 안 됨'은 덱이 일괄이라서였음 → 원래대로): 일괄=모든 객관식 세션 끝 채점, 개별=바로 채점(다중정답은 고를 때마다 맞음/틀림). **학습 화면의 채점 스위치는 없앰**(2026-12-11 사용자): 개별=누르면 바로 채점·해설, 다중정답은 개수를 다 고른 순간 채점(고를 때마다 맞음/틀림 표시 없음, study `individual=false`). 일괄은 덱 편집 설정으로만. gradeBatch는 이번 세션에서 안 본 이미 체크된 카드(▶ 학습이 앞으로 모은 것)는 결과표에서 뺌. 브라우저 테스트 `make(page,'deck',…)`는 즉시 채점을 켜서 만듦(기본값 확인은 `{grading:null}`). 자동이동 스위치는 autoCorrectQuiz(객관식/주관식 정답 시)만(이미 정답 맞힌 상태에서 켜면 바로 다음 카드, 2026-12-12) — **'암기 완료 시 자동 이동'은 설정이 아니라 항상 동작**(AUTO_MOVE에서 뺌, autoAdvanceFor('memorized')=true; 2026-12-11). 채점 결과로 생긴 rating은 dock의 다시 보기/암기 완료를 선택 표시하지 않음(ratingTrigger==='memorized'일 때만 primary) |
| editor.mjs | **덱 편집 파일 첨부(JSON/CSV/TSV)는 검토 없이 바로 덱에 들어감**(2026-12-11 사용자 '바로 업로드': app openAttachment가 `importData(w,text,{show:false})` → `bulkAction(w,{action:'bulk-save',direct:true})`(확인창 없이 저장, 장수 반환) → '카드 n장을 넣었어요' 토스트·다음 첨부 열기; 만들 수 없는 카드가 있으면 그때만 검토 화면). PDF는 문항 파싱 검토 화면 그대로. 카드 1장 에디터(`editorView`, #frontEditor/#backEditor contenteditable·서식 툴바 없음, #choices, #correctChoice, #explanation, #cardNote), 인라인 일괄작성 `bulkView`(data-field=…), 데이터 가져오기 `importData` |
| shelf.mjs | 워크숍 좌우 분할 "다른 덱에서 가져오기"(목록은 `.shelf-zone-mine` '내 드라이브' / `.shelf-zone-shared` '공유 드라이브'(하늘색) 칸으로 나눔, 공유가 없으면 칸 없이; '이동' 모드라도 공유 카드는 `stageTransfer`가 복사), 드래그, undo/redo 히스토리, 선택모드 줄 클릭=토글, 체크박스 끌어서 연속 선택(`LISTS.target`/`LISTS.source` 둘 다, 가장자리 자동 스크롤), 보관함 카드 #번호(덱 내 순서) |
| study.mjs | 학습 세션(`ctx.session`: ids,i,attempts,results…), `studyView`(문제/선지/정답/해설/하단 dock), `studyAction`(study-*/cloze-*), 빠른 수정 `quickEdit`(`quickCardForm` 맨 위 "카드 유형" 선택: basic·mcq·cloze·text·image 사이 전환, 가림막은 고정. 플래시→객관식은 뒷면이 선지 1·정답 1로, 객관식→다른 유형은 정답 글자가 뒷면으로; MCQ를 떠나도 options/정답은 카드에 남겨 되돌리면 복원), 단축키 `studyKey`, 자동이동 `scheduleAuto`(지연 0), 학습 상단 스위치 `inlineAutoSwitches`(정답 시 자동 이동 + 덱 세션이면 `{deck}`: **랜덤 순서·선지 섞기**(2026-12-11, 덱 studySettings를 바로 바꿈): 랜덤=지금 카드는 그대로, s.ids의 다음 카드부터 섞기/덱 순서로; 지금 카드를 안 풀고 나가면 `s.randomToggleCard`로 표시 → startDeckStudy 이어서 학습 때 learnedFirst 뒤 그 카드부터 다시 섞음(맨 앞엔 안 오게). 선지 섞기=지금 문제와 이번 세션 attempts의 choices를 바로 choiceOrder로 바꾸고 선지가 새 자리로 미끄러짐. 모바일은 3칸 grid·짧은 이름), 선지마다 복사 버튼(`.choice-copy` span role=button, study-copy-choice: 채점 안 함·clipboard 실패 시 execCommand), 다중정답 선택 수 `.mcq-count`("선택/정답" 숫자만, 하단 dock '정답 보기' 버튼 안 — 떠다니는 sticky는 사용자가 싫어함), 사진 MCQ: 채점 전=사진 좌/선지 우(.photo-mcq), 채점 후=선지 좌/해설 우(has-side-answer.photo-folded)+사진은 선지 위 `<details class=photo-fold>`(기본 접힘, s.photoOpen 세션 유지·저장 제외, fitText는 접은 상태로 측정), 카드 내 스크롤은 draw()가 같은 카드일 때 보존, 학습 중 삭제(확인창), 랩수치 `labPanel`(card.labs 필드를 입력 그대로 pre-wrap), 빠른 수정 사진 편집, 카드 이동 패널 `jumpPanel`/`bindStudyPanel`(상단 위치 버튼, 검색, s.jumpOpen은 세션 저장 제외; '↩ 학습하던 곳으로'=s.furthest(순서대로 진행한 가장 먼 위치, 패널 점프로는 안 바뀜) 버튼·목록 표시) |
| table-text.mjs | 해설 표(마크다운 파이프/TSV) 렌더 `explanationHtml`, 엑셀 붙여넣기 변환, "표" 버튼 |
| shortcuts.mjs | 단축키 목록/바인딩(나중에 추가된 edit/remove는 빈 키 자동 배정) |
| pdf.mjs | PDF.js로 문족 PDF → 카드(페이지쌍 이미지, 문항 파싱) |
| account.mjs / remote.mjs / storage.mjs | Firebase 로그인, Firestore 청크 동기화(manifest+chunks, history 저장본), 충돌 처리. 일시적 연결 끊김('client is offline'·unavailable, 아이폰이 잠자기/탭 복귀 후 흔함)은 실패로 보이지 않게 `retrySoon`이 3·8·20·45초 뒤 자동 재시도, 2번째부터 Firestore disableNetwork→enableNetwork로 연결 재시작(2026-12-11, 사용자 요청). **접속 때 동기화**(2026-12-11 사용자): switchUser가 setAccount(=부트 화면 끝) 전에 기기 기록이 dirty가 아니면 head 확인(8초)·더 새 서버본이면 read(20초)해서 그걸로 시작(부트 문구 `bootNote`), 시간 초과/오프라인/dirty면 기존 흐름(run). **충돌은 자동 합치기**(2026-12-11 사용자 '충돌 일어나서 불러오기 떠'): dirty 저장이 SYNC_CONFLICT면 `mergeUp`(서버본 read + 공통 기준=`readHistory(record.base.revision)` + `M.mergeStates(base,local,server)` → normalize·validate → 백업 `{key}:merge-backup`(최신 1개) → write, 경합이면 3번까지) → 성공 시 record 교체·`hooks.adoptState`(화면 유지, 학습 세션은 남은 카드로 계속); 기준본 없음/검증 실패만 예전 충돌 창. 부트 때 dirty+서버 앞섬이면 부트 화면에서 합침(30초). `M.mergeStates`: id 목록(folders/decks/cards/trash)은 3-way(이쪽 변경만 적용, 양쪽 수정은 필드별, 삭제는 상대가 안 고쳤을 때만, 순서는 이쪽 재정렬 우선·새 항목은 이웃 뒤), events 합집합(이쪽 삭제=초기화 반영), ratings 키별(둘 다 바꿨으면 최신 event), media 합집합, settings 키별·sessions 덱별(둘 다면 이쪽), 덱 없어진 카드는 덱 되살림. 저장 debounce 4초, 앱 숨김(visibilitychange hidden/pagehide) 0.35초 뒤 즉시 push, 복귀 시 0.25초 뒤 확인(30초+ 떠나 있었으면 Firestore 연결 재시작). 서버가 더 새것인데 화면을 못 바꾸는 상황(학습 중·방금 터치)은 `ctx.canAdoptRemote`면 `adoptState`로 조용히 반영(덱 편집·에디터·대화상자·끌기 중엔 대기). 사이드바 버튼 = '클라우드에 저장'(push) / '이전 기록 불러오기'(pull = 이력 선택), 두 줄·SVG 아이콘(controls가 innerHTML). **요청 없으면 건드리지 말 것.** 미리보기 호스트는 인증 끔(`개발 미리보기 · 기기 내 저장`) |
| (study 추가) | 다중정답 선택 수 `.mcq-count` pill('선택 n/m', 다 고르면 초록)은 항상 선지 바로 위(사진 문제도 선지 열 안), 오른쪽 정렬·sticky(스크롤해도 보임). 선지를 누르면 그 선지가 화면에서 제자리에 있게(2026-12-11 사용자: 다중 선택도 스크롤 안 움직이게): studyAction이 누르기 전 위치(`choiceTop`, transform 뺀 `layoutTop`)를 기억 → draw 후 `holdChoice`가 ~0.9초 동안 매 프레임 `keepChoiceAt`(가까운 스크롤 영역부터 scrollTop 보정, 사용자가 휠/터치/키 누르면 중단). playReveal은 카드 내용(문제 열·사진 열 — 해설 칸 `.answer` 스크롤은 제외, 긴 해설 때문에 항상 툭 바뀌었음 2026-12-11)이 넘치거나 스크롤된 상태(`overflowing`, 스냅샷 `f.overflow` 포함)면 모바일과 같은 차분 모드(페이드만) — FLIP·`.flipping`(overflow visible)·문제 열 폭 애니메이션은 선지가 카드 밖으로 삐져나오고 겹치고 스크롤을 0으로 만들었음, app fitText는 측정 전후 scrollTop·scrollY를 되돌림. draw()는 같은 카드를 다시 그릴 때 이전 `.question` 인라인 style(--study-fit-font 등)을 새 요소에 바로 옮김 — 안 하면 fitText 전 한 프레임이 기본 글씨로 그려져 다중 선택 때마다 55px 버벅임. 테스트는 Playwright click이 가려진 선지를 스크롤해 버리므로 `evaluate(e=>e.click())`로. 객관식 채점 애니메이션: 문제 열(.study-question-body) 폭이 먼저 부드럽게 줄고(안의 글·선지는 자연히 다시 흐름) 그 뒤 해설이 옆에서 들어옴(사진 문제는 선지 이동 FLIP). 발문 사진도 클릭/`.stem-zoom`(사진 모서리, `.stem-photo` 래퍼)으로 `openImageViewer`. 뷰어 버튼은 SVG 아이콘(글리프 ‹›× 쓰지 말 것: 원 중앙에서 어긋남). 뷰어 확대=휠/트랙패드 핀치(커서 기준, ctrl+wheel)·터치 핀치·드래그 이동·더블클릭 초기화·+/-/0 키, 사진 밖 어두운 곳 클릭=닫기(드래그 직후 클릭은 무시), transform 방식(img 절대배치). 플래시(basic) 정답 공개=뒷면 대신 문제(`.flash-q`, 글씨 0.62배·흐리게) 아래 `.flash-answer`(정답 칸, 답은 `.prompt.flash-a` — 테스트가 `.prompt`=답으로 확인). 플래시 해설(card.explanation)은 같은 정답 칸 안 답 아래 `.flash-exp` 작은 글씨(짧으면 가운데·길면 왼쪽, 2026-12-12 '정답 크게 해설 작게, 칸 나누지 말고'), 입력은 따로: 카드 직접 작성(bulkView)의 해설 칸 `.bulk-explanation`은 모든 유형에 보임·덱 편집기/빠른 수정 '해설 (선택)'. 공개/채점 애니메이션 `revealSnapshot`→`playReveal`(객관식 채점 때 선지는 `morphChoice`: 빈 상자(.choice-morph-box)가 옛 크기→새 크기로 미끄러지고 글자는 크로스페이드 — 열 폭 애니메이션은 글자가 프레임마다 다시 줄바꿈돼 덜컹거렸음; playReveal은 먼저 `q._fitText()`(app이 붙임)로 새 레이아웃 글씨를 맞춘 뒤 calm 여부 판단 — 안 하면 keptFit의 큰 글씨 때문에 넘친다고 오판해 항상 차분 모드였음(2026-12-11). FLIP: 문제 축소 이동(플래시는 옛 문제 유령과 크로스페이드), 선지 위치·폭 이동, 머리줄·메모·랩·사진 등 `REVEAL_PARTS`도 이동, 사라지는 것은 `inertGhost` 복제(액션·id·테스트가 찾는 클래스 제거)로 제자리 페이드·사진은 '사진' 접기 줄로 줄어듦, 진행 중 `.flipping`으로 열 overflow visible(학습 main은 overflow-x:clip), 해설/정답/피드백 페이드 인; draw 후 rAF 1번 — fitText rAF 다음, 같은 프레임이라 깜빡임 없음. fitText는 측정 중 `.fit-measuring`으로 transform 무시). 플래시도 항상 study-fit: 사진 크기 `--fit-img-h`를 fitText가 찾음(문제+사진+정답+해설이 스크롤 없이), 정답 글씨=fit×0.9(최대 32px), 문제=fit×0.74(최대 27px), 해설 14.5~16.5px, 정답 칸은 넓은 여백·최소 380px·문제와 간격 4.5vh(2026-12-12 '박스 더 크게, 더 아래로, 문항 조금 더 크게'). 공개된 플래시 자식은 flex-shrink:0(눌리면 fitText 오판). 빈칸 열기/닫기 `blankSnapshot`→`playBlanks`(draw 다음 rAF — fitText 뒤; 빈칸 폭을 이전→새 폭으로, 글자 페이드, 줄보다 길면 생략; 글 덩어리는 해설이 생기며 올라가는 만큼 FLIP으로 미끄러지고, 해설·피드백은 아래에서 페이드 인; 애니 끝에 빈칸이 inline으로 돌아가며 줄바꿈이 바뀌면 그만큼 한 번 더 짧게 미끄러짐). 자동이동: 채점 결과 화면을 그리지 않고 같은 액션에서 바로 study-next + 슬라이드 인(studyAction 끝). '↺ 다시 풀기'(study-retry-card, dock 버튼 중 하나; 객관식·플래시·주관식, 답 본 상태에서 정답 보기 단축키=다시 풀기, 되돌릴 때도 playReveal 역방향 애니메이션). 플래시/빈칸 글자는 모든 줄 가운데 정렬(text-align:center, text-wrap:balance — 2026-12-11: 줄 왼쪽정렬은 줄바꿈되면 왼쪽으로 쏠려 보였음), 가린 빈칸은 점 없이 빈 칸(\u200b). 뷰어: 돋보기 커서 없음, 사진 클릭=부드럽게 2.5배(.iv-smooth transition)·다시 클릭=원래대로 — 클릭 판정은 e.target이 아니라 포인터가 사진 rect 안인지(`onImg`): 사진을 누르면 stage가 pointer capture해서 click이 stage로 가 컴퓨터에서 확대 후 클릭하면 뷰어가 닫혔음(2026-12-11). 선지 사진 돋보기 `.choice-zoom`→ `openImageViewer`(전체화면, ←/→, 사진 클릭=2배, Esc). 선지 복사/돋보기 커서는 pointer(copy 커서 싫어함). 공유 카드는 '· 공유' 태그·수정/삭제 없음. 삭제 시 연결 카드 묻기: `M.linkedDeletePlan`+`chooseLinkedDecks(...,{mode:'delete'})`(학습 중 삭제·덱 편집 저장 시 지운 카드) |
| tooltips.mjs | 마우스 올리면 뜨는 설명(native title). pointerover 때 title 없는 버튼에 ACTION/PREF/MODE 표 또는 aria-label로 채움, 학습 dock 버튼은 '· 단축키 X' 덧붙임. 새 버튼 설명은 여기 표에 추가 |
| shared.mjs | **공유 드라이브** 서버 입출력 `makeShared(api,fs,user)`: Firestore `shared/drive`(+`/chunks`)에 사용자 저장과 같은 청크 형식. 읽기=로그인한 누구나, 쓰기=관리자(M.SHARED_ADMIN, firestore.rules `sharedAdmin()`가 email+email_verified로 강제). account.mjs가 로그인 후 `ctx.sharedDrive` 설정·`hooks.sharedReady`→app `loadShared()` |
| drag.mjs | 홈 정렬 드래그 |
| drag-select.mjs | 꾹 눌러 끌어서 다중 선택(홈·즐겨찾기·검색 data-select, 휴지통, 임시저장, PDF 검토, 중복 검토, 연결 덱 모달). 끝나면 바뀐 체크박스마다 change 이벤트를 보내 기존 핸들러가 처리. 덱 카드 목록·보관함은 shelf.mjs 자체 구현 |
| sw.js | 캐시 `dc2-release-NN-…`, APP 목록. mjs/css는 network-first. **새 모듈 추가 시 APP에 넣고 CACHE 이름 bump** |
| style.css (860줄) | 패치가 층층이 쌓인 구조: 뒤쪽 규칙이 앞을 덮음. L333~ "playful design system" 토큰(--lime/--sky/--coral/--sun/--button-edge, 다크 L344~). 학습 화면: L575~614(dock/분할), L782~810(학습 글씨·fit), 끝부분에 MCQ 선지/표/삭제 스타일(내가 추가). 모바일 기준 850px/600px/480px/360px |

## 4. 데이터 구조 (state, schema 2)
색상: `color`는 hex 또는 `'none'`(=`M.NO_COLOR` 색상 없음 — 2026-12-12부터 새 폴더/덱/묶기 기본값, 팔레트 맨 앞 사선 칸; 표시는 `M.colorCss`(덱 테두리 var(--line), 폴더 그림 회색), #pickColor는 color input이라 선택 상태를 `data-none`으로 들고 `pickedColor()`로 읽음, `choosePalette`). 기존 색은 그대로.
`{folders[{id,name,parentId,color,star}], decks[{id,name,folderId,color,description,studySettings}], cards[], ratings{cardId:'seen'|'known'|'missed'}, events[], trash[{id,deletedAt,folders,decks,cards(+index),ratings,events}], media{sha256:{data:dataURL}}, settings{sort,layout,theme,shortcuts,sessions{deckId:세션},autoCorrectQuiz,autoCorrectCard,copyBaselines}}`
카드: `id,deckId,type(basic|image|mcq|text|cloze|occlusion),front,back,frontHtml,backHtml,frontMedia[],backMedia[],originalMedia[],options[],correctIndex,correctIndices[],note,explanation,source(str|{file,page,question}),accepted[],star,masks,annotations,linkedRoot,origin`, 선택 `optionNotes['…','',…]`(MCQ 선지별 해설, options와 같은 순서·빈 칸=없음; 2026-12-11 추가 — 답을 보면(s.submitted) 각 선지 `.choice-text` 안 `.choice-note` 작은 글씨, 전체 해설은 옆 그대로. `M.optionNotesFor(c,n)`(정규화, 전부 비면 null). 빠른 수정 '선지별 해설' 칸(`.quick-onote` 선지 줄마다), 덱 편집기 `#choiceNotes`(한 줄에 하나), materialize·draftContent·linked edit(options 그룹)·검색·JSON 내보내기/가져오기(optionNotes, 별칭 optionExplanations·choiceExplanations·optionComments·choiceNotes, options:[{text,explanation|note|why}])·AI용 복사(→ 줄)·일괄 결과·휴지통 상세), 선택 `optionMedia[[ref…]…]`(MCQ 선지별 사진, options와 같은 순서; 2026-12-11 추가 — model `cardRefs`가 정리/검증/복사/연결수정에 포함, JSON 가져오기 optionMedia·optionImages·choiceImages 또는 options:[{text,image}] 객체(글자 없으면 '사진 N'), 모든 선지가 사진이면 학습에서 `.choice-photo-grid` 격자, 빠른 수정 '선지 사진' 줄마다 추가, 학습 선지 안에 표시. 선지 사진 크기 `--choice-img-h`: fitText가 발문 글씨는 유지한 채 스크롤 없이 들어가는 가장 큰 높이(84~480px)를 찾음, 발문을 17px로 줄이면 사진이 25%↑ 커질 때만 줄임, 84px로도 안 되면 글씨 축소(최소 14px) 후 스크롤. 늦게 로드된 사진은 load 캡처로 재측정. 사진 옆 선지 글자가 번호뿐(①, 1, A, '사진 N' — `M.choiceMarkerOnly`)이면 숨김. JSON은 optionImages만 있어도 선지 생성, 빈 글자+사진은 '사진 N'. 빠른 수정 '+ 사진 선지 추가'(글자 없이 사진만)). 사진 문제+사진 선지면 선지 쪽이 넓은 열.
- MCQ의 `back`은 해설 역할(정답 아님). 클로즈는 `{{정답}}`. **화면 문구에 '앞면/뒷면' 쓰지 않음**(2026-12-12 사용자): front=문제, back=정답(빈칸 카드의 back='정답 보충'), 사진도 '문제 사진/정답 사진'.
- **▶ 학습(continue) 순서**(2026-12-11 사용자, 2번째 요청으로 바뀜): **덱 순서 그대로(카드 번호 유지)**, 첫 미체크 카드(ratings known/missed 아님)에서 시작, `nextIndex`가 다음/건너뛰기 때 이미 체크된 카드를 건너뜀(이전/칸 클릭은 그대로). 이어서 학습 `learnedFirst`도 비랜덤 continue면 s.ids=덱 순서·s.i=첫 미체크. **랜덤이면** 예전 방식(체크된 카드 앞 + 나머지 섞음) + 진행 칸 숨김(위치 버튼은 머리줄로). 학습 완료 화면에 미체크 카드가 남았으면 맨 위 '▶ 학습하기 · n장'(study-deck-continue, 이때 초기화 버튼은 primary 아님).  다 체크됐으면 전체를 처음부터. 진행 바·칸 색은 `cardStatus`(세션 결과, 없으면 이전 rating known/missed — **모든 세션**: 2026-12-11 사용자 실데이터에서 '12. 박영년' 저장 세션이 mode='missed'(18장)라 ▶ 학습으로 이어서 들어가면 전부 회색으로 보였음).
- **AI 도우미**(2026-12-12 사용자 '다른 사람도 쓰되 돈은 안 나가게'): API·서버 없음. 설정 'AI 도우미' 세그먼트 `settings.aiTarget`(chatgpt 기본·claude·gemini·copy, study `AI_TARGETS/aiTarget/aiName/askLabel`). 카드 머리줄 ✦ `study-ask-ai`·공유 대화상자 첫 항목 'ask'·학습 완료/일괄 결과 '오답 n장 ○○에게 묻기'(action 이름은 study-copy-missed 그대로) → `askAI(ctx,text)`: 클릭 안에서 **동기로** execCommand 복사 + `window.open`(ChatGPT `chatgpt.com/?q=`, Claude `claude.ai/new?q=`, Gemini는 주소로 못 넘겨 `gemini.google.com/app`+붙여넣기 안내; 인코딩 6000자 넘으면 홈만 열고 붙여넣기) — 팝업 차단 때문에 studyAction 맨 앞에서 처리(앞에 await 두지 말 것). 프롬프트 `aiCardPrompt`/`aiMissedPrompt`(cardForAI 앞에 요청 문장). 폰 카드 머리줄은 아이콘 40px·nowrap(5개가 한 줄).
- **카드 머리줄 고정**(2026-12-12 사용자, 두 번 요청): `.study-card-head`(유형·✦·공유·즐겨찾기·수정·삭제)와 `.mcq-count`는 **CSS sticky가 아니라 JS 핀** — 문제 열/카드가 overflow auto|hidden이라 실제로 스크롤하지 않아도 sticky를 가둬서(페이지가 스크롤되면 안 따라옴) 실패했음. study `bindCardHead`→`pinTick`: 보이는 윗선=max(앱 헤더 아래, head의 모든 overflow 조상 top), 자기 자리보다 아래면 translateY(부모 아래 끝까지만), `.stuck` 그림자; scroll(capture)·resize·draw 후 45프레임 추적. head는 margin-top 0(음수면 쉴 때도 2px 핀됨). 테스트 'card head row follows the scroll after grading'(5가지 크기).
- **새 폴더·새 덱 버튼(#newFolder/#newDeck, `.mobile-create.direct-create.toolbar-create`)은 홈/폴더 도구 줄 안에 항상**(2026-12-12 사용자 '애초에 여기 위치에, 스크롤 때 움직이지 말고' — 제목 옆에서 옮김, 도구 줄이 sticky라 같이 붙음; 폰(≤600)은 아이콘만·정렬은 '이름순/최신순'만). **점선 추가 칸** `.add-tile`(data-action=empty-create): 박스형은 폴더 격자/덱 격자의 마지막 칸, 목록형은 각 목록 아래 얇은 줄(`.add-row`), 빈 목록형 덱 상자는 `.is-empty`로 숨김(빈 흰 상자가 '희미한 사각형'으로 보였음). 공유 드라이브·선택 모드에선 없음. (옛 `.empty-create`·`sticky-create`는 없앰/미사용)
- **학습 화면 배열**(2026-12-12 사용자): ‹ › (study-prev / study-skip·study-next, `.study-arrow .nav-arrow`, 단축키 칩은 화살표 아래)는 **카드 양옆** — `.study-stage`(grid: 화살표|카드|화살표)가 `.question`을 감쌈 → 선택자는 `.active-study>.study-stage>.question`(옛 `.active-study>.question` 쓰지 말 것), 고정 높이 레이아웃에서 flex:1은 stage가 받음. 데스크톱 화살표 칸은 56px 한 줄 기둥(위 chevron 64px, 아래 단축키 칩 가운데·긴 키 이름은 말줄임 — 'Shift'가 삐져나왔음 2026-12-12), 다시 보기/암기 완료의 `.rate-go`도 같은 chevron(22px). 폰은 26px 얇은 화살표. 아래 dock(`.study-middle`, --n칸)은 답 전 '정답 보기'만 → 답 후 [↺ 다시 풀기(study-retry-card, .rate-retry, 단축키=정답 보기 키)][✕ 다시 보기 →][✓ 암기 완료 →](`.dock-item[data-dock=retry|missed|known]`, 빈칸 카드는 다시 풀기 없음). 순서는 옆으로 끌어서 바꿈(`bindDockDrag`, 8px 넘게 가로로 움직이면 드래그·클릭 무시, `settings.dockOrder`에 저장, 기본 retry,missed,known — `dockOrder()`가 정규화). 다시 보기/암기 완료는 기록 후 바로 다음 카드(studyAction 끝 자동이동 조건이 known 또는 memorized missed). 퀴즈 채점으로 생긴 rating은 그대로 머묾(› = 그 기록으로 다음).
- **학습 상단 게이지는 항상 덱 전체**(2026-12-12 사용자 '무슨 학습을 누르든'): studyView `gauge`=덱 세션이면 그 덱 모든 카드(오답 복습·이어서 모두), 즐겨찾기 세션(덱 없음)은 s.ids. 진행 칸(cardStrip)은 세션 카드 그대로. 단축키 칩은 4글자 이상이면 `.key-long`(9px, 화살표 칸은 8.5px) — 'Space'가 '…'로 잘렸음.
- **덱 편집에서 카드 직접 작성/다른 덱에서 가져오기/파일 첨부를 열면 그 패널로 스크롤**(app `revealWorkPanel`: 고정 막대 높이 빼고 부드럽게; 테스트에서 위치 재기 전 scrollIntoView 필요).
- 진행 칸 줄 `.strip-row` = [cardStrip][위치 버튼 '9 / 22'(study-jump-open)]. 누르면 칸들이 카드 목록 패널의 줄로 펼쳐져 날아감(`unfoldStrip`: `.strip-ghost` 고정 요소가 칸 rect→줄 rect로 left/top/width/height 애니, 안 보이는 줄은 목록 위/아래 끝으로; 패널은 옆(폰은 아래)에서 들어옴), 닫으면 반대로 접힘(`foldStrip` 후 draw). 액션은 애니를 await하지 않음(앱이 진행 중 액션 동안 탭을 무시하므로) — 닫는 중만 module `jumpMoving`으로 막음.
- 학습 진행 칸 `cardStrip`(진행 바 아래 `.card-strip`, 카드마다 `.cs-cell` 버튼 data-action=study-strip=study-jump와 같은 처리): 파랑/빨강/회색, 지금 카드 테두리, 폭=(100%-gap)/n·최소 5px(넘치면 여러 줄)·최대 없음(줄 끝까지 꽉 채움, 2026-12-12), 칸이 17px 이하면 container query로 번호 숨김, 40장 넘으면 .dense(gap 1px).
- 박스형 덱 타일(`.deckgrid:not(.library-list)`): 제목 그룹이 첫 줄 전체(2줄까지), 그 바로 아래 설명(2026-12-11: `.tilehead{display:contents}`로 조각들이 .deck-intro flex 줄에 합류, 설명 order 1·아이콘 order 2), ☆·수정·내보내기·초기화·삭제 아이콘은 그 다음 줄 오른쪽(32px) — 제목이 거의 안 보인다는 요청(2026-12-11).
- 덱 설명: 엔터 그대로(pre-wrap), 최대 2줄 뒤 '…'(line-clamp), 목록형은 1줄 — 덱 하나라도 2줄이 필요하면 목록 전체 `.desc-two`(모든 행 2줄 자리, app `descLines`로 측정), 잘리면 hover 드롭다운(박스형도). 편집 중(.description-input)은 전체 표시.
- 학습 세션은 `random` 플래그를 가짐: 이어서 학습할 때 덱의 랜덤 설정과 다르면 아직 안 본 카드(현재 포함)만 섞거나 덱 순서로 되돌림(startDeckStudy).
- 카드 검색(홈 검색·다른 덱에서 가져오기)은 `M.cardSearchText`(문제·답·선지·인정답·해설·메모/설명·랩·출처 객체 값 전부)로. 덱 검색은 이름+설명.
- 휴지통 카드 기록 `trash[].cards[]={item,index,after,pos}`: pos=덱 안 1-based 순서(휴지통 표시용 `M.trashOrigins`: '덱 · N번째 카드', 옛 항목은 '약'), after=삭제 때 같은 덱에서 바로 앞 카드 id(''=맨 앞, 2026-12-11 추가·옛 항목은 없음 → index로). `M.restore`는 after 뒤에 끼우고, 그 덱의 저장된 학습 세션(settings.sessions)에도 같은 자리로 되돌림(학습 중 삭제가 세션에서 빼므로 — 안 하면 복구해도 '이어서 학습'에 안 보여 사라진 것처럼 보임).
- 변경은 항상 `ctx.mutate(state=>…)`(검증·저장·동기화 포함). 학습 세션은 `persist()`로 settings.sessions에 저장.

## 4b. 공유 드라이브 (2026-12-11)
- 각 사용자 상태 안에 **읽기 전용 미러**: 폴더/덱 `shared:true`, 카드는 공유 덱 소속. `M.applySharedMirror`가 서버본으로 교체하면서 개인 데이터(ratings·sessions·카드/폴더 star·덱 studySettings)는 같은 id로 유지. settings.sharedRevision으로 중복 적용 방지.
- `mutate`는 `M.sharedChanged(before,after)`면 거절(SHARED_LOCKED) — **단 관리자(ctx.sharedDrive.isAdmin)는 허용**하고 커밋 뒤 `pushShared()`가 서버 최신본을 읽어 `M.mirrorToShared`(미러→공유 상태, 개인 필드 제외·sourceId는 서버 것 유지)로 덮어 씀(한 번에 하나, 대기 중이면 합침; 대기 중엔 loadShared 건너뜀 — 편집이 서버 옛것으로 되돌아가지 않게). 관리자 UI: 공유 덱 타일에 '덱 편집'·제목/설명 바로 수정, 학습 화면 카드 수정/삭제, 덱 편집 폴더 목록은 공유 폴더만(2026-12-11 사용자 '공유 드라이브를 직접 수정'). 미러 갱신·백업 복원만 `{allowShared:true}`. 개인 필드(star, studySettings)만 허용. 테스트용 `window.__dcUseSharedDrive(fakeDrive)`(운영 호스트 외에서만).
- 홈 루트 = 위 `.shared-section`(공유 드라이브) + 아래 '내 드라이브'(툴바 왼쪽 `.drive-title`), 탭 없음. 폴더 안에서는 그 폴더의 드라이브만(`ctx.drive`는 현재 폴더로 결정). 공유 타일: 복사(share-copy → `M.copySharedToMine`, 새 id·연결 없음·학습기록 없음)·별표·내 학습 초기화만. 관리자: 내 드라이브 선택바 '공유 드라이브에 올리기'(share-publish → `M.publishToShared`, sourceId로 같은 원본은 같은 공유 id 유지 → 사용자 기록 보존), 공유 타일 '내리기'(share-remove).
- 연결 카드: `linkedGraph`가 origin·linkedRoot·**sourceId**(공유 카드↔관리자 원본) 모두로 연결 — 미러가 sourceId를 지우던 탓에 원본을 공유로 올린 뒤 원본/복사본 수정 시 묻는 창이 안 떴음(2026-12-11). 관리자는 `{includeShared:true}`로 공유 사본도 대상(linkedEditPlan/linkedDeletePlan/workshopLinkedPlan). 미러 형식이 바뀌면 settings.sharedMirrorV를 올려 한 번 다시 미러링.
- 공유 카드 학습 화면은 수정/삭제 버튼 없음. 폴더 선택 목록·카드 이동 대상에서 공유 폴더/덱 제외, 연결 카드 수정 대상에서도 제외.
- 미리보기/로컬은 로그인 없음 → 테스트는 백업 복원으로 shared 플래그 상태를 넣어 확인. 규칙 테스트(tests/firestore-rules.test.mjs)는 에뮬레이터 필요(CI 미실행).

## 5. 함정 (이번에 겪은 것)
- draw()는 main.innerHTML을 통째로 바꿈 → `.work-target/.shelf-tree` scrollTop은 draw에서 보존함. 새 스크롤 영역 만들면 거기에 추가.
- 덱 편집 상단 고정: workshop-head(데스크톱) → `.unified-tools` → 선택 바 순서로 sticky, 높이는 app `bindWorkshopSticky`가 --ws-head-h/--ws-tools-h로 측정(draw마다). 선택 바 규칙은 `.workshop .work-split:not(.shelf-open)` 특이도 필요.
- 모바일(≤850px) 학습 공개/채점 애니메이션은 '차분 모드'(카드 살짝 페이드 + 새로 생긴 정답·해설·안내만 페이드, FLIP·유령 없음) — 창 스크롤+세로 재배치에서 FLIP이 화면을 덮어 깨져 보였음. 모바일 학습 스위치는 짧은 이름(.lbl-short) 한 줄, 덱 편집 도구줄의 실행취소/다시실행/JSON은 아이콘만(≤600), 덱 타일 내보내기 아이콘은 ≤480에서 숨김. 사진 접기(details)는 높이 애니메이션으로 여닫음, 사진 뷰어 열기/닫기 페이드·확대. 일괄 채점 결과·학습 완료 화면에 '오답 AI용 복사'(study-copy-missed). 공유 대화상자 항목 hover는 틴트+아이콘 살짝 이동(흔들림·밝기 필터 없음).
- 터치 화면: 학습 카드 좌우 스와이프(`bindStudySwipe`, touch 이벤트: 왼쪽=다음/평가 전이면 건너뛰기, 오른쪽=이전), 사진 뷰어도 확대 안 했을 때 좌우 스와이프로 사진 넘김. 사진 문제 채점 시 큰 사진은 유령이 '사진' 접기 줄로 줄어들고 선지는 새 자리에서 차례로 페이드(날아다니지 않게). 닫힌 details 안 요소는 rect가 0이 아닐 수 있음 → `closest('details:not([open])')`로 숨김 판정. 사용설명서(app guide)는 현재 기능 기준으로 갱신됨 — 기능 바꾸면 같이 고칠 것.
- 주관식/사진 주관식도 study-fit(문제 글씨 객관식과 같은 크기 자동맞춤, 답 입력칸 크게, 머리줄은 위 정렬).
- 목록 변화 애니메이션: app `captureItems`/`flipItems`(draw 전후 같은 화면이면 남은 항목 이동·새 항목 페이드) — 덱 편집 카드 줄·휴지통·resultrow·empty-create만. 홈 타일은 정렬/드래그/레이아웃 자체 애니메이션과 충돌해서 제외.
- JSON 내보내기: `M.exportCards/exportFile`(가져오기와 같은 형식, 사진 data URL, id·학습기록 없음; 덱 여러 개면 {decks:[{name,cards}]} — parseImportJSON이 펼쳐 읽음). 덱 타일 다운로드 아이콘(deck-export)·덱 편집 도구줄 'JSON 내보내기'(work-export, 전체)·홈/즐겨찾기 선택바·덱 편집 선택바 'JSON 내보내기'(공유 드라이브 제외), 학습 카드 공유 버튼(study-share): AI용 복사(`cardForAI`, 표는 `textForAI`로 마크다운 표)·JSON 복사·JSON 파일.
- 아이콘 버튼 hover 시 아이콘 살짝 흔들림(`dc-icon-nudge`, 빈 화면 만들기 타일은 `dc-icon-pop`), 스위치·선지·뷰어 버튼 등 제외.
- 휴지통 애니메이션(2026-12-11 '순간이동 조심'): 펼치기/접기·'더 보기'는 `slideOpen`/`slideClose`(높이+패딩+테두리 함께, 아래 줄이 따라 움직임) + 그 draw는 `ctx.noFlip`(목록 FLIP과 겹치면 아래 줄이 위로 튀었다 내려왔음), 복구/영구 삭제/비우기는 `foldTrashEntries`로 줄·열린 상세·빈 날짜 묶음을 먼저 접은 뒤 mutate.
- 휴지통 화면: 날짜별(오늘/어제/날짜) 묶음, 행=[체크][종류·개수 배지][제목(카드는 앞면, 2줄)+'외 n장' / 출처 칩 / 시각][복구 글자버튼·영구삭제]. 상단 요약 '삭제 기록 n건 · 카드 n장'. 항목(제목 영역·배지) 클릭=펼쳐서 안의 내용 전부 보기(`trashDetail`/`trashCard`: 덱 내 순서·유형·문제·사진·선지(정답 표시)·정답·인정답·해설 표·메모, 덱/폴더 항목은 덱별로; 40장 넘으면 '더 보기'), ctx.trashOpen/trashAll(화면 상태만), 높이 애니메이션으로 여닫음.
- 새 폴더/새 덱 아이콘 = library-ui `folderPlus`/`deckPlus`(카드 겹침+플러스, 앞 카드 채움 --deck-plus-bg; 초록 버튼은 --lime).
- 홈/폴더에 덱이 없으면 '없습니다' 문구 대신 `.empty-create` 타일(새 폴더/새 덱, data-action=empty-create — direct-create와 같은 처리, 테스트의 direct-create 로케이터와 겹치지 않게 이름 분리).
- 다른 덱에서 가져오기 목록: 행 클릭=토글(전에는 단일 선택으로 초기화돼 버그), 이번 편집에서 이동 예정인 카드는 원래 덱 목록·개수에서 숨김(`movedHere`).
- **로고·사이드바 '홈'은 항상 홈 루트 맨 위로**(2026-12-11 사용자, navigateMenu: folderId=null·homeScroll=null; 이미 루트면 맨 위로 스크롤; 설정→홈의 학습 재개·폴더 기억은 없앰 — 학습은 ▶ 학습으로 이어서). 폴더 안 도구 줄 '폴더 초기화'(reset-folder → app resetFolder: 확인창(덱 수·체크된 장수) → `M.resetFolder`(=`folderDecks`(하위 포함)마다 resetDeck) → 되돌리기 토스트; 공유 폴더도 내 기록만). 폴더 타일에도 있음(박스형 폴더 타일은 이름 줄 아래 아이콘 줄로 — 아이콘이 늘면 이름이 잘려서). 학습 진행 칸 hover는 밝기만(전역 `button:not(:disabled):hover` 배경 --sub가 칸을 하얗게 만들어서 상태별 배경을 다시 지정).
- 홈 → 다른 화면(덱 등, 메뉴 아님) → 홈: route()가 같은 폴더면 스크롤 복원(homeScroll). 덱 편집 중 사이드바 이동 시 '저장' 후에도 원래 가려던 화면으로.
- 전역 버튼 hover: `:where()` 0 특이도로 밝기만(위치 이동 X — 테스트 클릭 불안정·덜컹거림). 테마 스위치·switch·grip·.choice 등은 제외(테마 스위치는 원래 모양 유지 요청). 스위치/세그먼트는 hover 링. 홈 격자/목록은 `.layout-switch` 슬라이딩 스위치 + FLIP 애니메이션(app animateLibraryLayout). 덱 제목/설명 인라인 수정은 **한 번 클릭**(main click 핸들러, 선택 모드·드래그·더블클릭 2번째는 무시)으로 요소 자체를 contenteditable(plaintext-only)로 — 위치·글꼴 그대로, 밑줄 없음(hover 틴트만), iOS는 index.html에서 maximum-scale=1로 입력 확대 방지.
- 학습 화면 단축키는 포커스가 입력칸이면 무시됨 → 스위치(checkbox)는 예외로 두고 keydown 때 blur(studyKey). 새 입력 요소를 학습 화면에 넣으면 같은 점 확인.
- `button:focus:not(:focus-visible){outline:none}` 전역 규칙 → 클릭된 버튼의 outline 표시는 사라짐. 선택 표시는 box-shadow로.
- 모바일 CSS에 `aside{visibility:hidden…}` 전역 규칙(사이드바용) → 새 패널에 `<aside>` 쓰지 말 것.
- iOS Safari(하단 떠 있는 툴바): visualViewport 높이(--drawer-height)는 툴바를 뺀 값 → 서랍은 100lvh까지 늘리고 padding-bottom으로 내용만 올림. 대화상자 제목줄은 X를 absolute로 고정, 버튼이 안 들어가면 다음 줄로(≤480px면 2칸 grid), 제목·버튼은 word-break:keep-all.
- 모바일 확인 하니스: /home/claude/tools/audit.shot.mjs (AW/AH 환경변수로 폭 지정, 결과 m390-*/m360-*).
- 창 비율: 데스크톱 반 화면(851–1099px)·낮은 창(<580/<500px)도 확인 — `/home/claude/tools/half.shot.mjs`(AW/AH, 결과 h{W}x{H}-*). `.active-study`는 모든 폭에서 flex column(grid면 고정 높이에서 행이 고르게 늘어나 카드가 찌그러짐). 목록형 덱 행은 `.deckgrid.library-list` container query(≤1000px면 2열: 제목+진행 | 버튼). 데스크톱 목록형(≥851, 2026-12-11 '위아래 더 줄여'): 행 ~58px, 설명 1줄(아무 덱이나 설명 있으면 모든 행에 1줄 자리), 잘린 설명은 hover 시 `.deck-desc-pop`(아래로 드롭다운, app `markClampedDescriptions`가 draw·resize 때 `.is-clamped` 표시), 목록 overflow visible → 첫/끝 행이 직접 둥근 모서리. 폰(≤850) 목록형은 날씬하게: [⋮⋮ 제목·개수·아이콘 32px] / [진행 바 ─ ▶학습·오답(30px, 장수 숨김)] — 설명은 1줄, 목록에 설명 있는 덱이 하나라도 있으면 모든 행에 1줄 자리(행 높이 균일), 없으면 자리 없음(행 ~80px). 높이 <500이면 dock sticky.
- **상단 도구 바 고정** `.sticky-tools`(2026-12-11 사용자 '스크롤해도 위에'): 홈/폴더 정렬·보기·선택 바+선택 바, 검색 필터, 즐겨찾기 학습 바, 휴지통 선택 바, 임시 저장 선택 바, PDF 검토(머리줄+선택 줄), 카드 직접 작성 머리줄(인라인 제외), 일괄 채점 결과 머리줄, (옛)덱 관리. padding-top 8px/margin-top -8px(아래쪽 음수 마진은 다음 타일 윗부분을 가렸음) — **배경은 `.stuck`일 때만**(안 붙었을 때 그 8px가 위 줄 아래를 덮어 공유 폴더 '덱 n개 · …' 글자가 잘렸음, 2026-12-12; 안 붙었을 땐 pointer-events도 자식만), top=--header-h+--stick-off, app `bindStickyTools`가 같은 부모 안 여러 개면 아래로 쌓고 붙으면 `.stuck`(그림자·밑줄). ::before로 좌우 10px 배경. 덱 편집은 별도(workshop-head/unified-tools). 학습 화면 머리줄은 제외(모바일 공간).
- 학습 화면은 고정 높이 컬럼 안에 grid/flex. 내용이 넘치면 **자식이 min-height까지 눌림** → `flex-shrink:0`/`grid-auto-rows:max-content` 필요. fitText는 body.scrollHeight로 판단하므로 눌림이 있으면 오판.
- #frontEditor는 rich → 에디터로 만든 카드는 `frontHtml`이 있음(서식 없으면 plain 취급하도록 처리).
- 테스트에서 컴포저는 닫힘 애니메이션 중 → 400ms 대기 후 `#inlineComposer` 존재로 판단.
- 테스트 기대 텍스트에 선지 번호 형식 포함('1Wrong') 같은 곳 있음 → UI 문자 바꾸면 grep tests.
- 토스트 "덱을 만들었습니다"가 스크린샷을 가림 → helpers에서 숨김.

## 6. 남은/보류 (핸드오버 기준)
빈칸 학습 UI 최종안(미확정), 즐겨찾기 개편(보류), JSON으로 기존 카드 수정(식별자/학습기록 정책 필요), 문족 사진 포함 JSON 제작 문제(GPT 쪽 도구 문제일 수 있음), 최근 오류 재현(상세 미상).

## 7. GPT 상세 인수인계(2026-12-10 PDF) 요약
### 카드 제작 규칙 (사용자 요구)
- 우선순위: 문족(덱 맨 앞, 원본 발문·선지·사진·정답 보존) > 교수 강조 > 반복 출제 > 미출제 강조점. 기본평가 중복은 요청 범위에 맞춰 제외.
- 플래시: 짧은 질문/짧은 답, 한 카드에 한 질문. 근거는 explanation에. 빈칸: 질환명 먼저, 핵심어만 가림, 긴 문장 분리, 자연스러운 복수 빈칸 허용.
- 사진 요구 문제는 **실제 원본 사진 포함이 완료 조건**. 복수정답→단답 변환 금지. note=출제 연도·시험명, source=교수/자료/페이지, explanation=정답 근거.
- 수정 요청 시 바뀐 카드만 출력 검토(현재 앱은 JSON으로 기존 카드 수정 불가 → 직접 수정 또는 삭제 후 재등록).
### JSON 계약 (model.mjs parseImportJSON)
- 배열 / {cards:[…]} / 단일 객체, 코드펜스 허용. type 없으면 options≥2 → mcq, 아니면 basic. type 별칭: multi·multiple·choice·객관식·복수정답→mcq, flashcard→basic, blank·빈칸→cloze, short·주관식→text, photo·사진→image (대소문자·공백·_- 무시).
- 별칭: front←question,prompt / back←answer(일반) / options←choices / frontMedia←frontImage,image,images / backMedia←backImage.
- problem(→front), description(→note), labs/lab/labValues(→labs) 지원.
- MCQ 정답: correctIndices/correctIndex(0-based) 권장. answer/answerIndex/correctAnswer/correct/answers는 1-based·문자(A)·원문자·선지문자열·"2, 6". 파일 내 0이 있으면 0-based로 해석(혼용 위험).
- 이미지: data:image/(png|jpeg|gif|webp);base64 또는 http(s). 로컬 파일명(q1.png) 거부. 디코딩 검증은 안 함.
- 가져오기는 항상 신규 카드(editor importData: cardId=null). ID 기반 업데이트 미지원.
### 오류/배포 이력
- 21:03~21:14 CI 3연속 실패(7ed67693, 37e3dcfb, 3ed204d8) → 8e61d380부터 성공. 사용자의 "오류떴다"(~21:13)는 이 시기, 화면·문구 미상.
- 사진 JSON 실패의 InvalidArgumentError는 **GPT 파일처리 환경 오류**(print("ok")도 실패). 사이트 문제 아님.
  → 이 작업환경(Python, pdf 도구)에서 PDF 이미지 crop + base64 JSON 제작 가능: 사용자가 PDF 주면 내가 직접 만들 수 있음.
### 미완/확인 필요
- 즐겨찾기 A~D(★개수/우상단 별/즐겨찾기만 학습 버튼/모서리 별) 모두 불채택, 이유 미상 → 보류.
- 빈칸 UI: 현재 {{}} 각각 버튼(•••), 사용자 불만족, 대안 미확정 → A/B/C로 제안 필요.
- 강정현 교수 18장(문족5·빈칸9·사진형2·단답2) 사진 포함 JSON 미완성. 17번 정답 ②간농양→④담낭암 수정 요청(확정 불확실).
- 소흡 재교육 문족 128문항·사진 51장 JSON(20MB 때문에 2파일 분할) 존재했다고 기록.

## 8. 즉시 미리보기 (artifact)
- claude.ai 아티팩트 "Daily Cards 2.0 미리보기" slug `aaca5743-d7dc-4abe-946e-165de6d03eb4` (최신 version 1797006682-ccd7).
- 갱신: public/v2 최상위 파일(vendor 제외)을 /home/claude/preview로 복사, index.html `<title>` 뒤 claude:search meta 유지 →
  publish_files(slug, base_version=직전 version, 바뀐 파일만). CI 기다리지 않고 바로 보여줌. 확인은 artifact-emulator 스킬.
- 비운영 호스트라 로그인/동기화 꺼짐(개발 미리보기 · 기기 내 저장), PDF 가져오기 불가, 서비스워커 없음.
  데이터: 운영 설정 → 백업 내보내기 → 미리보기 설정 → 백업 복원.
## 9. 권한
- 사용자(2026-12-10 23:40): GitHub 전부 만져도 됨, 시간 단축 최우선, 알아서 진행. 워크플로 샤딩 승인됨.

## 10. 운영 사이트 확인 (Claude in Chrome)
- 사용자 크롬에서 `https://daily-cards-8fe0b.web.app/v2/` (실제 로그인 계정·실데이터: 2026-12-11 기준 덱 8·카드 207).
- 배포 반영 확인: javascript로 `fetch('/v2/sw.js?t='+Date.now(),{cache:'no-store'})`(쿼리 필수: 서비스워커가 sw.js를 캐시 우선으로 돌려줌)의 `dc2-release-NN` 이름과 바뀐 모듈 문자열 포함 여부 확인.
- 화면 확인은 스크린샷. **실데이터이므로 읽기·탐색만**: 카드 수정/삭제/동기화 버튼/학습 평가(ratings 변경)는 사용자 요청 없이는 하지 않음.
  변경이 필요한 확인은 미리보기 artifact나 로컬 하니스에서.
- 확장 미연결이면 사용자에게 Chrome 켜기 요청.
