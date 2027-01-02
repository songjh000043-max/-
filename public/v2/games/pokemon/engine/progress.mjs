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

/** Key items a stage hands out (`{ slug: stageId }`, its `rewardItems`). A save that cleared the stage before they were there gets them too. */
export function giveKeyItems(merged, gifts) {
  for (const [slug, id] of Object.entries(gifts)) {
    const given = merged.completedStages.includes(id) || merged.stageProgressMemo[id]?.rewardClaimed === true
      || (merged.stageId === id && merged.stageProgress.rewardClaimed === true);
    if (given && !(Number(merged.bag[slug]) > 0)) merged.bag[slug] = 1;
  }
}
