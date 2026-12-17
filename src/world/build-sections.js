// The preview and offline tools build the same geometry in the same order
// as the game. Only the async driver yields the main thread between chunks.
export function finishBuild(work) {
  let result = work.next();
  while (!result.done) result = work.next();
  return result.value;
}

// A city reports fractions at real construction boundaries. Map those
// local milestones into its measured share of the whole landscape.
export function* buildSection(work, stage, from, to, label, detail) {
  yield {stage,percent:from,label,detail};
  let step = work.next();
  while (!step.done) {
    const [part,note] = step.value;
    yield {stage,percent:from+(to-from)*part,label,detail:note};
    step = work.next();
  }
  return step.value;
}

// Yield past the browser's paint, then start the next CPU batch straight
// away. A second animation frame would add an idle refresh to every step.
// A tab hidden while waiting for its frame must still finish loading.
export function yieldToPaintFrame() {
  return new Promise(resolve => {
    if (typeof requestAnimationFrame !== 'function' || globalThis.document?.hidden) {
      setTimeout(resolve, 0);
      return;
    }
    const fallback = setTimeout(() => {
      globalThis.cancelAnimationFrame?.(frame);
      resolve();
    }, 50);
    const frame = requestAnimationFrame(() => {
      clearTimeout(fallback);
      setTimeout(resolve, 0);
    });
  });
}
