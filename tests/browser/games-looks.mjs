// What a player sees broken at a glance: letters cut off or shortened to `…`, letters over the edge of their button or window,
// letters over each other, a badge that hangs out of its button, a word broken in the middle. For `page.evaluate(scanLooks, { wide })`; returns a list of findings.
// `wide` spreads every letter a little: the numbers of an iPhone are up to 6% wider than those of the computer that runs the tests.
export function scanLooks({ wide = '.025em' } = {}) {
  const HOST = '.game-host';
  const found = new Set();
  const spread = document.createElement('style');
  spread.textContent = `.game-host, .game-host * { letter-spacing: ${wide} !important; }`;
  document.head.append(spread);
  const name = (n) => n.tagName.toLowerCase() + [...n.classList].filter((c) => !/^is-(active|on|peek|selected)$/.test(c)).slice(0, 3).map((c) => '.' + c).join('');
  const path = (n) => { const out = []; for (let i = 0; n && i < 4 && !n.matches?.(HOST); i += 1, n = n.parentElement) out.unshift(name(n)); return out.join(' > '); };
  const px = (v) => parseFloat(v) || 0;
  const clear = (c) => c === 'transparent' || /, 0\)$/.test(c);
  const canvas = document.createElement('canvas').getContext('2d');
  const styles = new Map();
  const st = (n) => { let s = styles.get(n); if (!s) { const c = getComputedStyle(n); s = { ox: c.overflowX, oy: c.overflowY, pos: c.position, bw: [c.borderTopWidth, c.borderRightWidth, c.borderBottomWidth, c.borderLeftWidth].map(px), bg: c.backgroundColor, bi: c.backgroundImage, bs: c.boxShadow, font: `${c.fontStyle} ${c.fontWeight} ${c.fontSize} ${c.fontFamily}`, fs: px(c.fontSize), te: c.textOverflow, vis: c.visibility !== 'hidden' && Number(c.opacity) > 0.05, tr: c.transform, clamp: c.webkitLineClamp }; styles.set(n, s); } return s; };
  const box = (n) => { const s = st(n); return s.bw.some((w) => w > 0) || !clear(s.bg) || s.bi !== 'none' || s.bs !== 'none'; };
  const add = (kind, n, detail) => found.add(`${kind} ${path(n)} 「${(n.textContent || '').trim().slice(0, 30)}」 ${detail}`);
  function scan() {
    const host = document.querySelector(HOST); if (!host || !host.offsetWidth) return;
    if (document.getAnimations().some((a) => a.playState === 'running' && a.effect?.getTiming().iterations !== Infinity && a.effect?.target?.closest?.(HOST))) { return; }
    const walker = document.createTreeWalker(host, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    const byBtn = new Map();
    const top = [...document.querySelectorAll('.pk-modal-backdrop')].filter((b) => b.offsetWidth).at(-1);
    for (let t = walker.nextNode(); t; t = walker.nextNode()) {
      const txt = t.data; if (!txt.trim()) continue;
      const p = t.parentElement; if (!p || !p.getClientRects().length) continue;
      if (top && !top.contains(p)) continue;
      let hidden = false;
      for (let n = p; n && n !== host; n = n.parentElement) { const s = st(n); if (!s.vis) { hidden = true; break; } if (n.getAttribute('aria-hidden') === 'true' && n.className?.includes?.('ruler')) hidden = true; }
      if (hidden) continue;
      if (/visually|sr-only|ruler/.test(p.className) || p.closest('details:not([open]) > :not(summary)')) continue;
      range.selectNodeContents(t);
      const rects = [...range.getClientRects()].filter((r) => r.width > 0.5 && r.height > 0.5);
      if (!rects.length) continue;
      if (rects.length > 1) { // a word broken between its letters (`가|방`), a line that opens with the dot of a list
        let last = null;
        for (let i = 0; i < txt.length && i < 400; i += 1) {
          range.setStart(t, i); range.setEnd(t, i + 1);
          const r = range.getClientRects()[0]; if (!r?.width) continue;
          if (last !== null && r.top > last + r.height / 2) {
            if (/[가-힣A-Za-z0-9]/.test(txt[i]) && /[가-힣A-Za-z0-9]/.test(txt[i - 1] || ' ')) add('낱말 꺾임', p, `${txt.slice(Math.max(0, i - 8), i)}|${txt.slice(i, i + 8)}`);
            if (txt[i] === '·') add('줄 첫머리 점', p, txt.slice(i, i + 12));
          }
          last = last === null ? r.top : Math.max(last, r.top);
        }
      }
      const s = st(p);
      canvas.font = s.font;
      const m = canvas.measureText(txt.trim());
      const fh = m.fontBoundingBoxAscent + m.fontBoundingBoxDescent;
      // ink of the line, not its line box
      const ink = rects.map((r) => { const base = r.top + (r.height - fh) / 2 + m.fontBoundingBoxAscent; return { left: r.left, right: r.right, top: base - m.actualBoundingBoxAscent, bottom: base + m.actualBoundingBoxDescent }; });
      const all = { left: Math.min(...ink.map((r) => r.left)), right: Math.max(...ink.map((r) => r.right)), top: Math.min(...ink.map((r) => r.top)), bottom: Math.max(...ink.map((r) => r.bottom)) };
      let clipped = false;
      let vx = false; let vy = false; // inside a scroller of that axis what lies outside can be scrolled to
      let abs = false;
      for (let n = p; n && n !== host; n = n.parentElement) {
        const c = st(n); const r = n.getBoundingClientRect();
        const hx = /hidden|clip/.test(c.ox); const hy = /hidden|clip/.test(c.oy);
        const sx = /auto|scroll/.test(c.ox); const sy = /auto|scroll/.test(c.oy);
        if (hx && !vx && (all.right - r.right > 1 || r.left - all.left > 1)) {
          add(c.te === 'ellipsis' ? '말줄임' : c.clamp !== 'none' ? '줄수제한' : '가로잘림', p, `${name(n)} ${(all.right - r.right).toFixed(1)}/${(r.left - all.left).toFixed(1)}`); clipped = true; break;
        }
        if (hy && (all.top >= r.bottom || all.bottom <= r.top)) { clipped = true; break; } // wrapped out of a one-line row on purpose
        if (hy && !vy && (all.bottom - r.bottom > 0.6 || r.top - all.top > 0.6)) { add('세로잘림', p, `${name(n)} 아래${(all.bottom - r.bottom).toFixed(1)} 위${(r.top - all.top).toFixed(1)}`); clipped = true; break; }
        if (sx) vx = true; if (sy) vy = true;
        if (c.pos === 'absolute' || c.pos === 'fixed') abs = true;
        if (box(n) && !abs) {
          const b = c.bw;
          const dx = Math.max(vx ? 0 : all.right - (r.right - b[1]), vx ? 0 : r.left + b[3] - all.left); const dy = Math.max(vy ? 0 : all.bottom - (r.bottom - b[2]), vy ? 0 : r.top + b[0] - all.top);
          if (dx > 0.8 || dy > 0.8) add('밖으로', p, `${name(n)} 가로${dx.toFixed(1)} 세로${dy.toFixed(1)}`);
        }
        if (abs) break;
      }
      // badges: the own box of the text's element
      const btn = p.closest('button, .pk-pt-win, li, [role="option"], .pk-hud-enemy, .pk-hud-player') || p;
      if (!clipped) { if (!byBtn.has(btn)) byBtn.set(btn, []); byBtn.get(btn).push([p, all]); }
    }
    for (const g of host.querySelectorAll('.pk-pt-gauge, .pk-ptc-hp')) { // no letters on the HP bar either
      const btn = g.closest('button');
      if (btn && g.getClientRects().length && byBtn.has(btn)) byBtn.get(btn).push([g, g.getBoundingClientRect()]);
    }
    for (const list of byBtn.values()) for (let i = 0; i < list.length && i < 40; i += 1) for (let j = i + 1; j < list.length && j < 40; j += 1) {
      const [pa, a] = list[i]; const [pb, b] = list[j];
      if (pa === pb || pa.contains(pb) || pb.contains(pa)) continue;
      const ox = Math.min(a.right, b.right) - Math.max(a.left, b.left); const oy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
      if (ox > 1.5 && oy > 2) add('겹침', pa, `${name(pb)} 「${pb.textContent.trim().slice(0, 16)}」 ${ox.toFixed(1)}×${oy.toFixed(1)}`);
    }
    // boxes in boxes: a badge, a picture or a button that reaches over the edge of the button or window around it
    for (const n of host.querySelectorAll('button *, .pk-pt-win *, .pk-modal-panel *, .pk-modal *, .pk-hud-enemy *, .pk-hud-player *')) {
      if (top && !top.contains(n)) continue;
      if (!n.getClientRects().length || n.closest('details:not([open]) > :not(summary)') || (n.closest('svg') && n.tagName !== 'svg')) continue;
      if (!(n.tagName === 'IMG' || n.tagName === 'CANVAS' || box(n))) continue;
      const c = st(n); if (!c.vis || c.pos === 'absolute' || c.pos === 'fixed' || c.tr !== 'none') continue;
      const r = n.getBoundingClientRect(); if (r.width < 2 || r.height < 2) continue;
      for (let q = n.parentElement; q && q !== host; q = q.parentElement) {
        const d = st(q);
        if (/auto|scroll|hidden|clip/.test(d.ox + d.oy)) {
          const R = q.getBoundingClientRect();
          if (/hidden|clip/.test(d.ox) && (r.right - R.right > 1.5 || R.left - r.left > 1.5) && n.tagName !== 'IMG' && n.tagName !== 'CANVAS') add('칸잘림', n, `${name(q)} ${(r.right - R.right).toFixed(1)}/${(R.left - r.left).toFixed(1)}`);
          break;
        }
        if (d.pos === 'absolute' || d.pos === 'fixed') { if (!box(q)) break; }
        if (box(q)) {
          const R = q.getBoundingClientRect(); const b = d.bw;
          const dx = Math.max(r.right - (R.right - b[1]), R.left + b[3] - r.left); const dy = Math.max(r.bottom - (R.bottom - b[2]), R.top + b[0] - r.top);
          if (dx > 1.2 || dy > 1.2) add('칸 밖으로', n, `${name(q)} 가로${dx.toFixed(1)} 세로${dy.toFixed(1)}`);
          break;
        }
        if (d.pos === 'absolute' || d.pos === 'fixed') break;
      }
    }
  }
  try { scan(); } finally { spread.remove(); }
  return [...found];
}
