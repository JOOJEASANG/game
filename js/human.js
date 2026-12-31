// 구워둔 인체(assets/*.js, base64 로 감싼 이진 자료)를 불러와 피부, 천, 가죽, 머리카락 재질을 입힌다.
// 싸우는 동안 생기는 멍, 피, 땀, 흙먼지도 여기서 몸 표면에 그린다.
import * as T from '../vendor/three.module.min.js';
import { Rig } from './rig.js';
const A = new URL('../assets/', import.meta.url).href, cache = new Map(), tex = new Map(), TY = { v: Int16Array, dm: Int16Array, n: Int8Array, si: Uint8Array, sw: Uint8Array, uv: Uint16Array, lo: Uint8Array, i: Uint16Array };
// r 거칠기, w 직조 결, fz 보풀(가장자리 빛), le 가죽 결, rope 꼰 줄
const FAB = { dobok: { r: .92, w: 1, fz: .3 }, satin: { r: .38, w: .22, fz: .25 }, silk: { r: .46, w: .3, fz: .45 }, cotton: { r: .95, w: .9, fz: .3 }, lycra: { r: .52, w: .35, fz: .3 }, leather: { r: .4, w: 0, le: 1 }, suede: { r: .85, w: 0, le: .6, fz: .3 }, rope: { r: .85, w: 0, rope: 1, fz: .25 }, rubber: { r: .7, w: 0 }, wrap: { r: .95, w: 1.4, fz: .2 }, metal: { r: .3, w: 0, m: 1 } };
export const WOUNDS = 10;
let aniso = 4; export const setAniso = n => { aniso = n; };

export function texture(url, srgb = true) { if (!tex.has(url)) tex.set(url, new Promise((ok, no) => new T.TextureLoader().load(url, t => { if (srgb) t.colorSpace = T.SRGBColorSpace; t.anisotropy = aniso; t.flipY = true; ok(t); }, undefined, () => { tex.delete(url); no(new Error('그림을 받지 못했습니다: ' + url)); }))); return tex.get(url); }
export function unpack(b64) { const s = atob(b64), u8 = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u8[i] = s.charCodeAt(i); const b = u8.buffer, n = new DataView(b).getUint32(0, true); return [JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))), b, 4 + n]; }
export async function loadHuman(id) {
  if (!cache.has(id)) cache.set(id, (async () => {
    const [h, b, base] = unpack((await import(`${A}${id}.js`)).default);
    for (const p of h.parts) {
      const g = p.g = new T.BufferGeometry(), get = k => new TY[k](b, base + p[k][0], p[k][1]), F = (a, s) => { const o = new Float32Array(a.length); for (let i = 0; i < a.length; i++) o[i] = a[i] * s; return o; };
      g.setAttribute('position', new T.BufferAttribute(F(get('v'), 1 / 12000), 3)); g.setAttribute('normal', new T.BufferAttribute(get('n'), 3, true)); g.setAttribute('skinIndex', new T.BufferAttribute(get('si'), 4)); g.setAttribute('skinWeight', new T.BufferAttribute(get('sw'), 4, true)); if (p.uv) g.setAttribute('uv', new T.BufferAttribute(get('uv'), 2, true));
      g.setAttribute('loose', new T.BufferAttribute(p.lo ? F(get('lo'), /^(skirt|belt|braid|band|hair|tail|cord|sash|knot|buzz|beard|mongkol)/.test(p.name) ? .01 : .0022) : new Float32Array(p.v[1] / 3), 1)); if (p.dm) { g.morphAttributes.position = [new T.BufferAttribute(F(get('dm'), 1 / 12000), 3)]; g.morphTargetsRelative = true; } g.setIndex(new T.BufferAttribute(get('i'), 1)); g.boundingSphere = new T.Sphere(new T.Vector3(0, .9, 0), 3);
    }
    h.tex = { skin: await texture(`${A}${id}_skin.jpg`), hair: h.hair && await texture(`${A}${h.hair}.png`), brow: await texture(`${A}${h.brow}.png`), lash: await texture(`${A}eyelashes_eyelashes0${h.female ? 2 : 1}.png`), eye: await texture(`${A}eye_${h.eye}.png`) }; return h;
  })().catch(e => { cache.delete(id); throw e; })); return cache.get(id);
}

const NOISE = `float h3(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float n3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}`;
const LIGHT = T.ShaderChunk.lights_physical_pars_fragment, WRAP = LIGHT.replace(/vec3 irradiance = dotNL \* directLight\.color;/, `float dw = dot( geometryNormal, directLight.direction ); vec3 wr = uWrap; vec3 irradiance = mix( vec3( dotNL ), pow( saturate( ( vec3( dw ) + wr ) / ( 1. + wr ) ), vec3( 1.25 ) ), uSss ) * directLight.color;`);
if (WRAP === LIGHT) console.warn('피부 조명 치환 실패');
// 옷자락과 머리끝은 뼈보다 늦게 따라온다
const LAG = a => `{ vec4 p0=vec4(position,1.); vec4 q=(uLag[int(skinIndex.x)]*p0)*skinWeight.x+(uLag[int(skinIndex.y)]*p0)*skinWeight.y+(uLag[int(skinIndex.z)]*p0)*skinWeight.z+(uLag[int(skinIndex.w)]*p0)*skinWeight.w; vec3 d=(bindMatrixInverse*q).xyz-transformed; float l=length(d); float k=min(1.4,loose); transformed+=d*k*min(1.,${a.toFixed(2)}/max(l,1e-4)); transformed+=k*uWind*(.5+.5*sin(uTime*5.+position.y*9.+position.z*7.)); }`;
// 상처: uW = 위치(기본 자세)와 크기, uX = 멍, 피, 흘러내린 길이
const HURT = `uniform vec4 uW[${WOUNDS}]; uniform vec3 uX[${WOUNDS}]; uniform float uSweat; uniform float uDirt; uniform float uGore;
vec3 hurtMap(vec3 p, float cloth){ float br=0.,bl=0.; float a=n3(p*95.),b=n3(p*300.),c=n3(vec3(p.x*110.,p.y*9.,p.z*110.)); for(int i=0;i<${WOUNDS};i++){ vec4 w=uW[i]; if(w.w<=0.) continue; vec3 d=p-w.xyz; float r=length(d); if(r>w.w*3.+uX[i].z+.02) continue;
 br=max(br,uX[i].x*(1.-smoothstep(w.w*.35,w.w*1.7,r+a*.012))); float s=1.-smoothstep(w.w*.35,w.w*.95,r+(a-.5)*w.w*1.3+(b-.5)*w.w*.35); float side=length(d.xz); float dn=step(d.y,0.)*(1.-smoothstep(w.w*.10,w.w*.62,side+(c-.42)*w.w*1.5))*(1.-smoothstep(uX[i].z*.5,uX[i].z,-d.y+(c-.5)*uX[i].z*.7))*step(.001,uX[i].z); float dr=step(.80,b)*(1.-smoothstep(w.w,w.w*2.6,r))*step(.5,a); bl=max(bl,uX[i].y*max(max(s,dn),dr*.9)); }
 return vec3(br,bl*uGore,a); }`;
function patch(m, U, o) {
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U, o.u || {});
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute float loose; uniform mat4 uLag[30]; uniform vec3 uWind; uniform float uTime; varying vec3 vB; varying float vLo; varying vec3 vBn; ${o.key === 'cloth' ? 'uniform float uPull;' : ''}`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvB=position; vLo=loose; vBn=normal;')
      .replace('#include <skinning_vertex>', `#include <skinning_vertex>\n${o.lag ? LAG(o.lag) : ''}`)
      // 치마와 띠는 깊이만 카메라 쪽으로 당겨서 안쪽 바지가 뚫고 나오지 않게 한다
      .replace('#include <project_vertex>', `#include <project_vertex>\n${o.key === 'cloth' ? 'if(uPull>0.){ vec4 pq=projectionMatrix*vec4(mvPosition.xyz*(1.-uPull/max(.4,length(mvPosition.xyz))),1.); gl_Position.z=pq.z/pq.w*gl_Position.w; }' : ''}`);
    const hurt = o.hurt !== undefined;
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform vec4 uFlash; uniform vec3 uRim; uniform vec3 uWrap; uniform float uSss; varying vec3 vB; varying float vLo; varying vec3 vBn; ${NOISE} ${hurt ? HURT + ' vec3 hu;' : ''} ${o.head || ''}`).replace('#include <lights_physical_pars_fragment>', WRAP)
      .replace('#include <map_fragment>', '#include <map_fragment>\n' + (o.map || '') + (hurt ? `hu=hurtMap(vB,${o.hurt.toFixed(1)}); ${o.hurt > .5 ? `{ float dl=dot(diffuseColor.rgb,vec3(.3,.6,.1)); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.12,.095,.07)*(.4+dl),uDirt*smoothstep(.45,.8,n3(vB*13.)*.7+n3(vB*52.)*.3)*.75); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.17,.006,.005)*(.35+.65*dl),hu.y*.93); }` : `diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.62,.36,.42)+vec3(.045,.0,.018),hu.x*.8); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.20,.005,.004),smoothstep(.15,.6,hu.y)*.95); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.10,.075,.055),uDirt*smoothstep(.5,.85,n3(vB*16.)*.65+n3(vB*70.)*.35)*.5);`}` : ''))
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + (o.bump ? `{ float hh=0.; ${o.bump} ${hurt ? 'hh+=smoothstep(.1,.8,hu.y)*.0006;' : ''} vec2 dh=vec2(dFdx(hh),dFdy(hh))*(1.-smoothstep(.0025,.012,length(fwidth(vB)))); vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition); vec3 r1=cross(sy,normal),r2=cross(normal,sx); float dt=dot(sx,r1)*faceDirection; vec3 gr=sign(dt)*(dh.x*r1+dh.y*r2); if(abs(dt)>1e-14){ vec3 nn=normal-clamp(gr/abs(dt),-1.2,1.2); float nl=dot(nn,nn); if(nl>1e-4&&nl<50.) normal=nn*inversesqrt(nl); } }` : ''))
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + (o.rough || '') + (hurt ? `roughnessFactor=mix(roughnessFactor,${o.hurt > .5 ? '.42' : '.16'},smoothstep(.2,.7,hu.y));` : ''))
      .replace('#include <opaque_fragment>', `float fr=pow(1.-saturate(abs(dot(normalize(vViewPosition),normal))),3.5); outgoingLight+=uRim*fr*(.25+diffuseColor.rgb)*${(o.rim ?? .5).toFixed(2)}; ${o.post || ''} outgoingLight=mix(outgoingLight,uFlash.rgb,uFlash.w*(.06+.35*fr)); { float ck=dot(outgoingLight,vec3(1.)); if(!(ck>=0.&&ck<60.)) outgoingLight=diffuseColor.rgb*.12; } outgoingLight=clamp(outgoingLight,vec3(0.),mix(vec3(.12)+diffuseColor.rgb*.9+uRim*.5,vec3(2.2),smoothstep(.04,.42,abs(dot(normalize(vViewPosition),normal)))));\n#include <opaque_fragment>`);
  }; m.customProgramCacheKey = () => o.key; return m;
}
const BASE = () => ({ uWrap: { value: new T.Vector3(0, 0, 0) }, uSss: { value: 0 } });
function material(kind, h, U, w, pull = 0) {
  if (kind === 'skin') return patch(new T.MeshStandardMaterial({ map: h.tex.skin, roughness: .52 }), U, { key: 'skin', hurt: 0, u: { uWrap: { value: new T.Vector3(.42, .15, .08) }, uSss: { value: 1 } }, rim: .5,
    bump: `hh=(n3(vB*620.)*.6+n3(vB*1400.)*.4)*.00016; hh+=n3(vB*90.)*.0002; { vec3 q=vB*vec3(210.,150.,210.); float dp=smoothstep(.66,.86,n3(q)); hh+=dp*.00042*uSweat; }`,
    rough: `{float sw=n3(vB*vec3(30.,18.,30.)); roughnessFactor=mix(.40,.62,sw); roughnessFactor*=mix(1.,.86,smoothstep(1.3,1.6,vB.y)); float wet=smoothstep(.2,.75,n3(vB*vec3(26.,9.,26.))*.6+uSweat*.55); roughnessFactor=mix(roughnessFactor,.2,wet*uSweat*.8);}` });
  if (kind === 'eye') return patch(new T.MeshPhysicalMaterial({ map: h.tex.eye, alphaTest: .5, roughness: .12, clearcoat: 1, clearcoatRoughness: .04, envMapIntensity: 1.3 }), U, { key: 'eye', u: BASE(), rim: 0 });
  if (kind === 'hair' || kind === 'brow' || kind === 'lash') { const c = new T.Color(kind === 'hair' ? w.hair : w.brow || '#1a1210'); return patch(new T.MeshStandardMaterial({ map: h.tex[kind], alphaTest: kind === 'hair' ? .42 : .3, side: T.DoubleSide, roughness: kind === 'hair' ? .46 : .8, alphaToCoverage: true }), U, { key: 'hair' + kind, lag: kind === 'hair' ? .2 : 0, u: { ...BASE(), uDye: { value: c } }, head: 'uniform vec3 uDye;', map: `{float l=dot(diffuseColor.rgb,vec3(.33)); diffuseColor.rgb=uDye*(.35+l*2.6)*(.7+.6*n3(vB*vec3(500.,60.,500.)));}`, bump: kind === 'hair' ? 'hh=n3(vB*vec3(420.,40.,420.))*.0009;' : '', rim: .6 }); }
  if (kind === 'fur' || kind === 'fur2') return patch(new T.MeshStandardMaterial({ color: w[kind] || '#120d0b', roughness: .85, side: T.DoubleSide, alphaToCoverage: true }), U, { key: 'fur', u: BASE(), rim: .5, map: `{ float k=h3(floor(vB*vec3(1300.,800.,1300.))); float k2=n3(vB*260.); float cv=smoothstep(-.09,.09,mix(k,k2,.4)-vLo*.86-.02); if(cv<.06) discard; diffuseColor.a=cv; diffuseColor.rgb*=.45+.8*vLo; }` });
  const p = w[kind] || { c: '#888888', f: 'cotton' }, f = FAB[p.f || 'cotton'], u = { ...BASE(), uPull: { value: pull }, uP: { value: new T.Vector4(f.w || 0, f.le || 0, f.rope || 0, f.fz || 0) }, uC2: { value: new T.Color(p.c2 || p.c) }, uDk: { value: p.decal || null }, uDb: { value: new T.Vector4(...(p.db || [0, 0, 0, 0])) }, uPat: { value: p.pat || 0 } }; u.uSss.value = .35; u.uWrap.value.set(.2, .2, .2);
  return patch(new T.MeshStandardMaterial({ color: p.c, roughness: p.r ?? f.r, side: T.DoubleSide, metalness: f.m || 0, ...(/trim|belt|cord|edge|zip|accent/.test(kind) ? { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -6 } : {}) }), U, { key: 'cloth', hurt: 1, lag: .22, u, rim: .4, head: 'uniform vec4 uP; uniform vec3 uC2; uniform sampler2D uDk; uniform vec4 uDb; uniform float uPat;',
    map: `{ vec3 an=abs(vBn); vec2 wv=an.y>an.x&&an.y>an.z?vB.xz:an.x>an.z?vB.zy:vB.xy; float th=(sin(wv.x*4200.)*sin(wv.y*4200.)); diffuseColor.rgb*=1.-uP.x*.05*th*(1.-smoothstep(.0004,.0011,fwidth(wv.x)+fwidth(wv.y))); diffuseColor.rgb*=.86+.24*n3(vB*14.); if(uP.z>.5){float rp=sin((vB.x+vB.y+atan(vB.z,vB.x)*.12)*420.); diffuseColor.rgb=mix(diffuseColor.rgb,uC2,step(.2,rp));} if(uP.y>.5) diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*1.5+.02,smoothstep(.62,.85,n3(vB*38.)*.6+n3(vB*150.)*.4)*.6);
      if(uPat>.5&&uPat<1.5){float st=smoothstep(.003,.0,abs(vB.x-.012)-.02)*step(.45,abs(vBn.z)); st=max(st,0.); diffuseColor.rgb=mix(diffuseColor.rgb,uC2,st);} if(uPat>1.5&&uPat<2.5){vec2 g=wv/.092; g.x+=.5*mod(floor(g.y),2.); vec2 c=fract(g)-.5; float a=atan(c.y,c.x),l=length(c); float p=smoothstep(.03,.0,abs(l-.3-.05*cos(a*6.))-.018)+smoothstep(.03,.0,abs(l-.14-.04*cos(a*6.+3.14))-.02)+smoothstep(.05,.03,l)+smoothstep(.02,.0,abs(l-.44)-.01)*.5; diffuseColor.rgb=mix(diffuseColor.rgb,uC2,min(p,1.)*.62);}
      if(uDb.z>0.&&vBn.x<-.1){vec2 q=(vec2(vB.z,vB.y)-uDb.xy)/uDb.zw+.5; if(all(greaterThan(q,vec2(0.)))&&all(lessThan(q,vec2(1.)))){vec4 d=texture2D(uDk,vec2(q.x,q.y)); diffuseColor.rgb=mix(diffuseColor.rgb,d.rgb,d.a*(.72+.28*n3(vB*160.)));}} }`,
    bump: `{ vec3 an=abs(vBn); vec2 wv=an.y>an.x&&an.y>an.z?vB.xz:an.x>an.z?vB.zy:vB.xy; float fd=1.-smoothstep(.0004,.0011,fwidth(wv.x)+fwidth(wv.y)); hh+=uP.x*.00012*(sin(wv.x*4200.)*sin(wv.y*4200.))*fd; hh+=(uP.x*.0030+.0006)*n3(vB*vec3(38.,22.,38.)+n3(vB*17.)*2.); hh+=uP.y*(.0021*n3(vB*vec3(40.,64.,40.)+n3(vB*22.)*1.5)+.0003*n3(vB*420.)*fd); hh+=uP.z*.0016*sin((vB.x+vB.y+atan(vB.z,vB.x)*.12)*420.); }`,
    rough: 'roughnessFactor=clamp(roughnessFactor+(n3(vB*24.)-.5)*.16,.12,1.);', post: 'outgoingLight+=diffuseColor.rgb*uP.w*fr*(.35+.65*reflectedLight.indirectDiffuse/max(diffuseColor.rgb,vec3(.02)));' });
}

// 상처가 생기는 자리(기본 자세 좌표). 얼굴은 맞을수록 코, 입, 눈가, 이마 순으로 터진다.
const FACE = J => { const e = J.eye, m = [(J.lipU[0] + J.lipD[0]) / 2, (J.lipU[1] + J.lipD[1]) / 2], z = Math.abs(e[2]); return [
  [[e[0] + .025, m[1] + .026, -.004], .010, .35, 1, .034], [[m[0] + .008, m[1] - .004, .019], .008, .5, 1, .05], [[e[0] + .012, e[1] + .024, -z * 1.25], .011, .8, 1, .07], [[e[0] - .004, e[1] - .017, z * 1.35], .021, 1, 0, 0], [[e[0] + .006, e[1] + .046, z * .9], .010, .4, 1, .085], [[e[0] - .02, e[1] - .035, -z * 1.7], .024, .9, .25, 0]]; };
export function buildHuman(h, wear) {
  const U = { uFlash: { value: new T.Vector4(1, .97, .9, 0) }, uRim: { value: new T.Color(.5, .55, .7) }, uLag: { value: Array.from({ length: 30 }, () => new T.Matrix4()) }, uWind: { value: new T.Vector3() }, uTime: { value: 0 }, uW: { value: Array.from({ length: WOUNDS }, () => new T.Vector4()) }, uX: { value: Array.from({ length: WOUNDS }, () => new T.Vector3()) }, uSweat: { value: 0 }, uDirt: { value: 0 }, uGore: { value: 1 } }, rig = new Rig(h.bones, h.joints), bones = h.bones.map(() => new T.Bone()), root = new T.Group(); bones.forEach(b => root.add(b));
  const inv = h.bones.map(b => new T.Matrix4().compose(rig.bp[b], rig.bq[b], new T.Vector3(1, 1, 1)).invert()), sk = new T.Skeleton(bones, inv), meshes = {}, mats = {};
  const robe = h.parts.some(p => p.name === 'skirtT');
  for (const p of h.parts) { const top = /^(knee|yoke|arm2|wrap|strap)$/.test(p.name), pull = robe ? { skirt: .075, skirtT: .079, belt: .09 }[p.name] || 0 : 0, mt = mats[p.mat + (top ? '+' : '') + pull] ||= material(p.mat, h, U, wear, pull), m = new T.SkinnedMesh(p.g, mt); if (top) { mt.polygonOffset = true; mt.polygonOffsetFactor = -2; mt.polygonOffsetUnits = -12; } m.frustumCulled = false; m.castShadow = !/fur|brow|lash|eye/.test(p.mat); m.receiveShadow = true; m.bind(sk, new T.Matrix4()); if (p.dm) { m.morphTargetInfluences = [0]; } root.add(m); meshes[p.name] = m; }
  const face = FACE(h.joints), wounds = []; let fi = 0, bi = 0;
  const lagP = h.bones.map(() => new T.Vector3()), lagQ = h.bones.map(() => new T.Quaternion()), one = new T.Vector3(1, 1, 1), wp = new T.Vector3(), wq = new T.Quaternion(), wsc = new T.Vector3(); let first = true;
  const sync = () => { for (let i = 0; i < WOUNDS; i++) { const w = wounds[i]; if (w) { U.uW.value[i].set(w.p[0], w.p[1], w.p[2], w.r * w.g); U.uX.value[i].set(w.b * w.g, w.k * w.g, w.d * w.g2); } else { U.uW.value[i].set(0, 0, 0, 0); U.uX.value[i].set(0, 0, 0); } } };
  return { root, rig, bones, uni: U, meshes, mats, wounds, reset() { first = true; }, shout(k) { meshes.skin.morphTargetInfluences[0] = k; },
    heal() { wounds.length = 0; fi = bi = 0; U.uSweat.value = U.uDirt.value = 0; sync(); },
    wound(where, k) { // where: 'head' 이면 얼굴, 아니면 몸에 튄 피. k 세기
      if (where === 'head') { if (fi < face.length) { const [p, r, b, bl, d] = face[fi]; wounds[fi] = { p, r: r * 1.6, b, k: bl, d, g: .01, g2: 0, m: Math.min(1, .55 + k) }; fi++; } else for (const w of wounds.slice(0, 6)) if (w && w.m < 1.9) { w.m += .22; break; } }
      else { const J = h.joints, i = 6 + bi++ % (WOUNDS - 6), a = Math.random() * 2 - 1; wounds[i] = { p: [J.chest[0] + .1 + Math.random() * .03, J.chest[1] - .16 + Math.random() * .3, a * .13], r: .022 + k * .03, b: .3, k: 1, d: .05 + Math.random() * .12, g: .01, g2: 0, m: 1 }; }
      for (let i = 0; i < WOUNDS; i++) wounds[i] ||= null; },
    bleed(dt) { let c = 0; for (const w of wounds) if (w) { if (w.g < w.m) { w.g = Math.min(w.m, w.g + dt * 5); c = 1; } if (w.g2 < w.m) { w.g2 = Math.min(w.m, w.g2 + dt * .22); c = 1; } } if (c) sync(); },
    apply() { h.bones.forEach((b, i) => { bones[i].position.copy(rig.pos[b]); bones[i].quaternion.copy(rig.q[b]); }); root.updateMatrixWorld(true); },
    lag(dt) { const k = first ? 1 : 1 - Math.exp(-dt * 13); bones.forEach((b, i) => { b.matrixWorld.decompose(wp, wq, wsc); if (first || lagP[i].distanceTo(wp) > .9) { lagP[i].copy(wp); lagQ[i].copy(wq); } else { lagP[i].lerp(wp, k); lagQ[i].slerp(wq, k); } U.uLag.value[i].compose(lagP[i], lagQ[i], wsc).multiply(inv[i]); }); first = false; },
    dispose() { for (const k in mats) mats[k].dispose(); sk.dispose(); } };
}
