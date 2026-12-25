/** Progress on the place the player stands on, untouched. A leaf: read by state.mjs and by the save migrations. */
export function createEmptyStageProgress() {
  return {
    dialogueIdx: 0,
    afterDialogueIdx: 0,
    wildWins: 0,
    wildSteps: 0,
    trainerIdx: 0,
    bossDone: false,
    rivalDone: false,
    wildBossDone: false,
    rewardClaimed: false,
  };
}
