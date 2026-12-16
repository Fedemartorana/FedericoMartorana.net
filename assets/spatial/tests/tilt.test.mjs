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

test('permission is requested from a gesture and samples are calibrated after the grant',async()=>{
  let listener, asked=0, ready=0;
  const poses=[];
  globalThis.window={DeviceOrientationEvent:{requestPermission(){asked++;return Promise.resolve('granted');}},
    addEventListener(type,fn){listener=fn;},removeEventListener(){listener=null;}};
  globalThis.document={hidden:false};globalThis.screen={orientation:{angle:0}};globalThis.isSecureContext=true;
  const tilt=createTilt({onPose:p=>poses.push(p),onReady:()=>ready++,onUnavailable:()=>assert.fail()});
  try {
    tilt.start();assert.equal(asked,0);assert.ok(tilt.needsPermission());
    const pending=tilt.requestAccess();
    assert.equal(asked,1);assert.equal(tilt.needsPermission(),false);
    await tilt.requestAccess();await pending;assert.equal(asked,1);
    listener({beta:50,gamma:1});listener({beta:50,gamma:12});
    assert.equal(ready,1);assert.deepEqual(poses.at(-1),[-.5,0]);
    tilt.stop();tilt.start();assert.equal(tilt.needsPermission(),false);
  } finally {tilt.stop();}
});

test('denial leaves drag available and a late grant never restarts a stopped sensor',async()=>{
  let listener, resolve, missing=0;
  globalThis.window={DeviceOrientationEvent:{requestPermission:()=>new Promise(r=>{resolve=r;})},
    addEventListener(type,fn){listener=fn;},removeEventListener(){listener=null;}};
  globalThis.document={hidden:false};globalThis.isSecureContext=true;
  for (const result of ['denied','granted']) {
    const tilt=createTilt({onPose:()=>assert.fail(),onReady:()=>assert.fail(),onUnavailable:()=>missing++});
    tilt.start();const pending=tilt.requestAccess();
    if(result==='granted')tilt.stop();
    resolve(result);await pending;
    assert.equal(listener,null);assert.equal(tilt.needsPermission(),false);
    tilt.stop();
  }
  assert.equal(missing,1);
});
