import {scrollPositionAt} from './scroll-world.js';

const KIND_LABELS = {
  'water-city': '江南望州',
  'mountain-city': '北境军州',
  city: '雄城',
  town: '县城',
  township: '乡镇',
  academy: '宋代书院',
  wuxiaWonder: '武侠奇景',
  militaryCamp: '禁厢大营',
  lighthouse: '海丝航标',
  temple: '深山古刹',
  abbey: '云霞道宫',
  pagoda: '木塔',
  flowerSea: '花海',
  stiltHome: '林居',
  peachGrove: '桃林',
  bambooGrove: '竹林',
  orchard: '果林',
  village: '村舍',
  'suburban-village': '城郊村落',
  estate: '庄院',
  'water-village': '水上村舍',
  pavilion: '亭台',
  bridge: '桥',
  'long-bridge': '长桥',
  mill: '水磨',
  weir: '渔梁',
  waterfall: '飞泉',
  field: '水田',
  ferry: '渡口',
  traveler: '行旅',
  crimsonLoong: '赤龙奇观',
};

export const CODEX_KINDS = Object.keys(KIND_LABELS);

export function createCodex({sites, storageKey = 'qianli-codex', radius = 60, onUnlock} = {}) {
  const entries = [];
  const seen = new Set();
  for (const site of sites) {
    const label = KIND_LABELS[site.kind];
    if (!label) continue;
    const key = `${site.kind}:${Math.round(site.x)}:${Math.round(site.z)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const area = scrollPositionAt(site.x);
    entries.push({
      id: `codex-${entries.length}`,
      kind: site.kind,
      label: site.name ? `${label} · ${site.name}` : `${label} · ${area.section}`,
      section: area.section,
      x: site.x,
      z: site.z,
      unlocked: false,
    });
  }
  try {
    const stored = JSON.parse(localStorage.getItem(storageKey) ?? '[]');
    if (Array.isArray(stored)) for (const id of stored) {
      const entry = entries.find(item => item.id === id);
      if (entry) entry.unlocked = true;
    }
  } catch (error) {
    /* 本地存储不可用时只在本次会话收录 */
  }

  function snapshot() {
    const groups = CODEX_KINDS.map(kind => {
      const items = entries.filter(entry => entry.kind === kind);
      return {
        label: KIND_LABELS[kind],
        total: items.length,
        unlocked: items.filter(entry => entry.unlocked).length,
        entries: items.map(entry => ({id: entry.id, label: entry.label, section: entry.section, unlocked: entry.unlocked})),
      };
    }).filter(group => group.total > 0);
    const collected = entries.filter(entry => entry.unlocked).length;
    return {collected, total: entries.length, groups};
  }

  function persist() {
    try { localStorage.setItem(storageKey, JSON.stringify(entries.filter(entry => entry.unlocked).map(entry => entry.id))); } catch (error) { /* 本地存储不可用时只在本次会话收录 */ }
  }

  function update(playerPosition) {
    if (!Array.isArray(playerPosition) || playerPosition.length < 3) return;
    for (const entry of entries) {
      if (entry.unlocked) continue;
      if (Math.hypot(playerPosition[0] - entry.x, playerPosition[2] - entry.z) > radius) continue;
      entry.unlocked = true;
      persist();
      onUnlock?.(entry, snapshot());
    }
  }

  return {entries, update, snapshot, get collected() { return entries.filter(entry => entry.unlocked).length; }};
}



