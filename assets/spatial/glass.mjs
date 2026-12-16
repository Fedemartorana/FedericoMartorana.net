const vertex = `
attribute vec2 corner;
varying vec2 uv;
void main(){uv=corner*.5+.5;gl_Position=vec4(corner,0.,1.);}
`;
const fragment = `
precision mediump float;
uniform sampler2D scene, glyphs;
uniform vec2 pixel, pose;
uniform float time, flow;
varying vec2 uv;
void main(){
  vec3 original=texture2D(scene,uv).rgb;
  float inside=texture2D(glyphs,uv).a;
  if(inside<.03){gl_FragColor=vec4(original,1.);return;}
  vec2 edgePx=pixel*4.5;
  vec2 edge=vec2(
    texture2D(glyphs,uv+vec2(edgePx.x,0.)).a-texture2D(glyphs,uv-vec2(edgePx.x,0.)).a,
    texture2D(glyphs,uv+vec2(0.,edgePx.y)).a-texture2D(glyphs,uv-vec2(0.,edgePx.y)).a
  );
  vec2 wave=vec2(sin(uv.y*46.+uv.x*9.+time*1.35),cos(uv.x*39.-uv.y*16.-time*1.2));
  vec2 bend=(edge*12.+wave*(5.+flow*15.)+pose*13.)*pixel;
  vec2 sampleUV=clamp(uv+bend,pixel,1.-pixel);
  vec3 water=texture2D(scene,sampleUV).rgb;
  // A soft highlight on the bevel and very slight channel spread on strong edges.
  water.r=texture2D(scene,clamp(sampleUV+bend*.08,pixel,1.-pixel)).r;
  water.b=texture2D(scene,clamp(sampleUV-bend*.08,pixel,1.-pixel)).b;
  float rim=max(0.,dot(edge,vec2(.35,-.65)));
  float sheen=.031+.045*rim;
  gl_FragColor=vec4(mix(original,min(vec3(1.),water*1.35+sheen),smoothstep(.04,.96,inside)),1.);
}
`;

export function createGlassPass(gl, compile, resources) {
  const maskCanvas=document.createElement('canvas'), ctx=maskCanvas.getContext('2d');
  if(!ctx) throw Error('Glass mask unavailable');
  const range=document.createRange(), titles=[...document.querySelectorAll('.name span,.archive-title,.nav-title,.essay h2')];
  let view, uploadKey='', active=false, hasGlyphs=false;
  const keep=(kind,value)=>{resources.push([kind,value]);return value;};
  const program=keep('deleteProgram',gl.createProgram());
  gl.attachShader(program,compile(gl.VERTEX_SHADER,vertex));gl.attachShader(program,compile(gl.FRAGMENT_SHADER,fragment));
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error('Glass shader unavailable');
  const quad=keep('deleteBuffer',gl.createBuffer());
  gl.bindBuffer(gl.ARRAY_BUFFER,quad);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);
  const position=gl.getAttribLocation(program,'corner');
  const u=Object.fromEntries(['scene','glyphs','pixel','pose','time','flow'].map(key=>[key,gl.getUniformLocation(program,key)]));
  const scene=keep('deleteTexture',gl.createTexture()), mask=keep('deleteTexture',gl.createTexture());
  const fb=keep('deleteFramebuffer',gl.createFramebuffer()), depth=keep('deleteRenderbuffer',gl.createRenderbuffer());
  function texture(unit,tex){
    gl.activeTexture(unit);gl.bindTexture(gl.TEXTURE_2D,tex);
    for(const axis of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,axis,gl.CLAMP_TO_EDGE);
    for(const filter of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,filter,gl.LINEAR);
  }
  function resize(w,h,rect){
    view=rect;uploadKey='';
    texture(gl.TEXTURE0,scene);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
    texture(gl.TEXTURE1,mask);
    gl.bindRenderbuffer(gl.RENDERBUFFER,depth);
    gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT16,w,h);
    gl.bindFramebuffer(gl.FRAMEBUFFER,fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,scene,0);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,depth);
    active=gl.checkFramebufferStatus(gl.FRAMEBUFFER)===gl.FRAMEBUFFER_COMPLETE;
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    const scale=Math.min(1,1200/rect.width);
    maskCanvas.width=Math.max(1,Math.ceil(rect.width*scale));
    maskCanvas.height=Math.max(1,Math.ceil(rect.height*scale));
    document.body.classList.toggle('fm-glass-lens',active);
  }
  function syncMask(){
    const visible=[];
    for(const el of titles){
      const box=el.getBoundingClientRect();
      if(box.bottom<view.top || box.top>view.bottom || box.width<=0)continue;
      const style=getComputedStyle(el);
      if(Number(style.opacity)<.5 || (el.closest('.nav,.essay') && document.body.classList.contains('archive-mode')))continue;
      visible.push({el,box,font:`${style.fontWeight} ${style.fontSize} ${style.fontFamily}`,size:parseFloat(style.fontSize)});
    }
    const key=visible.map(({el,box,font})=>[el.textContent,box.left.toFixed(2),box.top.toFixed(2),box.width,font].join(':')).join('|');
    if(key===uploadKey)return hasGlyphs;
    uploadKey=key;hasGlyphs=visible.length>0;
    ctx.setTransform(maskCanvas.width/view.width,0,0,maskCanvas.height/view.height,0,0);
    ctx.clearRect(0,0,view.width,view.height);
    ctx.fillStyle='#fff';ctx.textBaseline='alphabetic';
    for(const {el,font,size} of visible){
      ctx.font=font;
      const ascent=ctx.measureText('H').fontBoundingBoxAscent||size*.9;
      const nodes=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);
      while(nodes.nextNode()){
        const node=nodes.currentNode;
        for(let i=0;i<node.length;i++){
          const character=node.data[i];
          if(!character.trim())continue;
          range.setStart(node,i);range.setEnd(node,i+1);
          const box=range.getBoundingClientRect();
          ctx.fillText(character.toUpperCase(),box.left-view.left,box.top-view.top+ascent);
        }
      }
    }
    gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,mask);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,maskCanvas);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);
    return hasGlyphs;
  }
  function begin(){
    if(!active||!syncMask())return false;
    gl.bindFramebuffer(gl.FRAMEBUFFER,fb);return true;
  }
  function finish(eye,time,flow){
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    gl.disable(gl.DEPTH_TEST);gl.disable(gl.BLEND);
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER,quad);gl.enableVertexAttribArray(position);gl.vertexAttribPointer(position,2,gl.FLOAT,false,0,0);
    gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,scene);gl.uniform1i(u.scene,0);
    gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,mask);gl.uniform1i(u.glyphs,1);
    gl.uniform2f(u.pixel,1/view.width,1/view.height);gl.uniform2f(u.pose,...eye);
    gl.uniform1f(u.time,time);gl.uniform1f(u.flow,flow);
    gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
    gl.enable(gl.DEPTH_TEST);gl.enable(gl.BLEND);
  }
  return {resize,begin,finish};
}
