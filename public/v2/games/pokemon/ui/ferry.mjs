import { openPtMenu } from './pt_kit.mjs';

const ink = '#173756', white = '#fffbe0', foam = '#dbffff', shade = '#94c9da';

function paint(ctx, t) {
  const rect = (x, y, w, h, color) => {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x), Math.round(y), w, h);
  };
  const travel = t * t * (2 - t);
  const wave = Math.sin(16 * t);
  // 수평선에서 멀수록 크게 흐르는 수면
  for (const [y, color] of [[0,'#68baf2'],[23,'#8dd6fa'],[42,'#b1eaff'],
    [56,'#ffefc3'],[62,'#64dcdc'],[73,'#35bed0'],[89,'#169dc2'],
    [113,'#137fb3'],[139,'#11639e']]) rect(0,y,256,160-y,color);

  for (const [x,y] of [[38,22],[178,14],[236,38]]) {
    const left = x - t * 10;
    rect(left-14,y,56,4,foam);
    rect(left,y-6,32,7,foam);
    rect(left+6,y-10,15,5,foam);
    rect(left-8,y+4,58,2,'#c0e4fa');
  }
  for (const [x,y] of [[100,24],[115,18],[128,28]]) {
    for (const sign of [-1,1]) {
      rect(x+sign*2-1,y+wave,3,1,ink);
      rect(x+sign*4-1,y+wave-1,3,1,ink);
    }
    rect(x,y+wave+1,1,1,ink);
  }
  for (const [base,level,height] of [[-8,63,18],[160,63,24],[219,70,16],[28,72,12]]) {
    const x = base - travel * (level-60) * 4;
    for (let i=0; i<94; i+=2) {
      const h = Math.round(Math.sin(i*Math.PI/94)*(height+4*Math.sin(i*.17)+2*Math.cos(i*.42)));
      rect(x+i,level-h,2,h+1,level===63?'#679eb7':'#267d83');
      if (h>3) rect(x+i,level-h,2,3,level===63?'#88bdb7':'#7bbe78');
    }
    rect(x,level,94,2,'#ffdf94');
    rect(x-4,level+2,101,1,foam);
  }
  for (let i=0; i<150; i++) {
    const depth = (i*37)%86;
    const x = ((i*119 + 580 - travel*(32+depth*3))%290)-24;
    const y = 74+depth+Math.sin(i+13*t);
    rect(x,y,3+i%13,1,i%3?'#5cd2df':foam);
    if (i%5===0) rect(x+8,y+2,8,1,'#206eaa');
    if (Math.sin(i+21*t)>.96) rect(x+2,y-2,1,5,foam);
  }

  // 후미 항적과 선체 반사
  const bow = 132 + travel*116;
  const water = 115 + Math.round(wave*2);
  for (let i=0;i<7;i++) {
    rect(bow-100+i*4+wave*3,water+i*2,92-i*10,2,i%2?'#1776a4':'#165987');
  }
  for (let i=0;i<42;i++) {
    const d = (i*17+travel*195)%90;
    rect(bow-86-d,water-3+Math.sin(i*11)*(3+d/12),12-i%8,2,i%3?shade:foam);
  }

  ctx.save();
  ctx.translate(Math.round(bow)-108,water-58);
  // 마스트, 삼각기, 굴뚝
  rect(64,0,2,22,ink);
  rect(60,9,10,2,ink);
  for (let i=0;i<6;i++) rect(49+i*3,3-i*.4+wave*i/4,3,i+1,'#ed4641');
  rect(28,10,15,19,ink);
  rect(29,13,13,15,'#d84138');
  rect(30,13,6,14,'#ff8053');
  rect(29,19,13,3,white);
  // 조타실과 긴 객실
  for (const [x,y,n] of [[49,16,4],[15,28,9]]) {
    const width = n*8+5;
    rect(x,y,width,14,ink);
    rect(x+1,y+1,width-2,12,white);
    rect(x+width-6,y+1,5,12,shade);
    rect(x-2,y-1,width+4,3,ink);
    rect(x-1,y-1,width+2,1,'#4cb8bc');
    for (let i=0;i<n;i++) {
      const wx = x+3+i*8;
      rect(wx,y+4,6,6,ink);
      rect(wx+1,y+5,4,4,'#3176a1');
      rect(wx+1,y+5,3,2,'#84ecf7');
    }
  }
  rect(3,37,101,1,ink);
  for (let x=4;x<105;x+=5) if (x<15||x>91) rect(x,38,1,5,ink);
  for (let i=0;i<18;i++) {
    const left = Math.floor(i/2);
    const right = 108-Math.floor(i*i/19);
    rect(left,40+i,right-left,1,ink);
    if (i>0 && i<17) {
      rect(left+2,40+i,right-left-4,1,i<4?white:i<12?'#225681':'#e85439');
      rect(right-14,40+i,12,1,i<4?shade:i<12?'#193e64':'#b83839');
    }
  }
  for (let x=15;x<91;x+=11) {
    rect(x,45,5,5,shade);
    rect(x+1,46,3,3,ink);
  }
  for (const x of [22,72]) {
    rect(x,37,8,8,'#f05438');
    rect(x+2,37,4,8,white);
    rect(x+2,39,4,4,ink);
  }
  ctx.restore();
  for (let i=0;i<32;i++) {
    const p = (i*.37+t*6)%1;
    rect(bow-12-p*25+i%10,water-1-Math.sin(p*Math.PI)*(i%12),2+i%4,2,foam);
    rect(bow-106+i*3,water+Math.sin(i+24*t),5,2,i%3?foam:'#70dbed');
  }

  // 앞쪽 부두는 배보다 빠르게 화면 밖으로 이동
  const end = 81-travel*355;
  for (let x=end;x>-4;x-=28) {
    rect(x-6,124,8,27,ink);
    rect(x-5,125,4,21,'#955842');
    rect(x-26,119,28,12,ink);
    rect(x-25,120,26,6,'#efb665');
    rect(x-25,120,26,1,white);
    rect(x-25,127,26,3,'#995042');
    rect(x-10,108,9,15,ink);
    rect(x-9,109,7,3,'#ffd18a');
    rect(x-9,112,4,10,'#ad6544');
    rect(x-9,115,7,2,white);
  }
}

// Some embedded browsers disable Canvas 2D. Draw the same crossing as a still there.
function ferryStill() {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 256 160');
  svg.setAttribute('shape-rendering', 'crispEdges');
  let layer = svg;
  paint({
    save() { layer = document.createElementNS(ns, 'g'); svg.append(layer); },
    restore() { layer = svg; },
    translate(x, y) { layer.setAttribute('transform', `translate(${x} ${y})`); },
    fillRect(x, y, width, height) {
      const r = document.createElementNS(ns, 'rect');
      for (const [key, value] of Object.entries({ x, y, width, height, fill: this.fillStyle })) r.setAttribute(key, value);
      layer.append(r);
    },
  }, .55);
  return svg;
}

/** `outbound`: sailing away from the region's coast (the way back is mirrored). `label` names the ship. */
export function playFerry(stageEl, outbound, label) {
  if (!stageEl?.isConnected || globalThis.__pkFastAnim || document.hidden) return Promise.resolve();
  let canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 160;
  const ctx = canvas.getContext('2d');
  if (!ctx) canvas = ferryStill();
  canvas.setAttribute('class', 'pk-ferry');
  canvas.setAttribute('aria-label', label);
  canvas.style.cssText = 'position:absolute;inset:0;z-index:50;width:100%;height:100%;image-rendering:pixelated;touch-action:manipulation;cursor:pointer';
  if (!outbound) canvas.style.transform = 'scaleX(-1)';
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  // The buttons of the harbour do nothing on the way: they wait as they do before a battle.
  const controls = stageEl.closest('.game-host')?.querySelector('.pk-controls-slot');
  controls?.classList.add('pk-ctrl-wait');
  return new Promise(resolve => {
    let frame, timer, done = false;
    const observer = new MutationObserver(() => {
      if (!canvas.isConnected || canvas.parentNode !== stageEl) finish();
    });
    function finish(event) {
      event?.stopPropagation();
      if (done) return;
      done = true;
      observer.disconnect();
      clearTimeout(timer);
      cancelAnimationFrame(frame);
      document.removeEventListener('visibilitychange', finish);
      window.removeEventListener('pagehide', finish);
      canvas.removeEventListener('click', finish);
      canvas.removeEventListener('animationcancel', finish);
      controls?.classList.remove('pk-ctrl-wait');
      resolve();
      // The next place is drawn under the sea, which fades away.
      const fade = canvas.isConnected && !still && !document.hidden && canvas.animate?.([{ opacity: 1 }, { opacity: 0 }], { duration: 220, easing: 'ease-out', fill: 'forwards' });
      if (!fade) canvas.remove();
      else {
        canvas.style.pointerEvents = 'none';
        fade.onfinish = () => canvas.remove();
        fade.oncancel = fade.onfinish;
      }
    }
    const start = performance.now();
    function draw(now) {
      if (done) return;
      if (now-start >= 1800 || !canvas.isConnected) return finish();
      paint(ctx, still ? .55 : (now-start)/1800);
      if (!still) frame = requestAnimationFrame(draw);
    }
    stageEl.append(canvas);
    observer.observe(document, {childList:true, subtree:true});
    canvas.addEventListener('click', finish);
    canvas.addEventListener('animationcancel', finish);
    document.addEventListener('visibilitychange', finish);
    window.addEventListener('pagehide', finish);
    timer = setTimeout(finish, still ? 500 : 1800);
    if (ctx) draw(start);
  });
}

/**
 * The ships of a region with several harbours (`world.ferries` = `{ nameKo, ports: [{ at, labelKo }] }`), taken out of the ways of a place:
 * `{ nameKo, ways: [{ to, labelKo, unlocked, lockReasonKo, gate }], rest }`, `ways` in the order of the harbours and `rest` = every other way.
 * Without such a list, or with a single ship to take, `ways` is empty and each ship stays a way of its own in `rest`.
 * A region with several ships (`ferries.lines`) gets all of them as `ships`, one a name: `{ nameKo, ways, rest, ships: [{ nameKo, ways }] }`.
 */
export function ferryWays(ferries, gates) {
  if (ferries?.lines) return shipsOf(ferries.lines, gates);
  const ports = ferries?.ports || [];
  const sails = (g) => g.kind === 'ferry' && ports.some((p) => p.at === g.to);
  if (gates.filter(sails).length < 2) return { nameKo: '', ways: [], rest: [...gates] };
  const ways = ports.flatMap(({ at, labelKo }) => {
    const gate = gates.find((g) => sails(g) && g.to === at);
    return gate ? [{ to: at, labelKo, unlocked: gate.unlocked, lockReasonKo: gate.lockReasonKo, gate }] : [];
  });
  return { nameKo: ferries.nameKo, ways, rest: gates.filter((g) => !sails(g)) };
}

/** Lines of the same name are one ship. What flies (`ride: 'sky'`) is no ship, and a ship with a single harbour to go to keeps its own button. */
function shipsOf(lines, gates) {
  const ships = [];
  const sky = lines.filter((l) => l.ride === 'sky').flatMap((l) => l.ports.map((p) => p.at));
  let rest = gates.filter((g) => !sky.includes(g.to) && !(g.kind === 'sky' && g.direction === 'down')); // the flight up and the way down from it have a screen of their own
  for (const nameKo of new Set(lines.filter((l) => l.ride !== 'sky').map((l) => l.nameKo))) {
    const ports = new Map(lines.filter((l) => l.ride !== 'sky' && l.nameKo === nameKo).flatMap((l) => [...l.ports.map((p) => [p.at, p.labelKo]), ...(l.cabin ? [[l.cabin.at, '선실']] : [])]));
    const own = [...ports].flatMap(([to, labelKo]) => {
      const gate = rest.find((g) => g.kind === 'ferry' && g.to === to);
      return gate ? [{ to, labelKo, unlocked: gate.unlocked, lockReasonKo: gate.lockReasonKo, gate }] : [];
    });
    if (own.length < 2) continue;
    ships.push({ nameKo, ways: own });
    rest = rest.filter((g) => !own.some((way) => way.gate === g));
  }
  return { nameKo: ships[0]?.nameKo || '', ways: ships[0]?.ways || [], rest, ships };
}

/** Where to? The harbours of `ferryWays` beside the pressed button `anchor`; one without its pass says so and cannot be picked. */
export function openFerryMenu({ host, anchor, nameKo, ways, onPick, onClose }) {
  const menu = openPtMenu({
    host,
    anchor,
    label: nameKo,
    say: '어디로 갈까요?',
    rows: ways.map((way) => [way.labelKo, {
      disabled: !way.unlocked,
      dataset: { pkFerry: way.to },
      'aria-label': way.unlocked ? way.labelKo : `${way.labelKo}, ${way.lockReasonKo}`,
      onClick: () => onPick(way.gate),
    }, way.unlocked ? {} : { tail: way.lockReasonKo }]),
    onClose,
  });
  // Closed by Escape like the other lists of the board (`hubGroup`).
  menu.node.addEventListener('keydown', (ev) => {
    if (ev.key !== 'Escape') return;
    ev.stopPropagation();
    ev.preventDefault();
    menu.close();
  });
  return menu;
}
