import {loadCloud} from './cloud-data.mjs';
import {createPointField} from './point-field.mjs?v=20261216-mobilehd1';
import {createTilt} from './tilt.mjs?v=20261216-tilt2';

const canvas = document.querySelector('#fm-point-background');
const hero = document.querySelector('.hero');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const mobileInput = matchMedia('(pointer: coarse), (hover: none)');
let previousMouse = null;
let field, tiltActive = false, touchStart = null, lastMouse = -Infinity;
const clamp = value => Math.max(-1, Math.min(1, value));
const canMove = () => field && !reducedMotion.matches && !document.hidden;
const tilt = createTilt({
  onReady() { tiltActive = true; touchStart = null; },
  onPose(pose) {
    if (canMove() && !touchStart && performance.now() - lastMouse > 1200) field.move(pose);
  },
  onUnavailable() { tiltActive = false; }
});

function stopTilt() {
  previousMouse = null;
  tilt.stop();
  tiltActive = false;
  touchStart = null;
  field?.neutral();
}

function startAutomatically() {
  if (canMove() && mobileInput.matches) tilt.start();
}

function fail() {
  const previous = field;
  field = null;
  stopTilt();
  previous?.dispose();
  document.body.classList.remove('fm-points-ready');
}

window.addEventListener('pointermove', event => {
  if (!canMove() || event.pointerType !== 'mouse') return;
  const {clientX:x, clientY:y, timeStamp:t} = event;
  const from = previousMouse;
  if (from && x === from.x && y === from.y) return;
  previousMouse = {x,y,t};
  lastMouse = performance.now();
  // Position controls perspective, velocity controls only local displacement.
  field.move([2*x / innerWidth - 1, 1 - 2*y / innerHeight], true);
  if (!from) return;
  // A pause between gestures is not part of the next gesture's travel time.
  const dt = t - from.t;
  const ms = dt > 120 ? 16 : Math.max(1,dt);
  field.stroke(x,y,(x - from.x) / ms,(y - from.y) / ms);
}, {passive:true});
function releaseMouse() {
  previousMouse = null;
  lastMouse = -Infinity;
  if (canMove() && !tiltActive) field.move([0,0]);
}
document.documentElement.addEventListener('pointerleave', releaseMouse);
window.addEventListener('blur', releaseMouse);

// A touch fallback works even where the browser withholds motion data.
window.addEventListener('touchstart', event => {
  if (!canMove() || tiltActive || event.touches.length !== 1 ||
      event.target.closest?.('a,button,input,textarea,select,dialog')) {
    touchStart = null;
    return;
  }
  const t = event.touches[0];
  touchStart = {id:t.identifier,x:t.clientX,y:t.clientY,dragging:false,
    start:event.timeStamp, tap:hero.contains(event.target) && tilt.needsPermission()};
}, {passive:true});
window.addEventListener('touchmove', event => {
  if (!canMove() || tiltActive || !touchStart || event.touches.length !== 1) return;
  const t = event.touches[0];
  if (t.identifier !== touchStart.id) return;
  const dx = t.clientX - touchStart.x, dy = t.clientY - touchStart.y;
  if (Math.hypot(dx,dy) >= 10) touchStart.tap = false;
  if (!touchStart.dragging) {
    if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) {touchStart = null; return;}
    if (Math.abs(dx) < 10) return;
    touchStart.dragging = true;
  }
  field.move([clamp(dx / 100), clamp(-dy / 100)]);
}, {passive:true});
for (const type of ['touchend','touchcancel']) window.addEventListener(type, event => {
  const end = event.changedTouches[0];
  // Request directly inside the activating touchend, before any async work.
  const tapped = type === 'touchend' && touchStart?.tap && end?.identifier === touchStart.id &&
    event.timeStamp - touchStart.start < 600 && Math.hypot(end.clientX - touchStart.x, end.clientY - touchStart.y) < 10;
  if (touchStart?.dragging && canMove() && !tiltActive) field.move([0,0]);
  touchStart = null;
  if (tapped && canMove()) tilt.requestAccess();
}, {passive:true});

window.addEventListener('resize', () => field?.resize());
document.addEventListener('visibilitychange', () => {
  if (document.hidden) stopTilt();
  field?.visibility();
  if (!document.hidden) startAutomatically();
});
window.addEventListener('pagehide', () => { stopTilt(); field?.visibility(true); });
window.addEventListener('pageshow', event => {
  if (event.persisted) startAutomatically();
  field?.visibility();
});
for (const query of [reducedMotion,mobileInput]) {
  query.addEventListener('change', () => { stopTilt(); field?.setReducedMotion(reducedMotion.matches); startAutomatically(); });
}

async function init() {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(),15000);
  try {
    let previous;
    try { previous = sessionStorage.getItem('fm-last-cloud'); } catch {}
    const data = await loadCloud(new URL('../point-clouds/manifest.json',import.meta.url),controller.signal,{
      requested:new URLSearchParams(location.search).get('cloud'), previous
    });
    field = createPointField(canvas,data,{onFailure:fail,reduced:reducedMotion.matches});
    canvas.dataset.cloud = data.id;
    try { sessionStorage.setItem('fm-last-cloud',data.id); } catch {}
    document.body.classList.add('fm-points-ready');
    startAutomatically();
  } catch (error) { fail(); console.warn('Spatial background unavailable:',error.message); }
  finally {clearTimeout(timeout);}
}
init();
