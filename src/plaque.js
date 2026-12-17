// Names, trade labels and dialogues stay in reading order. Reorder glyphs
// only when painting the sign, never by mirroring the texture or its UVs.
export function plaqueGlyphs(text, vertical = false) {
  const glyphs = Array.from(text);
  return vertical ? glyphs : glyphs.reverse();
}
