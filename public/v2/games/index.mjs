// 게임 목록 — 게임 채팅이 관리한다. 게임을 추가하면 여기에 한 줄.
// entry는 이 폴더 기준 경로, 그 모듈은 `export function mount(host, api)`를 내보낸다 (BRIDGE.md 참고).
// 예: {id:'pokemon', name:'포켓몬', entry:'./pokemon/main.mjs'}
// 포켓몬의 entry가 이 파일인 까닭: 이미 받아 둔 파일이라, 누르는 순간 서버의 저장과 게임 파일을 함께 부를 수 있다 (아래 mount).
export const GAMES=[{id:'pokemon', name:'포켓몬', entry:'./index.mjs'}];

/** Every module of the game. Asked for at once instead of file by file as each names the next. `games-pokemon-open.spec.mjs` keeps it true. */
export const POKEMON_MODULES = {
  engine: 'adventure alph_ruins amity apricorn avenue bag_order battle battleground battlezone berries bug_contest charms clock cloud daycare '
    + 'device_save exchange finds fishing form_change frigate frontier game_corner gifts guide gym_floors gym_kind_directed_rides gym_kind_lily_pads gym_kind_wind_gusts gym_locks gym_machines gym_puzzle gym_registry gym_route headbutt hollow honey infinity_tower item_sources josa kanto_puzzle looks machines medals mega '
    + 'migrate migrate_hoenn migrate_johto migrate_kanto migrate_sinnoh migrate_unova people poffin points pokeathlon pokemon pokerus progress pwt radar region region_contract '
    + 'region_hoenn region_johto region_kanto region_unova resort roam rocket_trap rotation safari speed state story story_review sunken_ruins town_services trainer_tower trainers trick_rooms underground wild',
  ui: 'alph_ruins alph_ruins_style amity apricorn apricorn_style assets avenue battle_controls battleground battlezone berries bridge_scene '
    + 'bug_contest dungeon_puzzle dungeon_puzzle_style exchange ferry field_tools finds fishing form_change frontier game_corner gifts gym_kind_directed_rides gym_kind_lily_pads gym_kind_wind_gusts gym_paint gym_paint_flat gym_paint_more gym_paint_pool gym_puzzle gym_puzzle_style habitats honey '
    + 'hollow hub infinity_tower medals menu_kit menus people poffin poffin_kit pokeathlon pokeathlon_style present pt_bag pt_bag_style pt_card pt_card_style pt_detail '
    + 'pt_detail_style pt_dex pt_dex_style pt_fac pt_fac_style pt_fly pt_fly_style pt_hub pt_hub_style pt_intro pt_intro_style pt_item_dex '
    + 'pt_kit pt_kit_style pt_learn pt_move pt_party pt_party_style pt_pc pt_pc_style pt_windows pt_windows_style pwt radar resort road_paint road_scene rocket_trap '
    + 'regi_seal safari save_gate seasons seeker shiny_show soaring soot_glass stage stage_show start_menu story_review town_map town_paint town_services trainer_tower trainers underground wild',
};

let opened = false;
/** Opens Pokémon. The first time on a page nothing waits for anything else: the save, the code, the style and the data are asked for together. */
export async function mount(host, api) {
  const base = new URL('./pokemon/', import.meta.url);
  let early = null;
  if (!opened) {
    opened = true;
    early = api?.cloud?.load?.() ?? null;
    early?.catch?.(() => {}); // told by whoever waits for it
    for (const [dir, names] of Object.entries(POKEMON_MODULES)) {
      for (const name of names.split(' ')) {
        const link = document.createElement('link');
        link.rel = 'modulepreload';
        link.href = new URL(`${dir}/${name}.mjs`, base).href;
        document.head.append(link);
      }
    }
    import('./pokemon/engine/region.mjs').then((m) => m.loadShared()).catch(() => {});
  }
  const game = await import('./pokemon/main.mjs');
  return game.mount(host, api, { early });
}
