// Shared menu silhouettes remain legible at 16 CSS pixels.
const mark=p=>`<svg class="scroll-icon" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.55" fill="none" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="${p}"/></svg>`;
const map=mark('M2 5l6-2 8 3 6-2v15l-6 2-8-3-6 2ZM8 3v15m8-12v15M3 15l3-4 3 2 4-5 3 4 3-2 2 3');
const walk=mark('M10 6c-.5-4-6-3-6 3l1 4 5-1ZM5 16l5-1-.1 2a2.5 2.5 0 0 1-4.8.5ZM15 10c-2-5 4-6 5 0l.4 5-5-.4ZM15 17.3l5 .7-.5 2a2.4 2.4 0 0 1-4.7-.8Z');
const air=mark('M2 17c4 0 8-6 12-4s6 0 6-2c0-3-4-3-4-1M2 13c3-1 4-5 7-5s4-4 2-5-4 0-4 2M6 20c5.5-4 9-1 12-1s4-2 4-2');
const menu=mark('M4.5 3h14a2 2 0 0 1 2 2v14a2 2 0 1 1-2-2h-14a2 2 0 0 0-2 2V5a2 2 0 0 1 2-2Zm-2 16a2 2 0 0 0 2 2h14M7 8h9M7 12h6');
export {map,walk,air,menu};
