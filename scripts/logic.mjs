// Pure decisions, no Foundry calls (tested in tests/logic.test.mjs).

/** Chat pruning waits until the world is this many messages over the limit, so it deletes in batches, not one per roll. */
export const SLACK = 20;

/**
 * Which chat messages to delete so the world keeps only the newest `keep`.
 * @param {{id:string,timestamp:number}[]} messages
 * @returns {string[]} ids, oldest first; empty while within keep + slack
 */
export function messagesToPrune(messages, keep, slack = SLACK) {
  if (!(keep > 0) || messages.length <= keep + slack) return [];
  const sorted = [...messages].sort((a, b) => (a.timestamp ?? 0) - (b.timestamp ?? 0));
  return sorted.slice(0, sorted.length - keep).map(m => m.id);
}

/**
 * Which rendered chat cards to drop from the top of the sidebar so it shows at most `cap`.
 * @param {string[]} renderedIds  ids in the order they appear in the log, oldest (top) first
 */
export function cardsToTrim(renderedIds, cap) {
  if (!(cap > 0) || renderedIds.length <= cap) return [];
  return renderedIds.slice(0, renderedIds.length - cap);
}

/**
 * Combats nobody will come back to: their scene is gone, or they never started and have nobody in them.
 * The combat in progress is never touched.
 * @param {{id:string,scene:?string,started:boolean,combatants:number,active:boolean}[]} combats
 * @param {Set<string>} sceneIds
 */
export function staleCombats(combats, sceneIds) {
  return combats.filter(c => !c.active && ((c.scene && !sceneIds.has(c.scene)) || (!c.started && c.combatants === 0))).map(c => c.id);
}

/** Split into chunks so a big first prune doesn't freeze the table. */
export function chunks(list, size) {
  const out = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}
