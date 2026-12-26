/**
 * `모험하기`: whom the player runs into on a road. One button for wild Pokémon, the trainers who have to be beaten and those who
 * are only there now and then (`extraTrainers` with a condition). With a spray on (`wildOff`) only trainers are left. Pure, no DOM.
 */

/** Somebody met by choice steps up instead of a wild Pokémon this often. */
const EXTRA_CHANCE = 0.3;
/** Long roads: whoever still has to be beaten comes twice as often as a wild Pokémon. */
const MUST_CHANCE = 2 / 3;
/** A trainer who won before does not stop the player at every step: the road goes on being a road. */
const AGAIN_CHANCE = 0.5;

/**
 * `phase` of the stage summary; `beside`: the trainer whose turn it is is one of `extraTrainers`, who have no `wildNeed` of their own.
 * `extras` = trainers met by choice (`waitingTrainers`): they come once nobody has to be beaten any more.
 * Returns `{ kind: 'story' | 'wild' | 'none' }` or `{ kind: 'extra', extra }`. `story` = the trainer whose turn it is.
 */
export function nextMeeting({ phase, faced = false, beside = false, extras = [], hasWild = true, wildOff = false, rng = Math.random }) {
  const wild = hasWild && !wildOff;
  if (phase === 'trainer') return { kind: !wild || (!faced && !beside) || rng() < (beside ? MUST_CHANCE : AGAIN_CHANCE) ? 'story' : 'wild' };
  // The spray skips the wild Pokémon in front of the next trainer.
  if (phase === 'wild') return { kind: wild ? 'wild' : 'story' };
  if (extras.length && (!wild || rng() < EXTRA_CHANCE)) return { kind: 'extra', extra: extras[0] };
  if (wild) return { kind: 'wild' };
  return { kind: 'none' };
}
