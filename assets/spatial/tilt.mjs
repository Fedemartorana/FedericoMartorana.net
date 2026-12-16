const delta=(v,o)=>((v-o+540)%360)-180;
export function tiltOffset(beta,gamma,origin,angle){
  const x=delta(gamma,origin.gamma),y=-delta(beta,origin.beta),r=angle*Math.PI/180;
  return [-(x*Math.cos(r)+y*Math.sin(r)),y*Math.cos(r)-x*Math.sin(r)].map(v=>Math.max(-1,Math.min(1,v/22)) || 0);
}
export function createTilt({onPose, onReady, onUnavailable}) {
  let origin = null, timer = 0, listening = false;
  let permission = 'unknown';

  function stop() {
    clearTimeout(timer);
    window.removeEventListener('deviceorientation', move);
    origin = null;
    listening = false;
  }

  function move(e) {
    if (!listening || document.hidden || !Number.isFinite(e.beta) || !Number.isFinite(e.gamma)) return;
    const angle = screen.orientation?.angle ?? window.orientation ?? 0;
    if (!origin || origin.angle !== angle) {
      origin = {beta:e.beta, gamma:e.gamma, angle};
      clearTimeout(timer);
      permission = 'granted';
      onReady();
    }
    onPose(tiltOffset(e.beta, e.gamma, origin, angle));
  }

  function start() {
    stop();
    if (!isSecureContext || !window.DeviceOrientationEvent || permission === 'denied') {
      onUnavailable();
      return;
    }
    // A previous grant can deliver samples immediately without another prompt.
    listening = true;
    window.addEventListener('deviceorientation', move, {passive:true});
    timer = setTimeout(() => {
      if (listening && !origin) onUnavailable();
    }, 3500);
  }

  function needsPermission() {
    return listening && !origin && permission === 'unknown' &&
      typeof window.DeviceOrientationEvent?.requestPermission === 'function';
  }

  async function requestAccess() {
    if (!needsPermission()) return;
    permission = 'pending';
    try {
      // Invoke synchronously in the gesture handler, before the first await.
      const result = await window.DeviceOrientationEvent.requestPermission();
      permission = result === 'granted' ? 'granted' : 'denied';
    } catch {
      permission = 'unknown';
    }
    if (!listening || document.hidden || origin) return;
    // Reattach after a grant. Some browsers ignore pre-grant listeners.
    if (permission === 'granted') start();
    else {
      if (permission === 'denied') stop();
      onUnavailable();
    }
  }

  return {start, stop, needsPermission, requestAccess};
}
