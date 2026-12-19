// The card-file format for AI tools: copied from the deck editor ('AI용 형식 복사') so ChatGPT/Claude etc. write a JSON file this site imports.
// Plain facts only (user 2026-12-16 '드라이하게'). KEEP IN STEP with model.mjs parseImportJSON and the card types: when a card field or type changes, update this text.
export const AI_FORMAT_VERSION='2026-12-20';
export const AI_FORMAT_PROMPT=`[Daily Cards 카드 JSON 형식]

출력: JSON 배열 하나. [ {카드}, {카드}, … ]  (또는 { "cards": [ … ] })
가져오면 모두 새 카드로 추가된다. id·학습 기록 필드는 쓰지 않는다. 문자열 안 줄바꿈은 \\n.

공통 필드 (모든 유형)
- type: "basic" | "mcq" | "cloze" | "text" | "image" | "silhouette"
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
6) silhouette (실루엣 맞히기): image와 같은 필드. 문제 사진이 검은 그림자로 보이고 정답을 보면 원래 사진이 나타난다.
   배경이 투명한 PNG가 가장 잘 된다. 흰색 등 한 가지 색 배경도 그 색이 자동으로 지워진다.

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
