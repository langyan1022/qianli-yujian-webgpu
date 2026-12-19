// Vite replaces SSR at compile time. This keeps the CPU geometry fixtures
// used by the Node scene audits out of all browser chunks, even when a
// character pack is missing or decoding has not finished yet.
export const renderedWorld = import.meta.env?.SSR === false || typeof window !== 'undefined';
