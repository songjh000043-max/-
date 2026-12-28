// The card-file format for AI tools: copied from the deck editor ('AI용 형식 복사') so ChatGPT/Claude etc. write a JSON file this site imports.
// Plain facts only (user 2026-12-16 '드라이하게'). KEEP IN STEP with model.mjs parseImportJSON and the card types: when a card field or type changes, update this text.
export const AI_FORMAT_VERSION='2026-12-27';
export const AI_FORMAT_PROMPT=`[Flash 카드 JSON 형식]

출력: JSON 배열 하나. [ {카드}, {카드}, … ]  (또는 { "cards": [ … ] })
새 카드에는 id·학습 기록 필드를 쓰지 않는다. 문자열 안 줄바꿈은 \\n.

공통 필드 (모든 유형)
- type: "basic" | "mcq" | "cloze" | "text" | "image"
- front: 문제 (cloze는 빈칸 표시를 포함한 문장). cloze가 아니면 문제에도 표를 넣을 수 있다 — 형식은 해설의 표와 같다.
- note: 카드 제목 (선택). 카드 맨 위에 한 줄로 보이고, 카드 목록에서 가장 크게 보인다. 출제 연도·시험명·주제 등.
- explanation: 해설 (선택). 정답 아래 작은 글씨로 보인다.
  표: 마크다운 파이프 표 (| 항목 | 내용 |, 둘째 줄 |---|---|) 또는 탭으로 구분한 줄.
  줄마다 칸 수가 달라도 된다: 칸이 적은 줄은 마지막 칸이 남은 폭을 채운다 (예: | 종족값 | HP 45 | 공격 49 | 방어 49 |).
  위 칸과 합칠 칸에는 ^ 만 쓴다. 첫 칸을 비우면 위 줄의 첫 칸과 합쳐진다 (한 항목 옆에 여러 줄).
- labs: 검사 수치 (선택). 한 줄에 하나. 카드 안 접을 수 있는 칸에 그대로 보인다.
- source: 출처 (선택, 글자). 카드 제목 줄 뒤에 붙어 보인다.
- frontMedia: 문제 사진·음원·동영상 배열 (선택). backMedia: 정답 사진·음원·동영상 배열 (선택).
  사진 값은 "data:image/png;base64,…"(png·jpeg·gif·webp) 또는 "https://…" 주소만. 파일 이름(q1.png)은 안 된다.
  음원 값은 "data:audio/mpeg;base64,…"(mp3·m4a·wav·ogg 등), 동영상 값은 "data:video/mp4;base64,…"(mp4·webm 등) 또는 .mp3·.mp4 등으로 끝나는 "https://…" 주소. 파일 하나에 30MB 이하.
  frontMedia의 첫 음원·동영상은 문제를 열면 바로 재생되고, backMedia의 것은 정답을 볼 때 재생된다. 같은 배열에 사진과 함께 넣어도 된다.

유형별 필드
1) basic (플래시카드): front, back(정답).
2) mcq (객관식):
   - options: 선지 글자 배열. 앞에 ①·1.·A) 같은 번호를 붙이지 않는다.
   - correctIndices: 정답 선지 번호 배열, 0부터 센다. 정답이 여러 개면 모두 넣는다 (복수정답).
   - optionNotes: 선지별 해설 배열 (선택). options와 같은 순서·같은 길이, 해설 없는 선지는 "".
   - optionMedia: 선지별 사진 배열 (선택). 예: [["data:image/…"], [], …]. 사진만 있는 선지는 options에 ""를 둔다.
   - 전체 해설은 explanation에 쓴다 (back은 쓰지 않는다).
3) cloze (빈칸): front 안에서 가릴 말을 {{정답}}으로 감싼다. 한 문장에 여러 개 가능. back = 정답 보충 (선택).
4) text (주관식): front, back(정답), accepted(같이 정답으로 인정할 답 배열, 선택).
5) image (주관식 — 사진만 있는 문제): frontMedia(사진, 필수), back(정답), front(질문, 선택 — 없으면 사진만 보임), accepted(선택).

사진 한 장을 여러 카드가 쓰기 · 이름표 가리기
같은 그림에서 묻는 곳만 바꿔 여러 장을 만들 때 쓴다. 사진은 한 번만 넣고, 카드마다 어느 칸을 묻고 어느 칸을 가릴지만 적는다. 사진 파일은 고치지 않는다.
- 이때는 배열 대신 { "mediaLibrary": { "사진 이름": 사진, … }, "cards": [ … ] } 로 쓴다. 덱을 나누려면 cards 대신 "decks": [ {"name":"덱 이름","cards":[…]}, … ].
  사진 값: 사진이 많으면 ZIP 안의 경로("media/hand-1.webp"), 적으면 "data:image/…;base64,…". https 주소 사진에는 가림 칸을 쓸 수 없다.
- 카드의 frontMedia: [ {"ref":"사진 이름","masks":[칸, …],"arrows":[화살표, …]} ]. 유형은 mcq·text·image·basic 모두 된다.
- masks의 칸 하나: {"x":0.753,"y":0.448,"w":0.214,"h":0.08,"kind":"ask"}
  x·y는 칸의 왼쪽 위 모서리, w·h는 폭과 높이. 모두 사진의 폭·높이를 1로 본 비율(0~1)이다: x = 왼쪽 픽셀 ÷ 사진 폭, y = 위쪽 픽셀 ÷ 사진 높이.
  kind "ask": 이 카드가 묻는 칸. 빨간 테두리와 ?로 보인다. 카드 한 장에 하나.
  kind "hide": 답이 드러나지 않게 같이 가리는 칸. 흰 칸으로 보인다. 같은 사진의 다른 이름표를 모두 넣는다.
  칸은 글자에 맞게 잡으면 된다. 볼 때는 사이트가 칸 안을 주변 색으로 지우고 모두 같은 크기의 작은 칸을 놓아 글자 길이가 드러나지 않게 한다.
  num (선택): 칸 왼쪽 위에 붙는 번호, "1"처럼 3자까지. 문제 글에서 번호로 부를 때.
  hint (선택, ask만): ? 뒤에 붙는 짧은 말. "신경"이면 ? (신경). 정답을 쓰지 않는다.
  shape (선택): "ellipse"면 둥근 칸.
- arrows (선택): {"x1":0.4,"y1":0.3,"x2":0.55,"y2":0.42}. x1·y1에서 시작해 x2·y2를 가리킨다. 비율은 칸과 같다.
- 답을 하면 칸이 모두 걷히고 묻던 칸의 빨간 테두리만 남는다. 다시 풀 때는 다시 가려진다.
- 칸 위치는 짐작하지 않는다. 사진에서 글자 자리를 픽셀로 재고, 글자보다 조금 크게 잡는다. 만든 뒤 칸을 사진 위에 그려 보고, 가려야 할 글자가 다 덮였는지 확인한다.
- 정답이 사진 이름·파일 이름·문제 글·hint에 드러나지 않게 한다.
- ZIP: 맨 위에 cards.json, 사진은 media 폴더. 1GB까지, 사진 하나에 30MB까지. cards.json의 경로와 실제 파일 이름이 글자까지 같아야 한다.
- 단원이 여럿이면 카드마다 source에 단원 이름을 같은 글자로 쓴다. 넣을 때 source별로 덱을 나눌 수 있다.
- 이 카드를 고칠 때 frontMedia를 쓰지 않으면 사진과 칸이 그대로 남는다. 칸을 고치려면 frontMedia를 칸 전체와 함께 다시 쓴다.

예시 (사진 한 장을 두 카드가 쓰는 ZIP의 cards.json)
{
 "mediaLibrary":{"hand-1":"media/hand-1.webp"},
 "cards":[
  {"type":"mcq","note":"손목 1","source":"상지","front":"?에 들어갈 구조는?","frontMedia":[{"ref":"hand-1","masks":[{"x":0.75,"y":0.16,"w":0.2,"h":0.08,"kind":"ask"},{"x":0.75,"y":0.45,"w":0.21,"h":0.08,"kind":"hide"}]}],"options":["손배뼈","반달뼈","세모뼈"],"correctIndices":[0]},
  {"type":"mcq","note":"손목 2","source":"상지","front":"?에 들어갈 구조는?","frontMedia":[{"ref":"hand-1","masks":[{"x":0.75,"y":0.16,"w":0.2,"h":0.08,"kind":"hide"},{"x":0.75,"y":0.45,"w":0.21,"h":0.08,"kind":"ask"}]}],"options":["손배뼈","반달뼈","세모뼈"],"correctIndices":[1]}
 ]
}

이미 만든 카드 수정
- 고칠 카드만, 카드 전체를 위 형식으로 다시 출력한다. 같은 덱에 넣으면 새 카드가 아니라 그 카드가 고쳐진다.
- 카드에 id가 있으면 그대로 둔다 (id로 카드를 찾는다. id가 있으면 파일을 홈 화면에 놓아도 원래 덱의 카드가 고쳐진다).
- id가 없으면 front를 글자 하나도 바꾸지 않는다 (front로 카드를 찾는다).
- id가 없는데 문제 글(front) 자체를 바꿔야 하면, 사용자에게 "덱을 내보내서 그 JSON 파일을 붙여 달라"고 말한다.
- 카드 삭제: {"id":"그 카드의 id","delete":true}. 사용자가 지워 달라고 한 카드만 쓴다. id가 없으면 지울 수 없으니 사용자에게 말로 알려 준다.

예시
[
 {"type":"basic","note":"2024 기본평가 3번","front":"Charcot triad 구성은?","back":"발열, 우상복부 통증, 황달","explanation":"Reynolds pentad = triad + 저혈압, 의식 저하"},
 {"type":"mcq","note":"2025 족보 12번","front":"Gilbert 증후군에 대한 설명으로 옳은 것은?","options":["직접 빌리루빈이 오른다","공복 시 빌리루빈이 오른다","간 생검에서 색소 침착이 보인다","간이식이 필요하다"],"correctIndices":[1],"optionNotes":["간접 빌리루빈","","Dubin-Johnson","예후 좋음"],"explanation":"| 질환 | 빌리루빈 |\\n|---|---|\\n| Gilbert | 간접 |\\n| Dubin-Johnson | 직접 |"},
 {"type":"cloze","note":"담관염","front":"담관염의 3징후는 {{발열}}, {{우상복부 통증}}, {{황달}}이다."},
 {"type":"text","front":"간성뇌증 1차 치료 약물은?","back":"락툴로스","accepted":["lactulose"]},
 {"type":"image","front":"화살표가 가리키는 구조는?","frontMedia":["https://example.com/ct.png"],"back":"총담관"},
 {"type":"mcq","note":"청진","front":"들리는 심잡음은?","frontMedia":["https://example.com/murmur.mp3"],"options":["대동맥판 협착","승모판 역류","심실중격결손"],"correctIndices":[1]}
]`;

// Appended by the attach panel's step 1 ('AI에게 보낼 글 복사'): the format plus the request itself, so a first-time user only pastes and uploads.
export const AI_ASK='\n\n[부탁]\n함께 올린 자료(강의안·PDF·사진)로 위 형식의 카드를 만들어 줘. 답은 JSON 코드 블록 하나로만 줘.';

// Step 3 전부 복사 (2026-12-20 user text verbatim): what the app can do and how to write good cards, sent along with the format.
export const AI_GUIDE=`너는 학습 자료를 플래시카드 앱 ‘Flash’용 복습 카드로 바꾸는 도우미야. 아래 기능을 알고, 내용에 가장 잘 맞는 기능을 골라 써.

[앱에서 쓸 수 있는 기능]
- 카드 유형 6가지
  · basic: 앞면 질문, 뒷면 정답. 정의·짧은 사실에.
  · text: 직접 입력하는 주관식. 영어·약어·다른 표기를 '같이 인정할 답'으로 넣을 수 있다.
  · cloze: 문장 속 핵심어를 빈칸으로 가린다. 한 문장에 빈칸 여러 개 가능.
  · mcq: 객관식. 복수정답 가능. 선지마다 따로 해설을 달 수 있고, 선지를 사진으로 만들 수도 있다.
  · image: 사진을 보고 답하는 주관식. 질문 글 없이 사진만 보여 줄 수도 있다.
- 카드 제목(note): 출처(시험·연도·번호)나 주제를 넣는다. 카드 위와 목록에 크게 보인다.
- 해설(explanation): 정답 아래 작게. 표를 넣을 수 있고, 칸 합치기(위 칸과 합치기, 한 항목 옆에 여러 줄)도 된다. 문제 쪽에도 표를 넣을 수 있다(cloze 제외).
- 검사 수치(labs): 접었다 펼 수 있는 칸에 들어간다. 긴 수치 목록으로 문제가 길어지는 것을 막는다.
- 가림 칸(frontMedia의 masks): 사진 한 장의 이름표를 가리고 하나씩 묻는 카드를 여러 장 만든다. 사진은 한 번만 넣는다. 해부 그림·도해처럼 이름표가 여러 개인 자료에 쓴다.
- 미디어: 문제와 정답에 각각 사진·음원·동영상을 붙일 수 있다. 문제의 음원·동영상은 열면 바로, 정답 쪽은 정답을 볼 때 재생된다 (청진음, 영상 소견, 발음 등).

[카드 하나 = 개념 하나]
- 한 카드에서는 한 가지만 묻는다. 섞이면 카드를 나눈다.
- 질문만 보고 무엇을 묻는지 알 수 있게, 주제를 질문 안에 넣는다.

[자료에 충실하게]
- 자료에 있는 내용만 쓰고, 지어내지 않는다. 정답이 불확실하면 해설에 밝힌다.
- 기출은 원문(문제·선지·사진)을 최대한 살리고, 출처는 카드 제목에 남긴다.

[기능을 살려 쓰기]
- 객관식은 선지별 해설로 "왜 틀렸는지"를 적어, 한 카드로 여러 개념을 복습하게 한다. 오답은 실제로 헷갈리는 개념에서 고른다.
- 비교·감별·분류는 해설에 표로 정리한다.
- 증례형 문제는 질문을 짧게 두고 수치는 검사 수치 칸으로 뺀다.
- 이름표가 여러 개인 그림은 가림 칸으로 이름표마다 카드 한 장씩 만든다.
- 사진 자료는 image로, 소리·영상 자료는 미디어로 붙인다.
- cloze 빈칸은 꼭 외워야 할 말에만, 너무 많이 두지 않는다.

[해설은 짧고 구조적으로]
- 정답 근거를 1~3줄로 먼저, 핵심어 위주로.
- 같이 외우면 좋은 연관 개념이나 함정을 한 줄 덧붙인다.

[출력]
- 함께 주는 JSON 형식을 정확히 지키고, 설명 없이 결과만 준다.
- 카드 제목은 같은 자료 안에서 같은 규칙으로 쓴다.`;
