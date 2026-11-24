const REALMS = [
  {name: '初入江山', xp: 0, perk: '御剑初成，山河任行'},
  {name: '剑意初成', xp: 120, perk: '穿门所获剑气 +8%'},
  {name: '御风有度', xp: 320, perk: '穿门所获剑气 +16%'},
  {name: '心随笔走', xp: 650, perk: '穿门所获剑气 +24%'},
  {name: '山河在握', xp: 1100, perk: '穿门所获剑气 +32%'},
  {name: '画中仙人', xp: 1800, perk: '穿门所获剑气 +40%'},
];

export function realmOf(xp) {
  let current = REALMS[0];
  for (const realm of REALMS) if (xp >= realm.xp) current = realm;
  return current;
}

export function realmIndex(xp) {
  return REALMS.findIndex(realm => realm === realmOf(xp));
}

export function nextRealm(xp) {
  return REALMS.find(realm => realm.xp > xp) ?? null;
}

export function energyMultiplier(xp) {
  return 1 + realmIndex(xp) * .08;
}

export function createProgression({storageKey = 'qianli-cultivation'} = {}) {
  let xp = 0;
  try {
    const stored = JSON.parse(localStorage.getItem(storageKey) ?? '{"xp":0}');
    if (Number.isFinite(stored?.xp) && stored.xp >= 0) xp = stored.xp;
  } catch (error) {
    xp = 0;
  }
  const listeners = [];
  function persist() {
    try { localStorage.setItem(storageKey, JSON.stringify({xp})); } catch (error) { /* 本地存储不可用时只在一局内累计 */ }
  }
  function add(amount, source = '') {
    if (!Number.isFinite(amount) || amount <= 0) return {leveled: false, realm: realmOf(xp)};
    const before = realmOf(xp);
    xp += Math.round(amount);
    const after = realmOf(xp);
    persist();
    if (after !== before) for (const listener of listeners) listener({realm: after, previous: before, xp, source});
    return {leveled: after !== before, realm: after};
  }
  return {
    get xp() { return xp; },
    get realm() { return realmOf(xp); },
    get next() { return nextRealm(xp); },
    get multiplier() { return energyMultiplier(xp); },
    add,
    onChange(listener) { listeners.push(listener); },
    snapshot() {
      const realm = realmOf(xp), next = nextRealm(xp);
      const start = realm.xp;
      const span = next ? next.xp - start : 1;
      return {
        realm: realm.name,
        perk: realm.perk,
        xp,
        next: next?.name ?? null,
        progress: next ? Math.min(1, (xp - start) / span) : 1,
        multiplier: energyMultiplier(xp),
      };
    },
  };
}
