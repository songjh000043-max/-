import { expect, test } from '@playwright/test';
import { openFromMenu } from './games-kit.mjs';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

// Wording rules of the game: fixed terms, no unresolved particles, official names.
const HERE = dirname(fileURLToPath(import.meta.url));
const GAME = join(HERE, '../../public/v2/games/pokemon');

function walk(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === 'assets' ? [] : walk(path);
    return /\.(mjs|json|css|html)$/.test(entry.name) ? [path] : [];
  });
}
const FILES = walk(GAME).map((path) => ({ name: relative(GAME, path), text: readFileSync(path, 'utf8') }));

/** `file: …context…` of every match, so a failure names the line to fix. */
function hits(re, { skip = () => false, strip = (text) => text } = {}) {
  const out = [];
  for (const file of FILES) {
    if (skip(file.name)) continue;
    const text = strip(file.text, file.name);
    for (const m of text.matchAll(re)) out.push(`${file.name}: ${text.slice(Math.max(0, m.index - 20), m.index + m[0].length + 12).replace(/\s+/g, ' ')}`);
  }
  return out;
}
// Comments may quote the bracket forms; strings on screen may not.
const noComments = (text, name) => (/\.json$/.test(name) ? text : text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, ''));

test('용어: 숨김·비전스킬·오곤·강함을 본다·전국 은행이 어느 파일에도 없다', () => {
  expect(FILES.length).toBeGreaterThan(40);
  expect(FILES.some((f) => f.name === 'data/sinnoh_story.json') && FILES.some((f) => f.name === 'data/sinnoh_world.json')).toBe(true);
  expect(hits(/숨김/g)).toEqual([]);
  expect(hits(/비전 ?스킬/g)).toEqual([]);
  expect(hits(/오곤/g)).toEqual([]);
  expect(hits(/강함을 본다/g)).toEqual([]); // 능력치 보기
  expect(hits(/전국 은행/g)).toEqual([]); // 전국 PC
});

test('조사: 자리표시가 그대로 남은 글과 받침을 무시하고 붙인 조사가 없다', () => {
  const bracket = /이\(가\)|가\(이\)|\(이\)가|은\(는\)|는\(은\)|을\(를\)|를\(을\)|과\(와\)|와\(과\)|로\(으로\)|으로\(로\)|\(으\)로/g;
  expect(hits(bracket, { skip: (name) => name === 'engine/josa.mjs', strip: noComments })).toEqual([]);
  // `${name}은 …` in a template string: the particle has to come from withJosa.
  const glued = /\$\{[^`\n]*\}[」』)]?(?:이|가|을|를|은|는|와|과|로|으로)(?=[ ,.!?…~`'])/g;
  expect(hits(glued, { skip: (name) => !name.endsWith('.mjs'), strip: noComments })).toEqual([]);
});

test('조사: 이야기 속 이름 뒤의 조사는 이름의 받침을 따른다', async () => {
  const { formatStoryText } = await import('../../public/v2/games/pokemon/engine/story.mjs');
  const line = '{player}는 {player}가 {player}를 {player}와 왔다. {player}잖아! {player}로군. {player}도';
  expect(formatStoryText(line, { playerName: '지훈' }, {})).toBe('지훈은 지훈이 지훈을 지훈과 왔다. 지훈이잖아! 지훈이로군. 지훈도');
  expect(formatStoryText(line, { playerName: '재효' }, {})).toBe('재효는 재효가 재효를 재효와 왔다. 재효잖아! 재효로군. 재효도');
});

test('용어: 배지 8종과 비전기술 이름이 정해진 표기다', () => {
  const rules = JSON.parse(FILES.find((f) => f.name === 'data/rules.json').text);
  const names = (node, key, out = []) => {
    if (Array.isArray(node)) node.forEach((child) => names(child, key, out));
    else if (node && typeof node === 'object') {
      if (Array.isArray(node[key])) out.push(...node[key].map((row) => row.nameKo));
      else Object.values(node).forEach((child) => names(child, key, out));
    }
    return out;
  };
  expect(names(rules, 'badges').slice(0, 8)).toEqual(['콜배지', '포레스트배지', '레릭배지', '코블배지', '펜배지', '마인배지', '글레이셔배지', '비콘배지']);
  expect(names(rules, 'hms')).toContain('록클라임');
  const code = { skip: (name) => /^data\/sinnoh_(story|world)\.json$/.test(name) };
  expect(hits(/렐릭배지|글레이셜배지|비컨배지|락클라임/g, code)).toEqual([]);
});

test('이름: 같은 곳을 두 이름으로 부르지 않는다', () => {
  // Left: what once slipped in. The shown name is in the comment.
  // 골풀무제철소 · 트레이너즈스쿨 · 무쇠게이트 · 봉신마을 유적 · 자전거가게 · 해변등대 · 포켓몬 뉴스 프레스 · 숲의양옥집 · 앙코르
  expect(hits(/타타라 ?제철소|무쇠터널|봉신유적|자전거숍|전망등대|포켓몬 신문사|숲의 양옥|앵콜/g, { strip: noComments })).toEqual([]);
  // The schools of Rustboro City and Aspertia City have a name of their own in the originals: 트레이너스쿨 (L-121: Unova since its people came, Wave 2-C).
  const own = (name) => /^data\/(?:hoenn|unova)_/.test(name);
  expect(hits(/트레이너 ?스쿨/g, { skip: own, strip: noComments })).toEqual([]);
  expect(hits(/트레이너즈 ?스쿨|트레이너 스쿨/g, { skip: (name) => !own(name) })).toEqual([]);
});

test('설명: 스프레이의 사람 수가 실제 규칙과 같고, 꼬리표만 적힌 기술 설명이 없다', async () => {
  const { REPEL_TRAINER_COUNTS } = await import('../../public/v2/games/pokemon/engine/state.mjs');
  const items = JSON.parse(FILES.find((f) => f.name === 'data/items.json').text);
  const people = ['', '한 명', '두 명', '세 명'];
  for (const [slug, n] of Object.entries(REPEL_TRAINER_COUNTS)) expect(items[slug].effectKo, slug).toContain(`트레이너 ${people[n]}을 이길 때까지`);
  const moves = Object.values(JSON.parse(FILES.find((f) => f.name === 'data/moves.json').text));
  const bare = /^(?:상대에게 직접 닿는(?:, [^.]+)? 기술이다|(?:베는|무는|춤추는|소리로 하는|바람을 쓰는|파동을 쓰는|주먹으로 때리는|구슬이나 폭탄을 던지는) 기술이다)\.$/;
  expect(moves.filter((m) => bare.test(m.descKo)).map((m) => m.nameKo)).toEqual([]);
});

/** Mounts the game on route 203, road not cleared: one lying item found, one hidden item still missing. */
async function open(page) {
  await page.goto(`http://127.0.0.1:${process.env.PK_PORT || '4173'}/v2/games/pokemon/data/regions.json`);
  await page.addStyleTag({ url: '/v2/style.css' });
  await page.evaluate(async () => {
    window.__pkFastAnim = true;
    document.body.innerHTML = '<div class="game-host"></div><div id="toast" hidden></div>';
    const { mount } = await import('/v2/games/pokemon/main.mjs');
    await mount(document.querySelector('.game-host'), {
      store: { key: 'dc-game:pokemon:terms-test', set() {} }, points: { balance: () => 50, spend: () => true },
    });
    const { createMon } = await import('/v2/games/pokemon/engine/pokemon.mjs');
    const debug = window.__pkDebug;
    const db = debug.getDb();
    const save = debug.getState();
    save.currentRegion = 'sinnoh';
    const ids = db.story.stages.map((s) => s.id);
    const road = 'ch01_route_202';
    Object.assign(save.regions.sinnoh, {
      started: true, starterSlug: 'turtwig', starterKey: '387', money: 9000, badges: ['1'], stageId: road,
      completedStages: ids.slice(0, ids.indexOf(road)),
      stageProgress: { dialogueIdx: 100, wildWins: 1, wildSteps: 1, trainerIdx: 1, rivalDone: true },
      metTrainers: { [road]: [0] },
      collectedItems: ['route_202_f1'], collectedHiddenItems: [],
      unlockedHMs: ['rock-smash'],
      bag: { potion: 3, 'poke-ball': 5 },
      party: [createMon(db, '387', 14, { shiny: false })],
    });
    await debug.setState(save);
  });
}

for (const width of [1280, 390]) {
  test(`도로 도구 패널 ${width}px: 숨은 도구 라벨이 한 줄로 들어가고, 가방에는 비전머신 주머니가 있다`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await open(page);
    await expect(page.locator('.pk-ctrl-road .pk-road-collect')).toHaveAttribute('data-pk-tip', /숨은 도구 \d+\/\d+/);
    await page.locator('.pk-ctrl-road .pk-road-collect').click();
    const panel = page.locator('[data-pk-modal="finds"]');
    const tags = panel.locator('.pk-road-item[data-pk-road-item-hidden="1"] .pk-road-item-tag').filter({ visible: true });
    await expect(tags.first()).toHaveText('숨은 도구');
    await expect(panel.locator('.pk-road-item[data-pk-road-item-hidden="1"]').first()).toHaveAttribute('aria-label', /숨은 도구/);
    await expect(page.locator('.pk-root')).not.toContainText(/숨김|비전 ?스킬|이\(가\)|은\(는\)|을\(를\)/);
    // One line, inside its chip (the strip itself scrolls sideways on a narrow screen).
    const boxes = await panel.locator('.pk-road-item').filter({ visible: true }).evaluateAll((chips) => chips.map((chip) => {
      const tag = chip.querySelector('.pk-road-item-tag');
      const c = chip.getBoundingClientRect();
      const t = tag?.getBoundingClientRect();
      return {
        lines: tag ? Math.round(t.height / parseFloat(getComputedStyle(tag).lineHeight)) : 1,
        inChip: !tag || (t.left >= c.left - 0.5 && t.right <= c.right + 0.5),
      };
    }));
    expect(boxes.length).toBeGreaterThan(0);
    for (const box of boxes) expect(box).toEqual({ lines: 1, inChip: true });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await tags.first().scrollIntoViewIfNeeded();
    await expect(tags.first()).toBeInViewport({ ratio: 1 });
    if (process.env.PK_SHOTS_DIR) await page.screenshot({ path: `${process.env.PK_SHOTS_DIR}/terms-road-${width}.png` });

    await page.keyboard.press('Escape');
    await openFromMenu(page, 'bag');
    const bag = page.locator('[data-pk-modal="bag"]');
    const pocket = bag.getByRole('button', { name: /비전머신/ });
    await expect(pocket).toHaveCount(1);
    await pocket.click();
    await expect(bag.locator('.pk-bagx-pocketname')).toHaveText('비전머신');
    await expect(bag).toContainText('바위깨기');
    await expect(bag).not.toContainText(/비전 ?스킬|HM\)/);
    if (process.env.PK_SHOTS_DIR) await page.screenshot({ path: `${process.env.PK_SHOTS_DIR}/terms-bag-${width}.png` });
  });
}
