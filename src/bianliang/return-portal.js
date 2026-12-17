import {createRealmPortal} from '../realm-portal.js';
import { TELEPORT_FORMATION_SPECS } from '../teleport-formations.js';

const capital = TELEPORT_FORMATION_SPECS.find(spec => spec.id === 'bianliang');
export function createBianliangPortal(options) {
  return createRealmPortal({...options,realmId:'bianliang', nearOnly:true});
}

export function createStandalonePortalPicker(onSelect, signal) {
  const dialog = document.createElement('dialog');
  dialog.className = 'bl-pause-card';
  dialog.setAttribute('aria-labelledby', 'bl-destination-title');
  dialog.innerHTML = `<h2 id="bl-destination-title">宣德门 · 乾坤金阵</h2>
    <p class="bl-pause-sub">选择去处，随金龙破云出京</p>
    <button class="bl-pause-btn primary" autofocus>留在汴京　Esc</button>`;
  dialog.querySelector('button').onclick = () => dialog.close();
  for (const spec of TELEPORT_FORMATION_SPECS) {
    const button = document.createElement('button');
    button.className = 'bl-pause-btn';
    button.textContent = spec === capital ? '返回千里江山大画卷' : spec.name;
    button.onclick = () => {
      dialog.close();
      onSelect(spec.id);
    };
    dialog.appendChild(button);
  }
  document.body.appendChild(dialog);
  signal.addEventListener('abort', () => dialog.remove(), { once: true });
  return dialog;
}
