const vertex = `
attribute vec4 point;
uniform vec2 viewport, eye;
uniform highp vec2 sampleGrid;
uniform float aspect, pixelRatio, motionScale, strength;
uniform vec2 centre, direction;
varying float tone;

// A stable seed keeps individual grains on continuous trajectories.
vec3 seeds(vec2 p) {
  vec3 q = fract(p.xyx * vec3(443.897, 397.297, 491.187));
  q += dot(q, q.yzx + 19.19);
  return fract((q.xxy + q.yzz) * q.zyx);
}
void main() {
  vec2 coord = point.xy;
  if (sampleGrid.x > 0.0) {
    // Each cloud has one jittered sample per cell. Reduce the jitter only
    // when the portrait crop magnifies the gaps between neighbouring cells.
    vec2 cell = (floor(coord * sampleGrid) + .5) / sampleGrid;
    coord = mix(cell, coord, .58);
  }
  vec2 uv = vec2(coord.x * 2.0 - 1.0, 1.0 - coord.y * 2.0);
  float depth = 1.0 + (1.0 - point.z) * 3.5;
  vec2 camera = eye * motionScale;
  vec2 projected = uv * vec2(aspect, 1.0) + camera * (1.0 / 2.8 - 1.0 / depth);
  float screenAspect = viewport.x / viewport.y;
  float cover = max(1.0, screenAspect / aspect) * 1.06;
  vec2 position = projected * vec2(cover / screenAspect, cover);
  float size = 1.86 + point.z * .77;
  if (sampleGrid.x > 0.0) {
    float pitch = viewport.y * cover / sampleGrid.y;
    size = pitch * (1.78 + .12 * point.z);
  }
  tone = .035 + .73 * pow(point.w, .88);

  if (strength > 0.0) {
    // Resolve the gesture along/across its direction, in screen coordinates.
    vec2 scale = min(viewport.x, viewport.y) / viewport;
    vec2 local = (position - centre) / scale;
    vec2 side = vec2(-direction.y, direction.x);
    vec3 grain = seeds(point.xy);
    float z = point.z - .5;
    float along = dot(local,direction);
    float across = dot(local,side);
    // Offset each grain's response by depth and seed. The front follows the
    // pointer closely while the points it just passed settle more slowly.
    float reach = .26 + .34 * strength;
    along += .12 * z + .16 * (grain.x - .5);
    across += .16 * z + .13 * (grain.y - .5);
    float front = 1.0 - smoothstep(.0, .48 * reach, along);
    float back = smoothstep(-1.55 * reach, -.12 * reach, along);
    float width = (.16 + .18 * strength) * (.66 + .64 * grain.z);
    float weight = front * back * (1.0 - smoothstep(.0, width, abs(across)));
    float amount = strength * weight;
    // Drag and scatter only. No radial push, rotation or brightness mask.
    float drag = (.045 + .20 * grain.y) * (.72 + .60 * point.z);
    float drift = (grain.x - .5) * (.15 + .18 * grain.z);
    position += scale * amount * (direction * drag + side * drift);
  }
  gl_Position = vec4(position, (depth - 1.0) / 6.0, 1.0);
  gl_PointSize = pixelRatio * size;
}`;
const fragment = `
precision mediump float;
uniform highp vec2 sampleGrid;
varying float tone;
void main(){
  float r = length(gl_PointCoord - .5);
  if(r > .5) discard;
  float edge = 1.0 - smoothstep(.28, .5, r);
  // A nearly transparent rim can still write depth and mask the next point.
  // Keep the mobile samples dense enough to avoid dark seams at overlaps.
  float opacity = sampleGrid.x > 0.0 ? .71 + .19 * edge : .9 * edge;
  gl_FragColor = vec4(vec3(tone), opacity);
}`;

export function createPointField(canvas, {meta, bytes, motionScale = 1}, {onFailure, reduced = false}) {
  const gl = canvas.getContext('webgl', {alpha:false,antialias:false,powerPreference:'low-power'});
  if (!gl) throw new Error('WebGL unavailable');
  const resources = [], uniforms = {};
  let frame = 0, lastTime = 0, target = [0,0], eye = [0,0], stopped = false, sized = false;
  let paused = document.hidden;
  let centre = [0,0], direction = [0,0], intensity = 0, lastStroke = -Infinity;
  const fadeMs = 1150;
  function resetMotion() {
    target = eye = [0,0];
    lastStroke = -Infinity;
    intensity = 0;
  }
  function dispose() {
    stopped = true; cancelAnimationFrame(frame); frame = 0;
    for (const [kind, resource] of resources) gl[kind](resource);
    resources.length = 0;
    canvas.removeEventListener('webglcontextlost', contextLost);
  }
  function contextLost(event) {event.preventDefault(); dispose(); onFailure();}
  canvas.addEventListener('webglcontextlost', contextLost);
  function compile(type, source) {
    const shader = gl.createShader(type); resources.push(['deleteShader',shader]);
    gl.shaderSource(shader, source); gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error('Point shader unavailable');
    return shader;
  }
  try {
    const program = gl.createProgram(); resources.push(['deleteProgram',program]);
    gl.attachShader(program,compile(gl.VERTEX_SHADER,vertex)); gl.attachShader(program,compile(gl.FRAGMENT_SHADER,fragment));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program,gl.LINK_STATUS)) throw new Error('Point renderer unavailable');
    gl.useProgram(program);
    const buffer = gl.createBuffer(); resources.push(['deleteBuffer',buffer]);
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer); gl.bufferData(gl.ARRAY_BUFFER,new Uint16Array(bytes),gl.STATIC_DRAW);
    const attribute = gl.getAttribLocation(program,'point');
    gl.enableVertexAttribArray(attribute); gl.vertexAttribPointer(attribute,4,gl.UNSIGNED_SHORT,true,8,0);
    for (const name of ['viewport','eye','sampleGrid','aspect','pixelRatio','motionScale','strength','centre','direction']) uniforms[name] = gl.getUniformLocation(program,name);
    gl.uniform1f(uniforms.aspect,meta.aspect); gl.clearColor(.02,.02,.02,1);
    gl.enable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
  } catch (error) {dispose(); throw error;}
  function wake() {
    if (!stopped && !frame && !paused && !document.hidden) frame = requestAnimationFrame(render);
  }
  function render(time) {
    frame = 0;
    if (stopped || paused || document.hidden) return;
    const dt = lastTime ? Math.min((time - lastTime) / 1000, .08) : .016;
    lastTime = time;
    const lerp = 1 - Math.exp(-dt * 9);
    eye = eye.map((value,i) => Math.abs(target[i] - value) < .0002
      ? target[i] : value + (target[i] - value) * lerp);
    const age = Math.max(0, Math.min(1, (time - lastStroke) / fadeMs));
    const strength = intensity * (1 - age * age * (3 - 2 * age));
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.uniform2f(uniforms.eye,...eye);
    gl.uniform1f(uniforms.strength,strength);
    gl.uniform2f(uniforms.centre,...centre);
    gl.uniform2f(uniforms.direction,...direction);
    gl.drawArrays(gl.POINTS,0,meta.count);
    // Draw the exact original render once at the end, then let the GPU rest.
    if (strength > 0 || eye.some((v,i) => v !== target[i])) wake();
  }
  function resize() {
    if (stopped) return;
    const rect=canvas.getBoundingClientRect();
    const width=Math.max(1,rect.width),height=Math.max(1,rect.height);
    const phone = width < 600 || (height < 600 && globalThis.matchMedia?.('(pointer:coarse)').matches);
    // Keep the mobile framebuffer near native resolution within a 3.6 MP budget.
    const maxRatio = phone ? Math.min(3, Math.sqrt(3600000 / (width * height))) : 1.75;
    const ratio = Math.min(devicePixelRatio || 1, maxRatio);
    const bufferWidth=Math.round(width*ratio),bufferHeight=Math.round(height*ratio);
    // Setting either attribute clears the GPU buffer, even if the value is unchanged.
    if(sized && canvas.width===bufferWidth && canvas.height===bufferHeight)return;
    sized=true;
    gl.uniform2f(uniforms.sampleGrid,phone ? meta.width : 0,phone ? meta.height : 0);
    gl.uniform1f(uniforms.motionScale,motionScale*(width<600 ? .6 : 1));
    if(canvas.width!==bufferWidth)canvas.width=bufferWidth;
    if(canvas.height!==bufferHeight)canvas.height=bufferHeight;
    gl.viewport(0,0,canvas.width,canvas.height); gl.uniform2f(uniforms.viewport,width,height); gl.uniform1f(uniforms.pixelRatio,ratio);
    wake();
  }
  resize();
  return {
    resize, dispose,
    setReducedMotion(value) {
      if (value === reduced) return;
      reduced = value;
      lastTime = 0;
      resetMotion();
      wake();
    },
    stroke(x, y, vx, vy) {
      const speed = Math.hypot(vx,vy);
      if (reduced || paused || !speed) return;
      const now = performance.now();
      const elapsed = now - lastStroke;
      // Speed is in CSS pixels per millisecond. Smooth sample jitter while
      // allowing quick gestures to reach full intensity without overshoot.
      const level = speed / (speed + .62);
      const mix = elapsed > 120 ? 1 : 1 - Math.exp(-elapsed / 46);
      intensity += (level - intensity) * mix;
      // Smooth small changes of heading but follow a reversal immediately.
      const dx = vx / speed, dy = -vy / speed;
      const turn = elapsed > 120 || dx*direction[0] + dy*direction[1] < 0
        ? 1 : 1 - Math.exp(-elapsed / 30);
      const ux = direction[0] + (dx - direction[0]) * turn;
      const uy = direction[1] + (dy - direction[1]) * turn;
      const norm = Math.hypot(ux,uy) || 1;
      direction = [ux / norm, uy / norm];
      lastStroke = now;
      centre = [2*x / innerWidth - 1, 1 - 2*y / innerHeight];
      wake();
    },
    move(pose, mouse = false) {
      if (reduced) return;
      // Original desktop parallax. Keep the smaller tilt/drag range on touch.
      const gain = mouse ? .70 * 1.65 : .73;
      target = pose.map(value => gain * Math.max(-1,Math.min(1,value)));
      if (target.some((v,i) => v !== eye[i])) wake();
    },
    neutral() {resetMotion(); wake();},
    visibility(hidden = document.hidden) {
      paused = hidden;
      cancelAnimationFrame(frame);
      frame = 0;
      lastTime = 0;
      wake();
    }
  };
}
