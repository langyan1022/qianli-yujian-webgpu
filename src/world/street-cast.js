// A person belongs to one troupe before streaming starts. The street graph,
// opening hours and arrival order of the assets must not change that identity.
export function streetCast(groups, wardrobe, build) {
  const troupes = [];
  for (const { role, list, cap } of groups) {
    const cfg = wardrobe[role];
    const choices = cfg.split ?? [cfg];
    const parts = choices.map(spec => ({ role, list: [], spec, choices, accumDt: 0 }));
    for (let i = 0; i < list.length; i++) parts[i % parts.length].list.push(list[i]);
    for (const part of parts) {
      if (!part.list.length) continue;
      part.cap = Math.min(cap, part.list.length);
      troupes.push(part);
    }
  }
  groups.splice(0, groups.length, ...troupes);

  return streamCast(troupes,build);
}

// Village trades are assigned by the job at their destination. They
// already have a specific costume, so skip the street's round-robin split.
export function streamCast(troupes, build) {
  // The loader delivers cumulative snapshots. Claim each group synchronously
  // and publish it only when its real walking mesh has finished compiling.
  // On missing files the final pass may borrow another suit of the same role.
  let queue = Promise.resolve();
  return function accept(pack, final = false) {
    for (const group of troupes) {
      if (group.pending || group.mesh) continue;
      const available = s => pack[s.id]?.geometry;
      const spec = available(group.spec) ? group.spec : final && group.choices.find(available);
      if (!spec) continue;
      group.pending = true;
      queue = queue.then(async () => {
        try {
          const finished = await build(group, spec, pack[spec.id]);
          if (finished) Object.assign(group, finished, {
            archetypeId: spec.id, scaleMul: spec.scaleMul, tintStrength: spec.tintStrength,
          });
        } catch (error) {
          console.warn('[街市人物]', spec.id, error);
        } finally {
          group.pending = false;
        }
      });
    }
    return queue;
  };
}
