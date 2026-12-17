// Talking and waving are separate inputs. A slow frame can put X and Y
// on the same simulation tick. Only debounce repeats of the same input.
export function replyCooldown(seconds) {
  let talked = -Infinity, waved = -Infinity;
  function reset() {
    talked = waved = -Infinity;
  }
  function accept(now, wave) {
    if (now < talked || now < waved) reset();
    if (now - (wave ? waved : talked) < seconds) return false;
    if (wave) waved = now;
    else talked = now;
    return true;
  }
  return { accept, reset };
}
