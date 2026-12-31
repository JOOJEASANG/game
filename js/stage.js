// 무대 4곳. tools/stages.py 가 빛까지 계산해 구워 둔 그림과 모양을 불러오고,
// 여기서는 캐릭터에 닿는 조명, 젖은 바닥 반사, 핏자국, 비와 눈, 깜빡이는 불빛, 구경꾼을 맡는다.
import * as T from '../vendor/three.module.min.js';
import { ARENA } from './sim.js';
import { texture, unpack } from './human.js';
const R = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a), PI = Math.PI, A = new URL('../assets/stage/', import.meta.url).href;
export const LIMIT = ARENA;

// key: 그림자를 만드는 주광, rim: 뒤에서 윤곽을 살리는 빛, amb: 하늘빛과 땅빛, wet: 바닥이 비치는 정도, gain: 배경 밝기
export const STAGES = [
  { id: 'alley', name: '비 오는 뒷골목', sub: '네온 아래 고인 빗물', bpm: 92, root: 38, mood: 0, air: 'rain', wet: 1, gain: 2.9, key: ['#ffe2c6', 6.6, [-3.2, 6.5, 5.6]], rim: ['#ff4a84', 5, [5, 3.4, -6]], rim2: ['#3cb8ff', 5.5, [-6.5, 2.8, -4.5]], amb: ['#8d9ac0', '#3a3038', 1.7], env: 1.6, fog: '#0c1020', tint: [1.02, 1, 1.06], blood: '#5a0406', ex: 1 },
  { id: 'pit', name: '지하 격투장', sub: '돌아갈 문은 잠겼다', bpm: 100, root: 36, mood: 1, air: 'dust', wet: .16, gain: 3.4, key: ['#ffd8ac', 7.4, [1.8, 7, 4.6]], rim: ['#4a86ff', 5.5, [-6, 4.2, -5]], rim2: ['#ff7a30', 5, [6, 3.6, -4.6]], amb: ['#b39a82', '#5a4030', 1.7], env: 1.25, fog: '#120c08', tint: [1.06, 1, .93], blood: '#640806', ex: 1, fence: 6.75 },
  { id: 'palace', name: '눈 내린 궁궐', sub: '달빛과 등불의 밤', bpm: 80, root: 40, mood: 2, air: 'snow', wet: .1, gain: 2.4, cap: .85, key: ['#a9c4ff', 4.2, [-5, 8, 3.2]], rim: ['#ff8a3a', 6.4, [6, 2.6, -5]], rim2: ['#7aa6ff', 5, [-6, 5, -5]], amb: ['#6f86bd', '#4a4e62', 1.35], env: 1.3, fog: '#141d36', tint: [.95, .99, 1.1], blood: '#7a0408', ex: 1 },
  { id: 'roof', name: '노을 진 옥상', sub: '도시 위의 마지막 승부', bpm: 108, root: 41, mood: 3, air: 'ash', wet: .22, gain: 1.7, key: ['#ff9a52', 7.4, [-7, 3.6, 4.2]], rim: ['#ffb070', 7.5, [-6.5, 2.4, -5]], rim2: ['#6a7cff', 3.6, [6.5, 4.6, -4]], amb: ['#a08cb8', '#5a3a34', 1.15], env: 1.05, fog: '#7a4a44', tint: [1.06, 1, .96], blood: '#6a0806', ex: .95 },
];

const cache = new Map();
export function loadStage(i) {
  const id = STAGES[i].id; if (!cache.has(id)) cache.set(id, (async () => {
    const [h, b, base] = unpack((await import(`${A}${id}.js`)).default), out = [];
    await Promise.all(h.parts.map(async p => {
      const at = (k, C) => new C(b, base + p[k][0], p[k][1]), g = new T.BufferGeometry(), src = at('p', Int16Array), P = new Float32Array(src.length); for (let j = 0; j < P.length; j++) P[j] = src[j] * p.ps;
      g.setAttribute('position', new T.BufferAttribute(P, 3)); if (p.uv) g.setAttribute('uv', new T.BufferAttribute(at('uv', Uint16Array), 2, true)); if (p.c && p.q) { g.setAttribute('tone', new T.BufferAttribute(at('c', Uint8Array), 3, true)); g.setAttribute('pid', new T.BufferAttribute(at('q', Uint8Array), 1, true)); }
      g.setIndex(new T.BufferAttribute(at('i', Uint32Array), 1)); out.push({ ...p, g, tex: p.map ? await texture(A + p.map) : null });
    })); return out;
  })().catch(e => { cache.delete(id); throw e; })); return cache.get(id);
}

const NOISE = 'float hs(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);} float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hs(i),hs(i+vec2(1,0)),f.x),mix(hs(i+vec2(0,1)),hs(i+vec2(1,1)),f.x),f.y);} float fb(vec2 p){return vn(p)*.5+vn(p*2.1+3.)*.28+vn(p*4.3+7.)*.22;}';
const BLOOD = 1024, BW = 16; // 핏자국 도화지: 가로세로 16m

// 바닥에 쌓이는 피. 도화지에 그려 두고 바닥 재질에서 읽는다.
class Gore {
  constructor(px) { const c = this.c = document.createElement('canvas'); c.width = c.height = px; this.px = px; this.x = c.getContext('2d'); this.t = new T.CanvasTexture(c); this.t.generateMipmaps = false; this.t.minFilter = T.LinearFilter; this.clear(); this.wait = 0; this.dirty = 0; this.on = 1; }
  clear() { this.x.globalCompositeOperation = 'source-over'; this.x.fillStyle = '#000'; this.x.fillRect(0, 0, this.px, this.px); this.t.needsUpdate = true; }
  at(x, z) { return [(x / BW + .5) * this.px, (z / BW + .5) * this.px]; }
  drop(x, z, r, dx = 0, dz = 0, a = 1) { // 방울: 날아온 방향으로 길쭉하게
    if (!this.on) return; const c = this.x, [u, v] = this.at(x, z), k = this.px / BW, s = Math.hypot(dx, dz), e = Math.min(3.2, 1 + s * .32), ang = Math.atan2(dz, dx); c.save(); c.translate(u, v); c.rotate(ang); c.fillStyle = `rgba(255,255,255,${a})`; const q = Math.max(.8, r * k); c.beginPath(); c.ellipse(0, 0, q * e, q, 0, 0, 7); c.fill(); if (s > 1.2) { c.beginPath(); c.moveTo(q * e * .3, -q * .6); c.lineTo(q * (e + 1.8 + s * .4), 0); c.lineTo(q * e * .3, q * .6); c.fill(); } c.restore(); this.dirty = 1;
  }
  splat(x, z, r) { for (let i = 0; i < 9; i++) { const a = R(6.28), d = R() ** 1.6 * r; this.drop(x + Math.cos(a) * d, z + Math.sin(a) * d, R(.2, .5) * r * (1 - d / r * .7), 0, 0, .9); } for (let i = 0; i < 12; i++) { const a = R(6.28), d = R(.8, 2) * r; this.drop(x + Math.cos(a) * d, z + Math.sin(a) * d, R(.006, .024), Math.cos(a) * 3, Math.sin(a) * 3); } }
  smear(x0, z0, x1, z1, w) { if (!this.on) return; const c = this.x, a = this.at(x0, z0), b = this.at(x1, z1), k = this.px / BW; for (let i = 0; i < 5; i++) { const o = (i / 4 - .5) * w * k, n = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ox = -(b[1] - a[1]) / n * o, oy = (b[0] - a[0]) / n * o; c.strokeStyle = `rgba(255,255,255,${R(.04, .3)})`; c.lineWidth = R(1, w * k * .3); c.lineCap = 'round'; c.beginPath(); c.moveTo(a[0] + ox, a[1] + oy); c.lineTo(b[0] + ox, b[1] + oy); c.stroke(); } this.dirty = 1; }
  update(dt) { this.wait -= dt; if (this.dirty && this.wait <= 0) { this.t.needsUpdate = true; this.dirty = 0; this.wait = .05; } }
}

function weather(kind, n) { // 비, 눈, 먼지, 재: 카메라 둘레의 상자 안에서 끝없이 돈다
  const g = new T.InstancedBufferGeometry(), q = new T.PlaneGeometry(1, 1), s = new Float32Array(n * 4); for (let i = 0; i < s.length; i++) s[i] = Math.random(); g.index = q.index; g.setAttribute('position', q.attributes.position); g.setAttribute('uv', q.attributes.uv); g.setAttribute('sd', new T.InstancedBufferAttribute(s, 4)); g.instanceCount = n;
  const K = { rain: { v: 9.5, w: .0035, h: .34, c: [.55, .66, .85], a: .3, sw: .12 }, snow: { v: .75, w: .016, h: .016, c: [.85, .92, 1.1], a: .85, sw: .5 }, dust: { v: -.05, w: .006, h: .006, c: [1.2, .95, .7], a: .4, sw: .35 }, ash: { v: -.22, w: .007, h: .007, c: [2.6, 1.05, .4], a: .7, sw: .5 } }[kind];
  const m = new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: kind === 'snow' ? T.NormalBlending : T.AdditiveBlending, uniforms: { t: { value: 0 }, c: { value: new T.Vector3() }, k: { value: new T.Vector4(K.v, K.w, K.h, K.sw) }, col: { value: new T.Vector4(...K.c, K.a) } },
    vertexShader: `attribute vec4 sd; uniform float t; uniform vec3 c; uniform vec4 k; varying vec2 u; varying float f; void main(){ vec3 B=vec3(15.,7.5,15.); vec3 p=sd.xyz*B; float sp=k.x*(.75+.5*sd.w); p.y-=t*sp; p.x+=sin(t*(.5+sd.w)+sd.y*40.)*k.w*.6+t*k.w*(k.x>5.?6.:.4); p.z+=cos(t*(.4+sd.x)+sd.z*40.)*k.w*.6; p=mod(p-c+B*.5,B)-B*.5+c; p.y=mod(sd.y*7.5-t*sp,7.5); vec4 v=viewMatrix*vec4(p,1.); vec3 dn=k.x>5.?normalize((viewMatrix*vec4(k.w*.6,-k.x*.1,0.,0.)).xyz):vec3(0.,1.,0.); vec2 a=normalize(dn.xy+1e-5); float sz=.6+.8*sd.w; v.xy+=a*position.y*k.z*sz+vec2(-a.y,a.x)*position.x*k.y*sz*(k.x>5.?1.:1.); f=smoothstep(.7,2.,-v.z)*smoothstep(11.,6.,-v.z); u=uv; gl_Position=projectionMatrix*v; }`,
    fragmentShader: `uniform vec4 col; uniform vec4 k; varying vec2 u; varying float f; void main(){ float a=k.x>5.?(1.-abs(u.x-.5)*2.)*sin(u.y*3.14159):smoothstep(.5,.1,length(u-.5)); gl_FragColor=vec4(col.rgb,a*col.a*f); if(gl_FragColor.a<.004) discard; }` });
  const o = new T.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 6; return o;
}

export class Stage {
  constructor(scene, i, parts, q) { // q: 화질 { refl, gore, rain }
    this.parts = parts;
    const D = this.def = STAGES[i], G = this.group = new T.Group(); this.i = i; this.scene = scene; this.time = 0; this.hype = 0; this.kill = []; this.flick = []; scene.add(G); scene.background = new T.Color(D.fog).multiplyScalar(.5); scene.fog = null;
    this.gore = new Gore(q.gore || BLOOD); const near = this.near = { cam: { value: new T.Vector3() }, mid: { value: new T.Vector3() }, hy: { value: 0 }, t: { value: 0 }, fl: { value: 1 } };
    for (const p of parts) {
      if (p.name === 'env' || p.name === 'sky') {
        const m = new T.ShaderMaterial({ side: T.DoubleSide, uniforms: { map: { value: p.tex }, k: { value: p.r * D.gain }, ...near }, vertexShader: 'varying vec2 u; varying vec3 w; void main(){ u=uv; w=position; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }',
          fragmentShader: `uniform sampler2D map; uniform float k,fl; uniform vec3 cam,mid; varying vec2 u; varying vec3 w; ${NOISE} void main(){ ${p.name === 'env' ? 'vec3 a=mid-cam; float L=length(a.xz); vec3 d=w-cam; float s=dot(d.xz,a.xz)/max(L,.01); float out_=smoothstep(0.,1.,length(w.xz)-6.2); if(out_>0. && s<L*.72 && w.y>.06){ float cut=smoothstep(L*.72,L*.5,s); if(cut>hs(gl_FragCoord.xy*.37)) discard; }' : ''} vec3 q=texture2D(map,u).rgb*k*fl; float mx=max(q.r,max(q.g,q.b)); q/=1.+max(0.,mx-${(D.cap || 3).toFixed(2)})/${((D.cap || 3) * 1.2).toFixed(2)}; gl_FragColor=vec4(q,1.); }` });
        const o = new T.Mesh(p.g, m); o.frustumCulled = false; if (p.name === 'sky') o.renderOrder = -2; G.add(o); if (p.name === 'env') this.env = o; else this.sky = o;
      } else if (p.name === 'crowd') { // 구경꾼: 소리치며 들썩인다
        const m = new T.ShaderMaterial({ side: T.DoubleSide, uniforms: { k: { value: p.r * D.gain }, ...near }, vertexShader: 'attribute vec3 tone; attribute float pid; uniform float t,hy; varying vec3 c; varying vec3 w; void main(){ c=tone*tone; vec3 p=position; float a=t*(3.+pid*3.5)+pid*61.; float h=smoothstep(.1,1.8,p.y); p.y+=(abs(sin(a))*(.02+.13*hy)*step(.2,fract(pid*7.3)+hy)); vec2 o=normalize(p.xz); p.xz+=o*sin(a*.5)*(.03+.05*hy)*h-o*hy*.12*h; p.xz+=vec2(-o.y,o.x)*cos(a*.37)*.05*h; w=p; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }',
          fragmentShader: `uniform float k,fl; uniform vec3 cam,mid; varying vec3 c; varying vec3 w; ${NOISE} void main(){ vec3 a=mid-cam; float L=length(a.xz); float s=dot((w-cam).xz,a.xz)/max(L,.01); if(s<L*.8&&smoothstep(L*.8,L*.5,s)>hs(gl_FragCoord.xy*.37)) discard; gl_FragColor=vec4(max(c,vec3(0.))*(k*3.+.11)*fl,1.); }` });
        const o = new T.Mesh(p.g, m); o.frustumCulled = false; G.add(o); this.crowd = o;
      } else if (p.name === 'glow') { const m = new T.MeshBasicMaterial({ color: new T.Color(...p.c).multiplyScalar(Math.min(D.cap ? D.cap * 1.3 : 5, p.k * .55)), side: T.DoubleSide }), o = new T.Mesh(p.g, m); o.frustumCulled = false; G.add(o); this.flick.push({ m, c: m.color.clone(), s: R(100), bad: D.id === 'alley' && R() < .3 }); }
      else if (p.name === 'floor') this.floor(p, D, G, q);
    }
    if (D.fence) this.fence(D.fence, G);
    // 조명: 해·가로등 역할의 주광 하나만 그림자를 만든다
    const sun = this.sun = new T.DirectionalLight(D.key[0], D.key[1] * .52); sun.position.set(...D.key[2]); sun.castShadow = true; const c = sun.shadow.camera; c.left = c.bottom = -3.4; c.right = c.top = 3.4; c.near = 1; c.far = 24; sun.shadow.mapSize.set(q.shadow || 2048, q.shadow || 2048); sun.shadow.bias = -.0006; sun.shadow.normalBias = .018; sun.shadow.radius = 3; G.add(sun, sun.target);
    for (const r of [D.rim, D.rim2]) { const l = new T.DirectionalLight(r[0], r[1] * .4); l.position.set(...r[2]); G.add(l, l.target); (this.rims ||= []).push(l); }
    this.hemi = new T.HemisphereLight(D.amb[0], D.amb[1], D.amb[2]); G.add(this.hemi);
    this.flash = new T.PointLight('#fff', 0, 9, 1.6); G.add(this.flash); this.hang = D.id === 'pit' ? 1 : 0;
    this.air = weather(D.air, q.air || ({ rain: 900, snow: 700, dust: 160, ash: 150 })[D.air]); G.add(this.air);
    if (D.air === 'rain') this.ripples(G);
  }
  floor(p, D, G, q) {
    const u = this.fu = { map2: { value: p.tex }, k: { value: p.r * D.gain }, gore: { value: this.gore.t }, refl: { value: null }, rm: { value: new T.Matrix4() }, wet: { value: D.wet }, hasR: { value: 0 }, bc: { value: new T.Color(D.blood) }, t: this.near.t, fl: this.near.fl, rain: { value: D.air === 'rain' ? 1 : 0 }, amb: { value: new T.Color(D.key[0]).lerp(new T.Color(D.amb[0]), .5).multiplyScalar(.5) } };
    const m = new T.MeshLambertMaterial({ color: '#fff' }); m.onBeforeCompile = s => {
      Object.assign(s.uniforms, u); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 fw; varying vec2 fu; varying vec4 rp; uniform mat4 rm;').replace('#include <begin_vertex>', '#include <begin_vertex>\nfw=position; fu=uv; rp=rm*vec4(position,1.);');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 fw; varying vec2 fu; varying vec4 rp; uniform sampler2D map2,gore,refl; uniform float k,wet,hasR,t,fl,rain; uniform vec3 bc,amb; ${NOISE} float gm(vec2 q){return texture2D(gore,q).r;}`)
        .replace('#include <opaque_fragment>', `
        vec3 base=texture2D(map2,fu).rgb*k*fl; float sh=getShadowMask(); float edge=1.-smoothstep(7.5,11.,length(fw.xz)); base*=mix(1.,.34+.66*sh,.85*edge);
        float pud=smoothstep(.44,.6,fb(fw.xz*.42+4.)); float w=wet*mix(.42,1.,pud);
        vec2 gq=vec2(fw.x,fw.z)/${BW}.+.5; vec2 e=vec2(1./${BLOOD}.,0.); float jag=(vn(fw.xz*46.)-.5)*.16; float g0=gm(vec2(gq.x,1.-gq.y)); float bl=smoothstep(.22,.55,g0+jag*step(.02,g0));
        vec2 dn=vec2(gm(vec2(gq.x,1.-gq.y)+e)-gm(vec2(gq.x,1.-gq.y)-e),gm(vec2(gq.x,1.-gq.y)+e.yx)-gm(vec2(gq.x,1.-gq.y)-e.yx));
        vec3 V=normalize(cameraPosition-fw); float fz=pow(1.-saturate(V.y),4.); base=mix(base,(bc*(.35+.65*sh)*amb*2.4+bc*.3)*mix(1.,.72,g0),bl*.93); w=max(w,bl*.6);
        vec2 rj=(vec2(vn(fw.xz*7.),vn(fw.xz*7.+9.))-.5)*.02*(1.-pud*.8)+dn*.02; if(rain>.5){ for(int i=0;i<3;i++){ vec2 c=floor(fw.xz*2.2+float(i)*.37),f=fract(fw.xz*2.2+float(i)*.37)-.5; float r=hs(c+float(i)*7.),tt=fract(t*1.5+r*9.),d=length(f-(vec2(r,hs(c+3.))-.5)*.5); rj+=normalize(f+1e-4)*sin((d-tt*.4)*70.)*exp(-abs(d-tt*.4)*30.)*(1.-tt)*.012; } }
        vec3 rf=vec3(0.); if(hasR>.5){ vec2 q=rp.xy/rp.w; float bl_=mix(.010,.0025,pud); rf=texture2D(refl,q+rj).rgb*.36; rf+=texture2D(refl,q+rj+vec2(0.,bl_*2.)).rgb*.2; rf+=texture2D(refl,q+rj-vec2(0.,bl_*2.)).rgb*.2; rf+=texture2D(refl,q+rj+vec2(bl_,bl_*4.)).rgb*.12; rf+=texture2D(refl,q+rj-vec2(bl_,bl_*4.)).rgb*.12; }
        rf=mix(rf,vec3(dot(rf,vec3(.34)))*vec3(1.25,.20,.17),bl*.9);
        outgoingLight=base*(1.-w*.45)+rf*w*(.16+.84*fz)*(1.-bl*.35)+bl*amb*pow(saturate(dn.x*.5+dn.y*.7+.12),2.)*1.2;
        #include <opaque_fragment>`).replace('#include <shadowmask_pars_fragment>', '').replace('#include <shadowmap_pars_fragment>', '#include <shadowmap_pars_fragment>\n#include <shadowmask_pars_fragment>');
    };
    const o = new T.Mesh(p.g, m); p.g.computeVertexNormals(); o.receiveShadow = true; o.frustumCulled = false; G.add(o); this.ground = o;
    if (q.refl && D.wet > .05) { this.rt = new T.WebGLRenderTarget(q.refl, Math.round(q.refl * .5), { type: T.HalfFloatType }); this.rc = new T.PerspectiveCamera(); this.rc.matrixAutoUpdate = false; u.refl.value = this.rt.texture; u.hasR.value = 1; }
  }
  mirror(gl, cam, scene) { // 바닥 아래에서 올려다본 모습을 따로 그려 젖은 바닥에 비춘다. 두 번 뒤집어 앞뒤 면은 그대로다
    if (!this.rt) return; const c = this.rc; cam.updateMatrixWorld(); c.projectionMatrix.copy(cam.projectionMatrix); c.projectionMatrixInverse.copy(cam.projectionMatrixInverse); c.matrixWorld.copy(FLIP).multiply(cam.matrixWorld).multiply(FLIP); c.matrixWorldInverse.copy(c.matrixWorld).invert(); c.matrixWorldAutoUpdate = false;
    this.fu.rm.value.copy(BIAS).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse); const hide = [this.ground, this.air, this.rip, ...(scene.userData.noMirror || [])].filter(o => o && o.visible); hide.forEach(o => { o.visible = false; });
    const S = gl.shadowMap, au = S.autoUpdate, nu = S.needsUpdate, old = gl.getRenderTarget(); S.autoUpdate = false; S.needsUpdate = false; gl.setRenderTarget(this.rt); gl.clear(); gl.render(scene, c); gl.setRenderTarget(old); S.autoUpdate = au; S.needsUpdate = nu; hide.forEach(o => { o.visible = true; });
  }
  fence(r, G) { // 마름모 철망
    const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); x.lineCap = 'round'; for (const [col, w, o] of [['#000', 11, 2], ['#9a968c', 7, 0]]) { x.strokeStyle = col; x.lineWidth = w; for (let i = -1; i < 3; i++) { x.beginPath(); x.moveTo(i * 64 - 8, -8 + o); x.lineTo(i * 64 + 136, 136 + o); x.moveTo(i * 64 + 136, -8 + o); x.lineTo(i * 64 - 8, 136 + o); x.stroke(); } } const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(210, 5.5); t.anisotropy = 4;
    const m = new T.MeshStandardMaterial({ map: t, alphaTest: .35, side: T.DoubleSide, roughness: .5, metalness: .6, alphaToCoverage: true }); const near = this.near; m.onBeforeCompile = s => { Object.assign(s.uniforms, { cam: near.cam, mid: near.mid }); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 fw;').replace('#include <begin_vertex>', '#include <begin_vertex>\nfw=(modelMatrix*vec4(position,1.)).xyz;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 fw; uniform vec3 cam,mid;').replace('#include <map_fragment>', '#include <map_fragment>\n{ vec3 a=mid-cam; float L=length(a.xz); if(dot((fw-cam).xz,a.xz)<L*L*.7) discard; }'); };
    const n = 20, P = [], U = [], I = []; for (let i = 0; i <= n; i++) { const a = i / n * PI * 2; for (const y of [.1, 1.16]) { P.push(Math.cos(a) * r, y, -Math.sin(a) * r); U.push(i / n, y); } if (i < n) { const b = i * 2; I.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); } } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals(); const o = new T.Mesh(g, m); this.net = o; G.add(o); this.kill.push(t);
  }
  ripples(G) { // 빗방울이 바닥에 튀는 왕관
    const n = 90, g = new T.InstancedBufferGeometry(), q = new T.PlaneGeometry(1, 1), s = new Float32Array(n * 3); for (let i = 0; i < n; i++) { s[i * 3] = R(-7, 7); s[i * 3 + 1] = R(-7, 7); s[i * 3 + 2] = R(); } g.index = q.index; g.setAttribute('position', q.attributes.position); g.setAttribute('uv', q.attributes.uv); g.setAttribute('sd', new T.InstancedBufferAttribute(s, 3)); g.instanceCount = n;
    const m = new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, uniforms: { t: this.near.t }, vertexShader: 'attribute vec3 sd; uniform float t; varying vec2 u; varying float a; void main(){ float q=t*3.2+sd.z*17.; float k=fract(q); vec2 o=fract(sin(floor(q)*vec2(12.9,78.2)+sd.xy)*437.5)*2.-1.; float r=.015+.085*k; u=position.xy*2.; a=(1.-k)*(1.-k); gl_Position=projectionMatrix*viewMatrix*vec4(sd.x+o.x+position.x*r,.006,sd.y+o.y+position.y*r,1.); }', fragmentShader: 'varying vec2 u; varying float a; void main(){ float d=length(u); float s=smoothstep(.62,.84,d)*smoothstep(1.,.86,d); gl_FragColor=vec4(vec3(.42,.5,.62),s*a*.5); }' }); const o = new T.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 6; this.rip = o; G.add(o);
  }
  pop(x, y, z, c, k) { this.flash.position.set(x, y, z); this.flash.color.set(c); this.flash.intensity = k; }
  smash() { return false; }
  reset() { this.gore.clear(); this.hype = 0; }
  update(dt, cam, mx, mz) {
    const t = this.time += dt, n = this.near; n.t.value = t; n.cam.value.copy(cam); n.mid.value.set(mx, 1, mz); this.hype = Math.max(0, this.hype - dt); const hy = Math.min(1, this.hype); n.hy.value += (hy - n.hy.value) * Math.min(1, dt * 6); this.air.material.uniforms.t.value = t; this.air.material.uniforms.c.value.copy(cam).lerp(n.mid.value, .55);
    for (const f of this.flick) { let k = 1; if (f.bad) { const w = Math.sin(t * 1.3 + f.s) + Math.sin(t * 3.1 + f.s * 2); k = w > 1.55 ? (Math.sin(t * 90 + f.s) > 0 ? .15 : 1) : 1; } else if (this.def.id === 'palace') k = .9 + .1 * Math.sin(t * 7 + f.s) * Math.sin(t * 3.7 + f.s); f.m.color.copy(f.c).multiplyScalar(k); }
    const s = this.sun, D = this.def, sw = this.hang ? Math.sin(t * .9) * .5 : 0; s.position.set(D.key[2][0] + mx + sw, D.key[2][1], D.key[2][2] + mz); s.target.position.set(mx, .6, mz); s.target.updateMatrixWorld(); this.flash.intensity *= Math.exp(-dt * 16); this.gore.update(dt);
  }
  dispose() { this.scene.remove(this.group); this.group.traverse(o => { if (o.isMesh) o.material.dispose(); }); this.kill.forEach(t => t.dispose()); this.gore.t.dispose(); this.rt?.dispose(); this.sun.shadow.map?.dispose(); this.net?.geometry.dispose(); for (const p of this.parts) { p.g.dispose(); p.tex?.dispose(); } }
}
const FLIP = new T.Matrix4().makeScale(1, -1, 1), BIAS = new T.Matrix4().set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1);
