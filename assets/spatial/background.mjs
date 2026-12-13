import {loadCloud} from './cloud-data.mjs';
import {createPointField} from './point-field.mjs?v=20261101-4';
import {createTilt} from './tilt.mjs?v=20261213-1';

const canvas = document.querySelector('#fm-point-background');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const mobileInput = matchMedia('(pointer: coarse), (hover: none)');
const tiltButton = document.createElement('button');
const status = document.createElement('span');
tiltButton.type = 'button';
tiltButton.className = 'unit00-tilt';
tiltButton.textContent = 'Enable tilt';
tiltButton.setAttribute('aria-label', 'Enable point-cloud tilt');
tiltButton.hidden = true;
status.setAttribute('role','status');

let field, motionAllowed = false, autoFallback = false, active = false;
const hasTilt = () => isSecureContext && Boolean(window.DeviceOrientationEvent);
const needsPermission = () => typeof window.DeviceOrientationEvent?.requestPermission === 'function';
const canTilt = () => Boolean(field && mobileInput.matches && !reducedMotion.matches && hasTilt());

function mountControl() {
  const controls = document.querySelector('#unit00-system .unit00-controls');
  if (controls && !tiltButton.isConnected) controls.append(tiltButton,status);
}
mountControl();
document.addEventListener('fm:unit00-ready',mountControl,{once:true});

function updateControl() {
  tiltButton.hidden = !canTilt() || active || (!needsPermission() && !autoFallback);
  tiltButton.textContent = autoFallback ? 'Retry tilt' : 'Enable tilt';
  tiltButton.setAttribute('aria-label', autoFallback ? 'Retry point-cloud tilt' : 'Enable point-cloud tilt');
}

const tilt = createTilt({
  onPose(pose) { if (canTilt() && !document.hidden) field.move(pose); },
  onReady() {
    active = true;
    tiltButton.disabled = false;
    updateControl();
    status.textContent = 'Point-cloud tilt active.';
  },
  onUnavailable() {
    active = false;
    autoFallback = true;
    tiltButton.disabled = false;
    status.textContent = 'Tilt unavailable. The point cloud is still visible.';
    updateControl();
  }
});

function stopTilt() {
  tilt.stop();
  active = false;
  tiltButton.disabled = false;
  if (field) field.neutral();
  updateControl();
}

function startAutomatically() {
  updateControl();
  if (canTilt() && !document.hidden && !autoFallback && (!needsPermission() || motionAllowed)) {
    tilt.start({requestPermission:false});
  }
}

tiltButton.addEventListener('click', () => {
  if (!canTilt()) return;
  tiltButton.disabled = true;
  status.textContent = '';
  // Run the browser's motion permission request directly within the tap on iOS.
  tilt.start({onPermissionGranted: () => {motionAllowed = true; autoFallback = false;}});
});

function fail() {
  const previous = field;
  field = null;
  stopTilt();
  previous?.dispose();
  document.body.classList.remove('fm-points-ready');
}

window.addEventListener('pointermove', event => {
  if (!field || active || reducedMotion.matches || event.pointerType !== 'mouse') return;
  field.move([event.clientX / innerWidth * 2 - 1, 1 - event.clientY / innerHeight * 2]);
}, {passive:true});
document.documentElement.addEventListener('pointerleave', () => {
  if (!active && !reducedMotion.matches) field?.move([0,0]);
});
window.addEventListener('resize', () => field?.resize());
document.addEventListener('visibilitychange', () => {
  if (document.hidden) stopTilt();
  else if (!active) startAutomatically();
  field?.visibility();
});
window.addEventListener('pagehide', () => { stopTilt(); field?.visibility(); });
window.addEventListener('pageshow', event => {
  if (event.persisted && !active) startAutomatically();
  field?.visibility();
});
for (const query of [reducedMotion,mobileInput]) {
  query.addEventListener('change', () => { stopTilt(); startAutomatically(); });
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
    field = createPointField(canvas,data,{onFailure:fail});
    canvas.dataset.cloud = data.id;
    try { sessionStorage.setItem('fm-last-cloud',data.id); } catch {}
    document.body.classList.add('fm-points-ready');
    startAutomatically();
  } catch (error) { fail(); console.warn('Spatial background unavailable:',error.message); }
  finally {clearTimeout(timeout);}
}
init();
