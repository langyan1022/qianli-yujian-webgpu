import { realmCards, returnCard } from './realm-links.js';
import { smoothRamp } from './portal/flight-time.js';

// A gate's local name and the world beyond it can be different (东海尽头 → 花果山).
export function gatePlace(target) {
  return (target?.name || target?.cityLabel || '').split(/[·（]/, 1)[0].trim();
}

export function ritualPlace(target, origin) {
  if (!target) return '';
  if (origin && target.id === origin) return returnCard.label;
  return realmCards.get(target.id)?.label ?? gatePlace(target);
}

// One place name on the margin of each world. A realm can hand off part
// way through its animation, so travel describes the visible segment.
export function createRitualInscription(root) {
  let panel, title, blade, seal;
  function mount() {
    panel = document.createElement('div');
    panel.className = 'ritual-inscription';
    panel.innerHTML = `
      <strong class="ritual-dest-title" role="status"></strong>
      <span class="ritual-blade" aria-hidden="true">
        <svg viewBox="0 0 40 58" fill="none" stroke="currentColor" stroke-linejoin="round">
          <path d="M20 1l4 7-4 6-4-6zM18 12v21h4V12M18 17l4 3-4 3 4 3-4 3"/>
          <path d="M20 30C15 39 7 31 1 43l11-3 8 10 8-10 11 3c-6-12-14-4-19-13Z" fill="#d9b879" fill-opacity=".32"/>
          <path d="M20 35l3 5-3 5-3-5Z" fill="#ffefbd"/>
        </svg>
        <i></i>
      </span>
      <span class="ritual-seal" aria-hidden="true"></span>
    `;
    root.append(panel);
    title = panel.querySelector('.ritual-dest-title');
    blade = panel.querySelector('.ritual-blade');
    seal = panel.querySelector('.ritual-seal');
  }

  return function show(place, travel, phase) {
    if (!panel) mount();
    const stamp = phase === 'gather' ? '起阵' : phase === 'rainbow' ? '化虹' : '入境';
    if (title.textContent !== place) title.textContent = place;
    if (seal.textContent !== stamp) seal.textContent = stamp;
    const alpha = smoothRamp(0, .105, travel) * (1 - smoothRamp(.84, 1, travel));
    panel.style.opacity = alpha.toFixed(3);
    blade.style.setProperty('--ritual-travel', travel.toFixed(4));
  };
}
