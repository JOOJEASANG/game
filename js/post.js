// 화면 후처리: 넓은 밝기로 그린 뒤 배경 흐림, 빛 번짐, 필름 색감, 타격 순간의 일그러짐을 입힌다.
import * as T from '../vendor/three.module.min.js';
const VS = 'varying vec2 u; void main(){ u=uv; gl_Position=vec4(position.xy,0.,1.); }';
const mk = (fs, un) => new T.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms: Object.fromEntries(Object.entries(un).map(([k, v]) => [k, { value: v }])), depthTest: false, depthWrite: false });
const rt = (w, h, o = {}) => new T.WebGLRenderTarget(Math.max(2, w | 0), Math.max(2, h | 0), { type: T.HalfFloatType, depthBuffer: false, ...o });
export class Post {
  constructor(gl) {
    this.gl = gl; this.cam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1); const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); g.setAttribute('uv', new T.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2)); this.quad = new T.Mesh(g, null); this.quad.frustumCulled = false; this.sc = new T.Scene(); this.sc.add(this.quad); this.up = []; this.dn = []; this.hit = 0; this.hx = .5; this.hy = .5; this.low = 0; this.mono = 0;
    const LIN = 'uniform float zn,zf; float lin(float d){ return zn*zf/(zf-d*(zf-zn)); }';
    this.mDof = mk(`uniform sampler2D t,z; uniform vec2 px; uniform float foc,rng; varying vec2 u; ${LIN} vec3 ok(vec3 c){ float l=c.r+c.g+c.b; return l>=0.&&l<900.?max(c,vec3(0.)):vec3(0.); } float coc(vec2 q){ return smoothstep(foc+rng*.35,foc+rng*3.2,lin(texture2D(z,q).r)); } void main(){ vec4 s=vec4(0.); for(int i=0;i<4;i++){ vec2 o=vec2(mod(float(i),2.)-.5,floor(float(i)*.5)-.5)*px*2.; vec2 q=u+o; float c=coc(q); s+=vec4(min(ok(texture2D(t,q).rgb),vec3(6.))*c,c); } gl_FragColor=s*.25; }`, { t: null, z: null, px: new T.Vector2(), foc: 5, rng: 2, zn: .1, zf: 200 });
    this.mBlur = mk('uniform sampler2D t; uniform vec2 px; uniform float r; varying vec2 u; void main(){ vec4 s=texture2D(t,u); for(int i=1;i<20;i++){ float f=float(i),a=f*2.39996,q=sqrt(f/20.)*r; s+=texture2D(t,u+vec2(cos(a),sin(a))*q*px); } gl_FragColor=s/20.; }', { t: null, px: new T.Vector2(), r: 5 });
    this.mDown = mk('uniform sampler2D t; uniform vec2 px; uniform float th; varying vec2 u; vec3 ok(vec3 c){ float l=c.r+c.g+c.b; return l>=0.&&l<900.?max(c,vec3(0.)):vec3(0.); } vec3 g(vec2 o){ vec3 c=min(ok(texture2D(t,u+o*px).rgb),vec3(14.)); if(th>0.){ float l=max(c.r,max(c.g,c.b)); c*=max(0.,l-th)/max(l,1e-3); } return c; } void main(){ vec3 a=g(vec2(-1.,-1.))+g(vec2(1.,-1.))+g(vec2(-1.,1.))+g(vec2(1.,1.)); vec3 b=g(vec2(0.))*4.; vec3 c=g(vec2(-2.,0.))+g(vec2(2.,0.))+g(vec2(0.,-2.))+g(vec2(0.,2.)); gl_FragColor=vec4((a*2.+b+c)/16.,1.); }', { t: null, px: new T.Vector2(), th: 0 });
    this.mUp = mk('uniform sampler2D t,b; uniform vec2 px; uniform float k; varying vec2 u; void main(){ vec3 s=texture2D(t,u).rgb*4.; s+=(texture2D(t,u+vec2(px.x,0.)).rgb+texture2D(t,u-vec2(px.x,0.)).rgb+texture2D(t,u+vec2(0.,px.y)).rgb+texture2D(t,u-vec2(0.,px.y)).rgb)*2.; s+=texture2D(t,u+px).rgb+texture2D(t,u-px).rgb+texture2D(t,u+vec2(px.x,-px.y)).rgb+texture2D(t,u+vec2(-px.x,px.y)).rgb; gl_FragColor=vec4(texture2D(b,u).rgb+s/16.*k,1.); }', { t: null, b: null, px: new T.Vector2(), k: 1 });
    this.mOut = mk(`uniform sampler2D t,b,d,z; uniform float dof,ex,hit,time,asp,low,mono,foc,rng; uniform vec2 hc; uniform vec3 tint; varying vec2 u; ${LIN}
      float hs(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
      vec3 film(vec3 x){ mat3 A=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777),B=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602); x=A*x; x=(x*(x+.0245786)-.000090537)/(x*(.983729*x+.432951)+.238081); return clamp(B*x,0.,1.); }
      vec3 ok(vec3 c){ float l=c.r+c.g+c.b; return l>=0.&&l<900.?max(c,vec3(0.)):vec3(0.); } vec3 get(vec2 q){ vec3 c=ok(texture2D(t,q).rgb); if(dof>.5){ float k=smoothstep(foc+rng*.35,foc+rng*3.2,lin(texture2D(z,q).r)); vec4 f=texture2D(d,q); c=mix(c,f.rgb/max(f.a,.02),k*step(.02,f.a)); } return c; }
      void main(){ vec2 q=u,a=(u-hc)*vec2(asp,1.); float r=length(a); vec3 c;
        if(hit>.004){ vec2 dir=(u-hc); q-=dir*exp(-pow((r-(.12+(1.-hit)*.5))*11.,2.))*hit*.035; c=vec3(0.); float w=0.,j=hs(gl_FragCoord.xy+time); for(int i=0;i<7;i++){ float f=(float(i)+j)/7.; vec2 p=q-dir*f*hit*.045*smoothstep(.04,.5,r); float ca=hit*.006*r; c+=vec3(get(p+dir*ca).r,get(p).g,get(p-dir*ca).b); w+=1.; } c/=w; } else c=get(q);
        c=c+texture2D(b,q).rgb*.16; vec2 v=(u-.5)*vec2(1.05,1.); float vg=smoothstep(.95,.28,length(v)); c*=mix(.42,1.,vg);
        c=film(c*ex*1.25*tint); c=pow(c,vec3(1./2.2)); float l=dot(c,vec3(.3,.59,.11)); c=mix(vec3(l),c,1.06-mono*.75); c=mix(c,c*c*(3.-2.*c),.32); c+=vec3(-.006,.002,.014)*(1.-l)*(1.-l); c=mix(c,vec3(c.r*1.1+.05,c.gb*.7),low*(1.-vg)*.9);
        c+=(hs(gl_FragCoord.xy*.71+fract(time)*61.)-.5)*.035*(1.-l*.6); gl_FragColor=vec4(c,1.); }`, { t: null, b: null, d: null, z: null, dof: 0, ex: 1, hit: 0, time: 0, asp: 1, low: 0, mono: 0, foc: 5, rng: 2, hc: new T.Vector2(.5, .5), tint: new T.Vector3(1, 1, 1), zn: .1, zf: 200 });
  }
  size(w, h, q) { // q: { msaa, dof, bloom }
    if (w === this.w && h === this.h && this.q === q) return; this.free(); this.w = w; this.h = h; this.q = q; this.main = rt(w, h, { depthBuffer: true, samples: q.msaa }); if (q.dof) { this.main.depthTexture = new T.DepthTexture(w, h, T.UnsignedIntType); this.a = rt(w / 2, h / 2); this.b = rt(w / 2, h / 2); }
    let x = w / 2, y = h / 2; for (let i = 0; i < q.bloom; i++) { this.dn.push(rt(x, y)); if (i < q.bloom - 1) this.up.push(rt(x, y)); x /= 2; y /= 2; }
  }
  pass(m, out) { this.quad.material = m; this.gl.setRenderTarget(out); this.gl.render(this.sc, this.cam); }
  punch(x, y, k) { if (k >= this.hit) { this.hx = x; this.hy = y; } this.hit = Math.max(this.hit, k); }
  render(scene, cam, dt, o) { // o: { ex, tint, focus, range, time, low, mono }
    const { gl, main, q } = this, U = (m, v) => { for (const k in v) { const x = m.uniforms[k]; if (x.value?.set && Array.isArray(v[k])) x.value.set(...v[k]); else x.value = v[k]; } return m; };
    gl.setRenderTarget(main); gl.render(scene, cam); this.hit *= Math.exp(-dt * 7); if (this.hit < .01) this.hit = 0;
    if (q.dof) { this.pass(U(this.mDof, { t: main.texture, z: main.depthTexture, px: [1 / this.w, 1 / this.h], foc: o.focus, rng: o.range, zn: cam.near, zf: cam.far }), this.a); this.pass(U(this.mBlur, { t: this.a.texture, px: [2 / this.w, 2 / this.h], r: this.h / 150 }), this.b); }
    let src = main; this.dn.forEach((d, i) => { this.pass(U(this.mDown, { t: src.texture, px: [1 / src.width, 1 / src.height], th: i ? 0 : 1.05 }), d); src = d; });
    let low = this.dn[this.dn.length - 1]; for (let i = this.up.length - 1; i >= 0; i--) { this.pass(U(this.mUp, { t: low.texture, b: this.dn[i].texture, px: [1 / low.width, 1 / low.height], k: 1.1 }), this.up[i]); low = this.up[i]; }
    this.pass(U(this.mOut, { t: main.texture, b: low.texture, d: q.dof ? this.b.texture : null, z: q.dof ? main.depthTexture : null, dof: q.dof ? 1 : 0, ex: o.ex, tint: o.tint, hit: this.hit, hc: [this.hx, this.hy], time: o.time % 10, asp: this.w / this.h, low: o.low || 0, mono: o.mono || 0, foc: o.focus, rng: o.range, zn: cam.near, zf: cam.far }), null);
  }
  free() { this.main?.depthTexture?.dispose(); for (const r of [this.main, this.a, this.b, ...this.up, ...this.dn]) r?.dispose(); this.a = this.b = null; this.up = []; this.dn = []; }
}
