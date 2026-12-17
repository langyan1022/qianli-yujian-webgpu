import { createRitualInscription } from '../ritual-inscription.js';
import { FLIGHT_SECONDS, RITUAL_HANDOFF, ritualCloudOpacity } from './flight-time.js';
import { prepareCloudRenderer } from './cloud-renderer.js';

const ENTER = .244, LEAVE = .795;
const SKY = '/assets/gates/through-clouds.webp';

// A single surface in the parent document spans both sides of an iframe
// change. The departing realm controls the first half. A short tail runs
// above its successor while that scene displays the real load progress.
export function createCloudFlight(root, device) {
  const view = root.ownerDocument.defaultView;
  const layer = root.ownerDocument.createElement('div');
  layer.className = 'ritual-cloud-backdrop';
  layer.setAttribute('aria-hidden', 'true');
  layer.hidden = true;
  root.append(layer);
  const quiet = view.matchMedia('(prefers-reduced-motion: reduce)');
  let loading, gpu, disposed = false, volumetric = false;
  let tail = null, wind = 0, frames = 0;
  function prepare() {
    if (loading || disposed || quiet.matches || !device) return;
    const image = new view.Image();
    image.src = SKY;
    loading = prepareCloudRenderer(device, image).then(renderer => {
      if (disposed) renderer.dispose();
      else gpu = renderer;
    }).catch(error => {
      console.warn('穿云使用轻量光雾',error);
    });
  }
  function hide() {
    tail = null;
    wind = 0;
    if (layer.hidden) return;
    layer.hidden = true;
    layer.classList.remove('is-volume');
    gpu?.stop();
    volumetric = false;
  }
  function paint(u) {
    if (disposed) return;
    if (u <= ENTER || u >= LEAVE) {
      hide();
      return;
    }
    // Select once per passage. A delayed texture must never pop in at the
    // brightest point, or replace a reduced-motion transition halfway.
    if (layer.hidden) {
      volumetric = !!gpu && !quiet.matches;
      layer.classList.toggle('is-volume',volumetric);
      layer.hidden = false;
    }
    const cover = ritualCloudOpacity(u);
    if (volumetric) {
      try {
        gpu.draw(layer,u,cover,wind);
        frames++;
        return;
      } catch (error) {
        // A failed canvas configuration must not interrupt the map change.
        gpu.dispose();
        gpu = null;
        volumetric = false;
        layer.classList.remove('is-volume');
        console.warn('穿云切换为轻量光雾',error);
      }
    }
    layer.style.setProperty('--cloud-alpha',cover.toFixed(4));
    layer.style.setProperty('--cloud-sweep',((u-.5)*48 + wind*18).toFixed(2)+'deg');
  }
  return {
    prepare,
    hide,
    travel(u, extraSeconds = 0) {
      tail = null;
      wind += extraSeconds;
      paint(u);
    },
    // Hold a fully opaque cloud for the first frame, even if the browser
    // spent time restoring the 4K scroll buffers or parsing the next page.
    emerge() {
      tail = { u:RITUAL_HANDOFF, last:null };
      paint(RITUAL_HANDOFF);
    },
    update(now) {
      if (!tail) return;
      if (tail.last !== null) {
        tail.u += Math.min(65,Math.max(0,now-tail.last)) / (1000 * FLIGHT_SECONDS);
        paint(tail.u);
      }
      if (tail) tail.last = now;
    },
    dispose() {
      disposed = true;
      hide();
      gpu?.dispose();
      layer.remove();
    },
    get active() { return !layer.hidden; },
    get frames() { return frames; },
  };
}

// The scroll is parked while an iframe owns the camera. Send just the
// normalized launch progress so the parent can keep its surface alive
// across the cut. A directly opened realm uses its own renderer instead.
export function createRealmInscription(root, device, signal) {
  const show = createRitualInscription(root);
  const local = window.parent === window ? createCloudFlight(root, device) : null;
  if (local) {
    if (signal) signal.addEventListener('abort',local.dispose,{once:true});
    else window.addEventListener('pagehide',local.hide);
  }
  return (place, travel, phase) => {
    show(place, travel, phase);
    if (local) {
      local.prepare();
      local.travel(travel * RITUAL_HANDOFF);
    } else {
      window.parent.postMessage({type:'realm-portal-progress',travel},location.origin);
    }
  };
}
