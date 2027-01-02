import { test, expect } from '@playwright/test';
import { expectNoOverflow, gameData, openJohto } from './games-kit.mjs';

const { stages } = gameData('kanto_story');
const stage = (id) => stages.find((s) => s.id === id);
const slugs = (list) => (list || []).map((i) => i.slug);

test('관동 첫 장면은 성별과 이름, 라이벌 이름을 묻고 확인한 뒤 태초마을로 나간다', () => {
  const { dialogues } = stage('kt01_pallet_town');
  // RG-06: Oak forgets the name of his grandson and asks for it, as in the original. The number of lines stays 34: saves keep the line they were on.
  expect(dialogues).toHaveLength(34);
  expect(dialogues.filter((l) => l.ask).map((l) => l.ask)).toEqual(['gender', 'playerName', 'rivalName']);
  const asked = dialogues.findIndex((l) => l.ask === 'playerName');
  expect(dialogues[asked + 1].choices.map((c) => c.back)).toEqual([undefined, 2]);
  const rival = dialogues.findIndex((l) => l.ask === 'rivalName');
  expect([dialogues[rival].text, dialogues[rival + 1].text]).toEqual(['...어디 보자? 이름이 뭐였더라?', '그래 생각났다! {rival}! 그런 이름이었지!']);
  expect(dialogues[rival + 1].choices.map((c) => c.back)).toEqual([undefined, 1]);
  expect(JSON.stringify(dialogues.slice(0, rival + 1))).not.toContain('{rival}');
  const { config } = gameData('kanto_world');
  expect([config.intro.fields, config.text.introRivalLabelKo]).toEqual([['gender', 'playerName', 'rivalName'], '라이벌의 이름']);
  expect(dialogues.filter((l) => l.sceneCut).map((l) => l.sceneCut)).toEqual(['태초마을\n우리 집', '태초마을\n마을 어귀']);
  for (const equals of ['male', 'female']) expect(dialogues.some((l) => l.speaker === 'mom' && l.when?.equals === equals)).toBe(true);
});

test('연구소에서 그린은 내가 고르지 않은 상성 좋은 스타팅으로 겨룬다', () => {
  const { starterRival, scenes } = stage('kt01_oaks_lab');
  const first = Object.fromEntries(Object.entries(starterRival).map(([k, r]) => [k, r.party.map((m) => [m.key, m.level])]));
  expect(first).toEqual({ bulbasaur: [['4', 5]], charmander: [['7', 5]], squirtle: [['1', 5]] });
  for (const k of ['rival', 'rivalWon', 'rivalLost']) expect(scenes[k].length).toBeGreaterThan(0);
});

test('전해줄물건을 맡아 오박사님께 건네면 몬스터볼 5개와 타운맵, 학습장치를 받는다', () => {
  expect(slugs(stage('kt01_viridian_city').rewardItems)).toEqual(['oaks-parcel']);
  const parcel = stage('kt01_oaks_parcel');
  expect(slugs(parcel.consumeItems)).toEqual(['oaks-parcel']);
  expect(parcel.rewardItems).toEqual([{ slug: 'poke-ball', qty: 5 }, { slug: 'town-map', qty: 1 }, { slug: 'exp-share', qty: 1 }]);
  expect(parcel.unlockMartTier).toBe(1);
});

test('달맞이산 화석은 고른 하나만 받고 두 고르기는 서로 오갈 수 있다', () => {
  const { afterDialogues, variants } = stage('kt03_mt_moon');
  const picks = afterDialogues.filter((l) => l.choices);
  expect(picks.map((l) => l.choices[0].set.value)).toEqual(['140', '138']);
  expect(picks[1].choices[1].back).toBe(1);
  expect(picks[1].when).toEqual({ path: 'kanto.fossil', not: '140' });
  expect(variants.by).toBe('kanto.fossil');
  expect(slugs(variants.map['138'].rewardItems)).toEqual(['helix-fossil']);
  expect(slugs(variants.map['140'].rewardItems)).toEqual(['dome-fossil']);
  expect(variants.map.default.rewardItems).toEqual([]);
});

for (const [width, height] of [[390, 844], [320, 640]]) {
  test(`폰 ${width}px: 라이벌의 이름 칸이 화면 안에 들어오고, 적은 이름으로 이야기가 이어진다`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const { errors, at, region } = await openJohto(page, { key: 'dc-game:pokemon:kanto-rival' });
    const dialogueIdx = stage('kt01_pallet_town').dialogues.findIndex((l) => l.ask === 'rivalName');
    await at('kt01_pallet_town', { championCleared: false, nationalDex: false, badges: [], hms: [], completedStages: [], party: [], starterKey: null, starterSlug: null, stageProgress: { dialogueIdx } }, 'kanto');
    const field = page.getByLabel('라이벌의 이름');
    const answer = page.locator('[data-pk-action="answer"]');
    await expect(field).toBeVisible();
    await expectNoOverflow(page);
    for (const node of [field, answer, page.locator('.pk-intro-field span')]) {
      const box = await node.boundingBox();
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(width);
      expect(box.y + box.height).toBeLessThanOrEqual(height);
    }
    if (process.env.PK_SHOTS_DIR) await page.screenshot({ path: `${process.env.PK_SHOTS_DIR}/kanto-rival-name-${width}.png` });
    // The longest name that fits the field.
    await field.fill('가나다라마바사아자차카타');
    await answer.click();
    await expect(page.locator('.pk-dialogue')).toContainText('그런 이름이었지');
    await expectNoOverflow(page);
    expect((await region('kanto')).rivalName).toBe('가나다라마바사아자차카타');
    expect(errors).toEqual([]);
  });
}
