// Hover tips, worked out on hover so every re-rendered button gets one without touching each template.
// A button that is only an icon shows its name at once in a small bubble (data-tip → .float-tip, the same one the
// selection bar and the 덱 메뉴 use); a button with words keeps the slower native title, and only if it says more than the words.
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
  'study-next': '다음 카드',
  'study-skip': '평가하지 않고 다음 카드로',
  'study-prev': '이전 카드',
  'study-resume': '하던 카드로 돌아가기',
  'study-exit': '학습 멈추기 — 진행 위치는 저장돼요',
  'study-retry': '이번 학습에서 틀린 카드만 다시',
  'study-restart': '처음부터 다시',
  'study-deck-continue': '아직 학습하지 않은 카드부터 이어서',
  'tile-more': '덱 메뉴 — 편집·복사·내보내기·삭제 등',
  'study|restart': '처음부터 학습 — 첫 카드부터 모든 카드를 다시 (학습 기록은 그대로)',
  'tile-more|folder': '폴더 메뉴 — 이름·색상·복사·삭제 등',
  'study-folder-continue': '폴더에서 아직 학습하지 않은 카드부터 이어서',
  'study-folder-missed': '폴더 안 모든 덱의 오답 카드만 다시',
  'study-deck-missed': '이 덱의 오답(다시 보기) 카드 전체 복습',
  'study-reset-restart': '이 덱의 학습 기록을 지우고 첫 카드부터 다시',
  'study-photo-fold': '사진 펼치기 / 접기',
  'study-retry-card': '이 문제를 처음부터 다시 풀기',
  'study-zoom': '사진 크게 보기 · ←/→로 다른 선지 사진',
  'study-copy-missed': '오답의 문제·정답·해설을 복사',
  'study-batch-done': '채점 결과 확인을 마치고 학습 완료 화면으로',
  'study-share': '공유 — 사진으로 복사·저장, 문제·정답·해설 AI용 복사, JSON 복사/저장',
  'search-study': '여기 나온 카드만 차례로 학습 — 선택했으면 고른 카드만',
  'export-pdf': '선택한 덱·카드를 문제지 PDF로 — 문제 옆에 정답·해설 (인쇄 창에서 PDF로 저장)',
  'export-json': '선택한 덱·카드를 JSON 파일로 저장 (가져오기로 다시 넣을 수 있어요)',
  'drafts-empty': '임시 저장을 모두 삭제',
  'share-copy': '내 드라이브로 복사 · 복사본은 자유롭게 수정할 수 있어요',
  'work-commit': '저장하고 홈으로',
  'work-undo': '실행 취소',
  'work-redo': '다시 실행',
  'select-mode': '여러 개 선택 — 체크칸을 누른 채 끌면 쭉 선택/해제',
  'select-all': '모두 선택',
  'write-cards': '카드를 직접 쓰거나 있는 카드를 한꺼번에 고치기',
  'bulk-save': '작성한 카드를 덱에 넣기',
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
  batch: '시험 모드 (일괄 채점) — 객관식은 고르기만, 주관식·빈칸은 답을 써서 끝까지 푼 뒤 한꺼번에 채점',
  individual: '학습 모드 (개별 채점) — 문제마다 바로 정답·해설',
};
const TARGET = 'button,[role="button"],[role="switch"],summary,label.inline-switch,label.switch-row,.grading-segment-option,a[href]';

function tipFor(el) {
  const radio = el.matches('.grading-segment-option') ? el.querySelector('input[value]') : null;
  if (radio) return MODE[radio.value] || '';
  const pref = (el.matches('[data-pref]') ? el : el.querySelector('input[data-pref]'))?.dataset.pref;
  if (pref && PREF[pref] && el.matches('label,[role="switch"],input')) return PREF[pref];
  const a = el.dataset.action;
  let tip = a ? (ACTION[a + '|' + (el.dataset.mode || el.dataset.rating || (el.closest('.foldertile') ? 'folder' : ''))] || ACTION[a] || '') : '';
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

const words = (s) => s.replace(/[^\p{L}\p{N}]/gu, '');
let bubble = null, over = null;
function hide() { over = null; bubble?.remove(); bubble = null; }
function show(el, text) {
  over = el;
  bubble ??= Object.assign(document.createElement('div'), { className: 'float-tip' });
  bubble.textContent = text;
  (el.closest('dialog[open]') || document.body).append(bubble); // an open window covers everything outside it
  // a window that is animating or blurred is what 'fixed' counts from, so take off where 0,0 really is (offset sizes ignore the pop-in motion)
  bubble.style.cssText = 'left:0;top:0;animation:none';
  const { left: x0, top: y0 } = bubble.getBoundingClientRect();
  bubble.style.animation = '';
  const r = el.getBoundingClientRect(), w = bubble.offsetWidth, h = bubble.offsetHeight;
  let y = r.bottom + 6;
  if (y + h > innerHeight - 6) y = r.top - h - 6;
  bubble.style.left = Math.max(6, Math.min(innerWidth - w - 6, r.left + r.width / 2 - w / 2)) - x0 + 'px';
  bubble.style.top = y - y0 + 'px';
}

export function bindTooltips(root = document) {
  root.addEventListener('pointerover', (e) => {
    if (e.pointerType === 'touch') return;
    if (e.buttons) { if (over) hide(); return; } // something is being dragged: no names along the way
    const el = e.target.closest?.(TARGET);
    if (el === over && el) return;
    if (over) hide();
    if (!el || el.closest('.row-actions')) return; // the row tray names its own icons (drag.mjs)
    const shown = words(el.textContent || ''), title = el.getAttribute('title');
    if (!shown && !el.closest('.game-host')) {
      const tip = title || el.dataset.tip || tipFor(el);
      if (!tip) return;
      if (title) { el.removeAttribute('title'); if (!el.hasAttribute('aria-label')) el.setAttribute('aria-label', title); }
      el.dataset.tip = tip;
      show(el, tip);
      return;
    }
    if (title !== null) { if (title && words(title) === shown) el.removeAttribute('title'); return; }
    if (el.dataset.tipDone) return;
    el.dataset.tipDone = '1';
    const tip = tipFor(el);
    if (tip && words(tip) !== shown) el.setAttribute('title', tip);
  }, true);
  for (const type of ['pointerdown', 'scroll', 'keydown']) addEventListener(type, hide, true);
  document.documentElement.addEventListener('pointerleave', hide);
}
