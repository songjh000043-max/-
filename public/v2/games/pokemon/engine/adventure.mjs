/**
 * `모험하기`: whom the player runs into on a road. One button for wild Pokémon, the trainers of the story and those who
 * stand beside them (`extraTrainers`). With a spray on (`wildOff`) only trainers are left. Pure, no DOM.
 */

/** Somebody beside the story steps up instead of a wild Pokémon this often. */
const EXTRA_CHANCE = 0.3;
/** A trainer who won before does not stop the player at every step: the road goes on being a road. */
const AGAIN_CHANCE = 0.5;

/**
 * `phase` of the stage summary, `extras` = trainers still to be met (`waitingTrainers`).
 * Returns `{ kind: 'story' | 'wild' | 'none' }` or `{ kind: 'extra', extra }`. `story` = the trainer whose turn it is.
 */
export function nextMeeting({ phase, faced = false, extras = [], hasWild = true, wildOff = false, rng = Math.random }) {
  const wild = hasWild && !wildOff;
  if (phase === 'trainer' && (!faced || rng() < AGAIN_CHANCE)) return { kind: 'story' };
  // The spray skips the wild Pokémon in front of the next trainer.
  if (phase === 'wild' && !wild) return { kind: 'story' };
  if (extras.length && (!wild || rng() < EXTRA_CHANCE)) return { kind: 'extra', extra: extras[0] };
  if (wild) return { kind: 'wild' };
  return { kind: phase === 'trainer' ? 'story' : 'none' };
}
