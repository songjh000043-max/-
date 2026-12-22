// Hover tips (native title, like the theme switch). Filled in lazily on first hover so every
// re-rendered button gets one without touching each template. Existing titles are kept.
const ACTION = {
  'study|continue': '이어서 학습 — 하던 곳부터, 없으면 아직 안 푼 카드부터',
  'study|missed': '오답 복습 — 오답으로 표시한 카드만 다시 학습',
  'study-folder|continue': '폴더 전체 학습 — 안의 모든 덱(하위 폴더 포함)을 차례로, 아직 안 푼 카드부터',
  'study-folder|missed': '폴더 오답 복습 — 폴더 안 모든 덱의 오답 카드만',
  'study-reveal': '정답과 해설 보기',
  'study-submit': '입력한 답 제출',
  'cloze-all': '빈칸 전체 열기 / 다시 가리기',
  'cloze-one': '이 빈칸 열기',
  'study-rate|missed': '다시 보기 — 오답으로 기록',
  'study-rate|known': '암기 완료 — 외운 카드로 기록',
  'study-next': '다음 문제',
  'study-skip': '평가하지 않고 다음 문제로',
  'study-prev': '이전 문제',
  'study-exit': '학습 멈추기 — 진행 위치는 저장돼요',
  'study-retry': '이번 학습에서 틀린 카드만 다시',
  'study-restart': '처음부터 다시',
  'study-deck-continue': '아직 학습하지 않은 카드부터 이어서',
  'tile-more': '별표·수정·초기화·삭제 등 더 보기',
  'study-folder-continue': '폴더에서 아직 학습하지 않은 카드부터 이어서',
  'study-folder-missed': '폴더 안 모든 덱의 오답 카드만 다시',
  'study-deck-missed': '이 덱의 오답(다시 보기) 카드 전체 복습',
  'study-reset-restart': '이 덱의 학습 기록을 지우고 첫 카드부터 다시',
  'study-photo-fold': '사진 펼치기 / 접기',
  'study-retry-card': '이 문제를 처음부터 다시 풀기',
  'study-zoom': '사진 크게 보기 · ←/→로 다른 선지 사진',
  'study-copy-missed': '틀린 문제를 설정에서 고른 AI로 보내기 (내용은 복사도 돼요)',
  'study-batch-done': '채점 결과 확인을 마치고 학습 완료 화면으로',
  'study-share': '공유 — 사진으로 복사·저장, 문제·정답·해설 AI용 복사, JSON 복사/저장',
  'export-pdf': '선택한 덱·카드를 문제지 PDF로 — 문제 옆에 정답·해설 (인쇄 창에서 PDF로 저장)',
  'export-json': '선택한 덱·카드를 JSON 파일로 저장 (가져오기로 다시 넣을 수 있어요)',
  'drafts-empty': '임시 저장을 모두 삭제',
  'share-copy': '내 드라이브로 복사 · 복사본은 자유롭게 수정할 수 있어요',
  'work-commit': '변경사항을 저장하고 덱 목록으로',
  'work-undo': '실행 취소',
  'work-redo': '다시 실행',
  'select-mode': '여러 개 선택 — 꾹 눌러 끌면 연속으로 선택/해제',
  'select-all': '모두 선택',
  'write-cards': '카드 직접 작성 · 일괄 편집',
  'bulk-save': '작성한 카드 검토 후 저장',
  'bulk-back': '작성 영역 닫기',
  'empty-trash': '휴지통 비우기 — 영구 삭제',
  'export': '백업 파일로 내보내기',
  'restore-backup': '백업 파일에서 복원',
  'reset-shortcuts': '단축키를 기본값으로',
  'bind-shortcut': '클릭한 뒤 새 키를 누르면 단축키가 바뀌어요',
  'attach-guide': '가져오기 파일 형식 안내',
};
const PREF = {
  autoCorrectQuiz: '객관식·주관식을 맞히면 바로 다음 카드로',
  autoCorrectCard: '암기 완료를 누르면 바로 다음 카드로',
  gradingMode: '켜면 선지를 누를 때마다 바로 채점, 끄면 정답 개수만큼 고른 뒤 한 번에 채점',
  random: '카드 순서를 무작위로',
  shuffleChoices: '선지 순서를 무작위로',
};
const MODE = {
  batch: '시험 모드 (일괄 채점) — 객관식은 고르기만, 플래시카드·빈칸·주관식은 답을 써서 끝까지 푼 뒤 한꺼번에 채점',
  individual: '학습 모드 (개별 채점) — 문제마다 바로 정답·해설',
};
const TARGET = 'button,[role="button"],[role="switch"],summary,label.inline-switch,label.switch-row,.grading-segment-option,a[href]';

function tipFor(el) {
  const radio = el.matches('.grading-segment-option') ? el.querySelector('input[value]') : null;
  if (radio) return MODE[radio.value] || '';
  const pref = (el.matches('[data-pref]') ? el : el.querySelector('input[data-pref]'))?.dataset.pref;
  if (pref && PREF[pref] && el.matches('label,[role="switch"],input')) return PREF[pref];
  const a = el.dataset.action;
  let tip = a ? (ACTION[a + '|' + (el.dataset.mode || el.dataset.rating || '')] || ACTION[a] || '') : '';
  if (!tip) {
    const label = el.getAttribute('aria-label') || '';
    const visible = (el.textContent || '').replace(/\s+/g, ' ').trim();
    // Icon-only controls, or ones whose spoken label says more than what is shown.
    if (label && label !== visible && !visible.includes(label)) tip = label;
  }
  // Study controls: add the shortcut key shown beside the button.
  const key = el.closest('.study-control')?.querySelector('.study-key kbd')?.textContent?.trim();
  if (tip && key && !el.matches('.study-key')) tip += ' · 단축키 ' + key;
  return tip;
}

export function bindTooltips(root = document) {
  root.addEventListener('pointerover', (e) => {
    if (e.pointerType === 'touch') return;
    const el = e.target.closest?.(TARGET);
    if (!el || el.hasAttribute('title') || el.hasAttribute('data-tip') || el.dataset.tipDone) return;
    el.dataset.tipDone = '1';
    const tip = tipFor(el);
    if (tip) el.setAttribute('title', tip);
  }, true);
}
