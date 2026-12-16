import test from 'node:test';
import assert from 'node:assert/strict';
import {tiltOffset,createTilt} from '../tilt.mjs';
test('tilt is relative, bounded and follows screen rotation',()=>{
  const origin={beta:60,gamma:0};
  assert.ok(tiltOffset(60,0,origin,0).every(v=>v===0));
  assert.deepEqual(tiltOffset(60,22,origin,0),[-1,0]);
  const landscape=tiltOffset(60,22,origin,90);
  assert.ok(Math.abs(landscape[0])<1e-10);assert.equal(landscape[1],-1);
  assert.deepEqual(tiltOffset(160,80,origin,0),[-1,-1]);
  assert.ok(Math.abs(tiltOffset(-179,0,{beta:179,gamma:0},0)[1])<.1);
});
test('passive tilt never requests permission and calibrates on usable sensor data',()=>{
  let listener, asked=0, ready=0; const poses=[];
  globalThis.window={DeviceOrientationEvent:{requestPermission(){asked++;throw Error('must not ask');}},
    addEventListener(type,fn){assert.equal(type,'deviceorientation');listener=fn;},
    removeEventListener(){listener=null;}};
  globalThis.document={hidden:false};globalThis.screen={orientation:{angle:0}};globalThis.isSecureContext=true;
  const tilt=createTilt({onPose:p=>poses.push(p),onReady:()=>ready++,onUnavailable:()=>assert.fail()});
  try {
    tilt.start(); assert.equal(asked,0);
    listener({beta:null,gamma:null}); assert.equal(ready,0);
    listener({beta:60,gamma:0});listener({beta:60,gamma:11});
    assert.equal(ready,1);assert.equal(poses.at(-1)[0],-.5);
    screen.orientation.angle=90;listener({beta:60,gamma:11});assert.equal(ready,2);
    document.hidden=true;listener({beta:60,gamma:11});assert.equal(poses.length,3);
  } finally { tilt.stop(); }
  assert.equal(listener,null);
});
test('unavailable API leaves motion to the pointer fallback',()=>{
  globalThis.window={}; globalThis.isSecureContext=true; let missing=0;
  window.removeEventListener=()=>{};
  const tilt=createTilt({onPose(){},onReady(){assert.fail();},onUnavailable(){missing++;}});
  tilt.start();assert.equal(missing,1);tilt.stop();
});
