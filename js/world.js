/* =========================================================
   WORLD: ten film-like scenes, one per stop.
   p is the position on the route: 0 = first stop, 9 = last.
   Between two stops the next scene opens inside a lens bubble.
   Scrolling back runs the clock backwards.
   Needs: js/vendor/three.bundle.min.js, js/assets.js
   ========================================================= */
window.createWorld = function (canvas, opts) {
  'use strict';
  const T = window.THREE, A = window.PORTFOLIO_ASSETS, phone = opts.phone, reduced = opts.reduced;

  /* ---------- helpers ---------- */
  let seed = 11;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  const rr = (a, b) => a + (b - a) * rnd(), pick = (a) => a[Math.floor(rnd() * a.length)];
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), lerp = (a, b, t) => a + (b - a) * t;
  const sm = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const V = (x, y, z) => new T.Vector3(x, y, z), C = (h) => new T.Color(h), TAU = Math.PI * 2;
  const hdr = (h, k) => C(h).multiplyScalar(k);
  const FONT = '"Montserrat", "M PLUS 1p", "Hiragino Sans", "Yu Gothic", sans-serif';

  /* ---------- renderer ---------- */
  const renderer = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  renderer.toneMapping = T.NoToneMapping; renderer.autoClear = true; renderer.setClearColor('#000');
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFShadowMap;
  let dpr = Math.min(window.devicePixelRatio || 1, phone ? 1.4 : 1.6), quality = phone ? 1 : 2;
  const camera = new T.PerspectiveCamera(35, 1, 0.1, 2400);
  const U = { t: { value: 0 }, inv: { value: 0 } };

  /* ---------- shared shader code ---------- */
  const NOISE = `
    float h11(float n){return fract(sin(n)*43758.5453);}
    float h31(vec3 p){p=fract(p*.3183099+vec3(.1,.17,.13));p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
    float n3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
      return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
                 mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}
    float fbm(vec3 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*n3(p);p=p*2.03+vec3(1.7,9.2,3.1);a*=.5;}return s;}`;
  const SKY = NOISE + `
    vec3 starLayer(vec3 d,float k,float dens,float sz){vec3 p=d*k,id=floor(p),f=fract(p)-.5;float h=h31(id+7.3);if(h>dens)return vec3(0.);
      vec3 o=(vec3(h31(id+1.1),h31(id+2.2),h31(id+3.3))-.5)*.6;float r=length(f-o);float b=smoothstep(sz,0.,r);float m=h/dens;
      return mix(vec3(1.,.78,.56),vec3(.7,.84,1.),fract(m*7.))*b*b*(.25+3.2*pow(fract(m*31.),7.));}
    vec3 space(vec3 d){
      vec3 c=starLayer(d,80.,.1,.13)*1.5+starLayer(d.zxy,150.,.14,.22)*.7+starLayer(d.yzx,42.,.03,.075)*4.;
      float band=exp(-pow(dot(d,normalize(vec3(.35,.86,-.36)))*2.6,2.));
      float n=fbm(d*3.+4.),m=fbm(d*7.+n*2.);
      c+=band*(vec3(.12,.095,.085)*pow(n,1.5)+vec3(.05,.07,.12)*m*.6)*smoothstep(.3,.8,m+n*.4)*.42;
      return c;}`;
  const RAYV = `varying vec3 vD; void main(){ vec4 v=projectionMatrixInverse2*vec4(position.xy,1.,1.); vD=(camWorld*vec4(v.xyz/v.w,0.)).xyz; gl_Position=vec4(position.xy,1.,1.); }`;
  const camU = { projectionMatrixInverse2: { value: camera.projectionMatrixInverse }, camWorld: { value: camera.matrixWorld } };
  const tri = new T.BufferGeometry(); tri.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  function backdrop(uniforms, frag, defs) { // a shader painted behind everything, one ray per pixel
    const m = new T.Mesh(tri, new T.ShaderMaterial({ uniforms: { ...camU, uT: U.t, ...uniforms }, defines: defs || {}, depthTest: false, depthWrite: false,
      vertexShader: 'uniform mat4 projectionMatrixInverse2,camWorld;' + RAYV, fragmentShader: 'uniform float uT; varying vec3 vD;' + frag }));
    m.frustumCulled = false; m.renderOrder = -100; return m;
  }

  /* ---------- studio light for metal ---------- */
  const envMap = (() => {
    const s = new T.Scene(), add = (x, y, z, w, h, c, k) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: hdr(c, k), side: T.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); };
    s.background = C('#05070c'); add(0, 9, 2, 12, 2.2, '#dfe8ff', 5); add(-9, 2, 3, 2, 9, '#ffd2a0', 5); add(9, 1, -2, 1.4, 10, '#a9c4ff', 6); add(0, -8, 0, 14, 14, '#1a1410', 1); add(3, 3, 10, 5, 3, '#ffffff', 1.4); add(-4, 4, -9, 8, 1, '#ffb066', 5);
    const g = new T.PMREMGenerator(renderer), t = g.fromScene(s, 0.02).texture; g.dispose(); return t;
  })();
  const pbr = (color, metalness, roughness, o) => new T.MeshStandardMaterial({ color, metalness, roughness, ...o });
  const MAT = {
    white: pbr('#d9dce0', 0.15, 0.5), grey: pbr('#6d737c', 0.65, 0.42), dark: pbr('#171a20', 0.55, 0.45), steel: pbr('#b9c0ca', 1, 0.28), gold: pbr('#e8a94a', 1, 0.22),
    lamp: new T.MeshBasicMaterial({ color: hdr('#ffd9a0', 3) }), cold: new T.MeshBasicMaterial({ color: hdr('#a8d0ff', 3) }), red: new T.MeshBasicMaterial({ color: hdr('#ff2a1c', 5) })
  };

  /* ---------- Kit: many small parts, one mesh per material ---------- */
  const _m = new T.Matrix4(), _q = new T.Quaternion(), _e = new T.Euler(), _v = V(0, 0, 0), _s = V(1, 1, 1), UP = V(0, 1, 0), _c = new T.Color();
  class Kit {
    constructor() { this.b = new Map(); }
    add(mat, geo, x = 0, y = 0, z = 0, o = {}) {
      const g = geo.index ? geo.toNonIndexed() : geo.clone(); _e.set(o.rx || 0, o.ry || 0, o.rz || 0);
      g.applyMatrix4(_m.compose(_v.set(x, y, z), _q.setFromEuler(_e), _s.set(o.sx || o.s || 1, o.sy || o.s || 1, o.sz || o.s || 1)));
      for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
      if (!this.b.has(mat)) this.b.set(mat, []); this.b.get(mat).push(g); return this;
    }
    box(mat, w, h, d, x, y, z, o) { return this.add(mat, new T.BoxGeometry(w, h, d), x, y, z, o); }
    rbox(mat, w, h, d, r, x, y, z, o) { return this.add(mat, new T.RoundedBoxGeometry(w, h, d, 2, r), x, y, z, o); }
    cyl(mat, a, b, h, n, x, y, z, o) { return this.add(mat, new T.CylinderGeometry(a, b, h, n), x, y, z, o); }
    ball(mat, r, x, y, z, o) { return this.add(mat, new T.SphereGeometry(r, 20, 14), x, y, z, o); }
    beam(mat, a, b, w) { const d = b.clone().sub(a), l = d.length(), g = new T.CylinderGeometry(w, w, l, 6); g.applyQuaternion(new T.Quaternion().setFromUnitVectors(UP, d.normalize())); const c = a.clone().add(b).multiplyScalar(0.5); return this.add(mat, g, c.x, c.y, c.z); }
    group(shadow) { const g = new T.Group(); this.b.forEach((l, m) => { const q = new T.Mesh(T.mergeGeometries(l), m); q.castShadow = q.receiveShadow = !!shadow; g.add(q); }); return g; }
  }

  /* the traveller: a lone figure in every scene, for scale */
  function astronaut() {
    const k = new Kit(), W = MAT.white, D = MAT.dark;
    k.ball(W, 0.36, 0, 2.62, 0).ball(MAT.gold, 0.3, 0, 2.62, 0.1, { sy: 0.86 }).cyl(MAT.grey, 0.24, 0.28, 0.12, 16, 0, 2.27, 0);
    k.rbox(W, 0.86, 1, 0.52, 0.2, 0, 1.76, 0).rbox(MAT.grey, 0.74, 0.96, 0.36, 0.08, 0, 1.86, -0.42).box(D, 0.36, 0.24, 0.08, 0, 1.86, 0.27).box(MAT.lamp, 0.06, 0.05, 0.03, -0.1, 1.9, 0.32).box(MAT.cold, 0.06, 0.05, 0.03, 0.1, 1.9, 0.32);
    k.cyl(D, 0.36, 0.36, 0.1, 16, 0, 1.24, 0);
    for (const s of [-1, 1]) { k.beam(W, V(0.44 * s, 2.06, 0), V(0.62 * s, 1.5, 0.02), 0.16).beam(W, V(0.62 * s, 1.5, 0.02), V(0.56 * s, 1.02, 0.14), 0.135).ball(W, 0.17, 0.62 * s, 1.5, 0.02).ball(D, 0.13, 0.56 * s, 0.94, 0.16).ball(W, 0.2, 0.42 * s, 2.08, 0); k.beam(W, V(0.2 * s, 1.2, 0), V(0.24 * s, 0.62, 0.05), 0.19).beam(W, V(0.24 * s, 0.62, 0.05), V(0.25 * s, 0.14, 0), 0.165).ball(D, 0.18, 0.24 * s, 0.62, 0.08, { sz: 0.8 }).rbox(D, 0.28, 0.2, 0.46, 0.08, 0.25 * s, 0.1, 0.06); k.beam(D, V(0.24 * s, 2.3, -0.5), V(0.3 * s, 2.42, -0.1), 0.035); }
    return k.group();
  }
  /* an original lifting-body ship */
  function ship(legs) {
    const k = new Kit(), s = new T.Shape(); [[-5, 0], [-4.6, 1.25], [-1.6, 1.75], [2.2, 1.45], [5.2, 0.35], [5.4, 0], [4.4, -0.45], [-4.4, -0.55]].forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)));
    k.add(MAT.white, new T.ExtrudeGeometry(s, { depth: 2.4, bevelEnabled: true, bevelSize: 0.35, bevelThickness: 1.1, bevelSegments: 2 }).translate(0, 0, -1.2));
    for (const z of [-1, 1]) { const w = new T.Shape(); w.moveTo(2.2, 0); w.lineTo(-3.4, 4.2); w.lineTo(-4.8, 4.2); w.lineTo(-4.4, 0); const g = new T.ExtrudeGeometry(w, { depth: 0.22, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 1 }); g.rotateX(z * Math.PI / 2 - z * 0.12); k.add(MAT.grey, g, 0, 0.1, z * 1.6); k.cyl(MAT.dark, 0.62, 0.78, 1.5, 24, -5.2, 0.55, z * 1.35, { rz: Math.PI / 2 }).cyl(MAT.cold, 0.5, 0.5, 0.06, 24, -5.98, 0.55, z * 1.35, { rz: Math.PI / 2 }); k.box(MAT.red, 0.16, 0.1, 0.1, -4.1, 0.45 + 0.1, z * 5.8); }
    for (let i = 0; i < 5; i++) k.box(MAT.lamp, 0.55, 0.22, 0.05, -2.4 + i * 0.95, 0.75, 2.34).box(MAT.dark, 0.05, 1.3, 4.86, -3.2 + i * 1.55, 0.55, 0);
    k.rbox(MAT.dark, 1.5, 0.5, 2.6, 0.2, 2.6, 1.15, 0, { rz: -0.3 }).box(MAT.lamp, 0.06, 0.16, 2, 3.42, 0.98, 0, { rz: -0.3 });
    if (legs) for (const [x, z] of [[3, 0], [-3, 2], [-3, -2]]) k.beam(MAT.grey, V(x, -0.4, z), V(x * 1.12, -2.3, z * 1.3), 0.13).beam(MAT.steel, V(x * 0.7, -0.4, z), V(x * 1.08, -1.5, z * 1.2), 0.07).cyl(MAT.dark, 0.5, 0.6, 0.14, 16, x * 1.12, -2.35, z * 1.3);
    return k.group();
  }

  /* ---------- glowing motes ---------- */
  const dotFrag = 'varying vec3 vC; void main(){ float r=length(gl_PointCoord-.5)*2.; float a=smoothstep(1.,0.,r); gl_FragColor=vec4(vC*a*a,1.); }';
  function motes(n, vert, uniforms, attrs = {}) {
    const g = new T.BufferGeometry(), s = new Float32Array(n * 4); for (let i = 0; i < n * 4; i++) s[i] = rnd();
    g.setAttribute('position', new T.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('aS', new T.BufferAttribute(s, 4)); for (const k in attrs) g.setAttribute(k, attrs[k]);
    const m = new T.Points(g, new T.ShaderMaterial({ uniforms: { uT: U.t, uPx: PX, ...uniforms }, vertexShader: 'uniform float uT,uPx; attribute vec4 aS; varying vec3 vC;' + vert, fragmentShader: dotFrag, blending: T.AdditiveBlending, transparent: true, depthWrite: false }));
    m.frustumCulled = false; return m;
  }
  const PX = { value: 1 };

  /* =====================================================
     SCENES
     keys: [q, camera xyz, look-at xyz, roll]  (q = 0 at the stop)
     ===================================================== */
  const S = [], picks = [];
  const mk = (keys, fov = 35) => { const s = { scene: new T.Scene(), keys, fov, tick() {} }; s.scene.environment = envMap; s.scene.environmentIntensity = 0.5; S.push(s); return s; };

  /* ---------- 0. the black hole ---------- */
  const bhU = { ro: { value: V(0, 0, 20) }, uT: U.t }, letters = [], nameG = new T.Group();
  let bhRT = null;
  const bhMat = new T.ShaderMaterial({ uniforms: { ...camU, ...bhU }, defines: { STEPS: phone ? 80 : 130 }, depthTest: false, depthWrite: false, vertexShader: 'uniform mat4 projectionMatrixInverse2,camWorld;' + RAYV,
    fragmentShader: `uniform float uT; uniform vec3 ro; varying vec3 vD;${SKY}
      float streak(float r,float a){ vec3 q=vec3(r*3.4,cos(a)*2.6,sin(a)*2.6); float n=n3(q)*.5+n3(q*vec3(2.6,2.,2.)+3.)*.3+n3(q*vec3(7.,2.6,2.6)+9.)*.2; return n; }
      void disk(vec3 q,vec3 v,inout vec3 col,inout float al){
        float r=length(q.xz); if(r<2.45||r>11.5)return; float a=atan(q.z,q.x), w=2.6*pow(r,-1.5), P=26.;
        float f1=fract(uT/P),f2=fract(uT/P+.5); float n=mix(streak(r,a+w*P*(f1-.5)),streak(r+3.,a+w*P*(f2-.5)),abs(f1*2.-1.));
        float edge=smoothstep(2.45,3.1,r)*smoothstep(11.5,6.,r); float dens=edge*smoothstep(.22,.78,n+.16*edge);
        vec3 tan_=normalize(vec3(-q.z,0.,q.x)); float dop=pow(max(.25,1.+.5*dot(tan_,-normalize(v))*sqrt(2.6/r)),2.6);
        float h=smoothstep(10.,2.6,r); vec3 c=mix(vec3(.75,.16,.035),mix(vec3(1.,.5,.17),vec3(1.,.9,.74),smoothstep(.5,1.,h)),smoothstep(0.,.6,h));
        c*=(.12+1.5*pow(h,2.6))*dop*(.12+1.5*n*n); float o=clamp(dens*1.25,0.,.97); col+=al*o*c; al*=1.-o; }
      void main(){
        vec3 v=normalize(vD),p=ro,col=vec3(0.); float al=1.,R=19.; bool cap=false;
        float b=dot(p,v),c=dot(p,p)-R*R; if(c>0.){ float d=b*b-c; if(d<0.||b>0.){ gl_FragColor=vec4(space(v),1.); return; } p+=v*(-b-sqrt(d)); }
        vec3 L=cross(p,v); float h2=dot(L,L),glow=0.;
        p+=v*.5*h31(vec3(gl_FragCoord.xy,1.));
        for(int i=0;i<STEPS;i++){ float r2=dot(p,p),r=sqrt(r2); if(r<1.){cap=true;break;} if(r>R+.6&&dot(p,v)>0.)break; if(al<.02)break;
          float dt=clamp(.1*(r-.55),.035,1.3); vec3 a=-1.5*h2*p/(r2*r2*r); vec3 np=p+v*dt+.5*a*dt*dt; v+=a*dt;
          if(p.y*np.y<0.){ vec3 q=mix(p,np,p.y/(p.y-np.y)); disk(q,v,col,al); }
          glow+=al*dt*exp(-abs(p.y)*2.2)*smoothstep(11.,3.,r)*smoothstep(1.6,3.,r)*.0055; p=np; }
        col+=glow*vec3(1.,.55,.25); if(!cap)col+=al*space(normalize(v)); gl_FragColor=vec4(col,1.);
      }` });
  const bhScene = new T.Scene(); { const m = new T.Mesh(tri, bhMat); m.frustumCulled = false; bhScene.add(m); }
  {
    const s = mk([[-0.6, 12, 12, 42, 0, 0, 0, 0.3], [0, 0, 2.5, 31, 0, 0, 0, 0], [0.6, -1.5, 0.35, 5.2, 0.6, 0, 0, -0.5]]);
    const bg = backdrop({ tB: { value: null } }, 'uniform sampler2D tB; uniform vec2 uR; void main(){ gl_FragColor=texture2D(tB,gl_FragCoord.xy/uR); }'); bg.material.uniforms.uR = { value: new T.Vector2(1, 1) }; s.scene.add(bg);
    s.pre = () => { bhU.ro.value.copy(camera.position); const o = renderer.getRenderTarget(); renderer.setRenderTarget(bhRT); renderer.render(bhScene, camera); renderer.setRenderTarget(o); bg.material.uniforms.tB.value = bhRT.texture; bg.material.uniforms.uR.value.set(rts.w, rts.h); };
    const font = new T.Font(A.font), size = 1.42; let x = 0;
    const face = pbr('#fff6ea', 0.2, 0.35, { emissive: '#fff1df', emissiveIntensity: 0.72 }), side = pbr('#c98a4e', 1, 0.24);
    for (const ch of 'MENDSANAA') {
      const g = new T.TextGeometry(ch, { font, size, depth: 0.34, curveSegments: 10, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.018, bevelSegments: 3 }), adv = A.font.glyphs[ch].ha * size / A.font.resolution; g.translate(-adv / 2, -size * 0.35, -0.17);
      const m = new T.Mesh(g, [face, side]), h = new T.Group(); h.add(m); h.position.x = x + adv / 2; nameG.add(h); const L = { m, u: 0, i: letters.length }; letters.push(L); picks.push({ s: 0, obj: m, fn: () => { L.u = 1; } }); x += adv + 0.42;
    }
    x -= 0.42; nameG.children.forEach((h) => { h.position.x -= x / 2; }); nameG.userData.w = x; nameG.position.set(0, -2.2, 9.5); s.scene.add(nameG);
    const l = new T.PointLight('#ff9a4a', 170, 60, 1.6); l.position.set(0, 1.4, 1); const l2 = new T.DirectionalLight('#cfe0ff', 0.7); l2.position.set(-4, 6, 10); s.scene.add(l, l2);
    s.scene.add(motes(phone ? 260 : 700, `void main(){ float r=5.+aS.x*13.,a=aS.y*6.2832+uT*1.1*pow(r,-1.2); vec3 p=vec3(cos(a)*r,(aS.z-.5)*2.4*aS.w,sin(a)*r); vec4 m=viewMatrix*vec4(p,1.); gl_Position=projectionMatrix*m; gl_PointSize=uPx*(.05+.09*aS.w)*900./-m.z*.12; vC=mix(vec3(1.,.55,.25),vec3(1.,.85,.7),aS.w)*(.3+aS.x*.5); }`, {}));
    s.tick = (dt, t, q) => letters.forEach((L) => { // a clicked letter falls towards the hole, then time reverses it
      L.u = Math.max(0, L.u - Math.abs(dt) * 0.42); const f = Math.sin(clamp(L.u, 0, 1) * Math.PI), dive = sm(0.02, 0.5, q); L.m.position.set(0, f * 2.6 + Math.sin(t * 0.5 + L.i * 0.7) * 0.03, -f * f * 9 - dive * dive * (6 + (L.i % 3) * 3)); L.m.rotation.set(f * 5 + dive * (L.i % 2 ? 2 : -2), f * 3 + dive * 1.5, dive * (L.i - 4) * 0.4); L.m.scale.setScalar(1 - f * 0.55);
    });
  }

  /* ---------- 1. the ocean planet ---------- */
  {
    const s = mk([[-0.6, -26, 26, 60, 0, 4, -30, -0.12], [0, -1, 2.9, 23, 1.5, 7.6, -30, 0], [0.6, 4, 19, 2, 2, 30, -80, 0.08]], 38);
    const HOR = `vec3 veil(vec3 d){ d=normalize(d); float y=max(d.y,0.); float n=fbm(vec3(d.xz/(y+.12)*.7,uT*.012)); vec3 sun=normalize(vec3(.3,.27,-1.)); float a=max(dot(d,sun),0.);
      vec3 c=mix(vec3(.34,.35,.33),vec3(.075,.115,.145),pow(y,.45)); c*=.12+.85*n*n*1.6; c+=vec3(1.,.7,.4)*(pow(a,10.)*.05+pow(a,70.)*.16+pow(a,900.)*.3)*(.3+n); return c; } vec3 heaven(vec3 d){ float a=dot(normalize(d),normalize(vec3(.3,.27,-1.))); return veil(d)+vec3(1.,.72,.42)*smoothstep(.99935,.9996,a)*3.; }`;
    s.scene.add(backdrop({}, NOISE + HOR + 'void main(){ gl_FragColor=vec4(heaven(vD),1.); }'));
    const rise = { value: 0 };
    const SEA = `uniform float uRise; float sea(vec2 p,int o){ float h=0.; vec2 d=vec2(.8,.6); float f=.24,a=.44,t=uT*.8; for(int i=0;i<o;i++){ h+=a*(1.-abs(sin(dot(p,d)*f+t*(1.+.25*float(i))+1.7*n3(vec3(p*f*.6,t*.13+float(i)))))); d=mat2(.62,-.78,.78,.62)*d; f*=1.85; a*=.6; } return h-.5; }
      float swell(vec2 p){ float zc=-176.+uRise*60.+9.*n3(vec3(p.x*.012,3.,uT*.03))+p.x*p.x*.0009; float z=p.y-zc; float w=z>0.?15.:46.; return (44.+13.*n3(vec3(p.x*.017,uT*.02,8.)))*exp(-z*z/(w*w))*smoothstep(-330.,-120.,p.y+150.-abs(p.x)*.15); }`;
    const g = new T.PlaneGeometry(1, 1, phone ? 150 : 260, phone ? 170 : 300), P = g.attributes.position; for (let i = 0; i < P.count; i++) { const u = P.getX(i) * 2, v = 0.5 - P.getY(i), z = 46 - Math.pow(v, 1.5) * 330; P.setXYZ(i, u * (60 + v * 330), 0, z); }
    const m = new T.Mesh(g, new T.ShaderMaterial({ uniforms: { uT: U.t, uRise: rise }, vertexShader: 'uniform float uT; varying vec3 vP;' + NOISE + SEA + 'void main(){ vec3 p=position; p.y+=sea(p.xz,3)+swell(p.xz); vP=p; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }',
      fragmentShader: 'uniform float uT; varying vec3 vP;' + NOISE + HOR + SEA + `void main(){ vec3 V=normalize(vP-cameraPosition); float D=length(vP-cameraPosition),e=.04+D*.0022; vec2 p=vP.xz;
        #define H(q) (sea(q,6)+swell(q))
        float h=H(p); vec3 n=normalize(vec3(h-H(p+vec2(e,0.)),e,h-H(p+vec2(0.,e)))); n=normalize(mix(n,vec3(0.,1.,0.),clamp(D*.0011,0.,.4)*(1.-smoothstep(3.,20.,vP.y)))); if(dot(n,V)>0.)n=normalize(n-V*dot(n,V)*1.1);
        float fr=.02+.98*pow(1.-max(dot(n,-V),0.),5.); vec3 r=reflect(V,n); r.y=abs(r.y)+.02; vec3 sun=normalize(vec3(.3,.27,-1.));
        vec3 deep=mix(vec3(.006,.022,.03),vec3(.035,.1,.105),smoothstep(-.4,.5,h-swell(p))+smoothstep(4.,42.,vP.y)*.6); deep+=vec3(.06,.17,.15)*pow(max(dot(V,sun),0.),6.)*smoothstep(12.,52.,vP.y)*1.6;
        vec3 c=mix(deep,veil(r),fr*(.34+.38*smoothstep(12.,90.,D))); c+=vec3(1.,.82,.6)*pow(max(dot(r,sun),0.),180.)*.9;
        float foam=smoothstep(.68,.95,fbm(vec3(p.x*.22,(p.y+vP.y*1.5)*.09-uT*.25,2.))+smoothstep(36.,54.,vP.y)*.4)*smoothstep(12.,42.,vP.y)+smoothstep(.34,.6,sea(p,4))*smoothstep(.5,.75,n3(vec3(p*2.4,uT*.5)))*.5; c=mix(c,vec3(.36,.39,.4),clamp(foam,0.,1.)*.75);
        float fog=1.-exp(-pow(D*.0043,1.9)); gl_FragColor=vec4(mix(c,veil(normalize(V+vec3(0.,.03,0.))),fog*(1.-.5*smoothstep(10.,60.,vP.y))),1.); }` })); m.frustumCulled = false; s.scene.add(m);
    const sh = ship(true); sh.position.set(8.4, 2.1, -17); sh.rotation.set(0, 2.5, 0.03); sh.scale.setScalar(1.05); s.scene.add(sh);
    const as = astronaut(); as.position.set(-0.6, -0.5, 0.5); as.rotation.y = Math.PI + 0.25; s.scene.add(as);
    const d = new T.DirectionalLight('#ffcf98', 2.2); d.position.set(30, 27, -80); const h = new T.HemisphereLight('#a9bcc4', '#1b2a2c', 0.7), f = new T.DirectionalLight('#b9ccd6', 0.35); f.position.set(5, 8, 20); s.scene.add(d, h, f);
    s.scene.add(motes(phone ? 200 : 500, `void main(){ vec3 p=vec3((aS.x-.5)*70.,mod(aS.y*16.+uT*(.4+aS.w),16.)-.4,30.-aS.z*70.); p.x+=mod(uT*3.*(1.+aS.w),70.); p.x=mod(p.x+35.,70.)-35.; vec4 m=viewMatrix*vec4(p,1.); gl_Position=projectionMatrix*m; gl_PointSize=uPx*(1.+aS.w*2.)*14./-m.z; vC=vec3(.5,.52,.5)*.14*exp(-p.y*.22); }`, {}));
    s.tick = (dt, t, q) => { rise.value = sm(-0.5, 0.6, q); sh.position.y = 2.1 + Math.sin(t * 0.7) * 0.12; sh.rotation.z = 0.03 + Math.sin(t * 0.5) * 0.012; };
  }

  /* ---------- 2. the wormhole to Japan ---------- */
  {
    const s = mk([[-0.6, 30, 12, 52, 0, 0, 0, 0.35], [0, 1.5, 1, 33, 0, 0, 0, 0.04], [0.6, 0, 0.2, 5.4, 0, 0, -8, -0.2]]);
    s.scene.add(backdrop({ ro: { value: camera.position } }, 'uniform vec3 ro;' + SKY + `
      vec3 dawn(vec3 d){ d=normalize(d); float y=d.y; vec3 sun=normalize(vec3(0.,.1,-1.)); float a=dot(d,sun); float n=fbm(vec3(d.x*3./(abs(y)+.25),y*9.,uT*.02));
        vec3 sky=mix(vec3(.62,.2,.12),vec3(.035,.05,.13),pow(clamp(abs(y),0.,1.),.45)); sky+=vec3(1.,.36,.14)*pow(max(a,0.),7.)*.55; sky*=.6+.75*n; float disc=smoothstep(.9715,.9735,a); sky=mix(sky,vec3(3.1,.36,.17)*(1.-.35*smoothstep(.1,-.1,y-.04)),disc*step(0.,y));
        if(y<0.){ float g=n3(vec3(d.x/(-y+.02)*2.,1./(-y+.02)*3.,uT*.6)); sky=mix(sky*.32,vec3(1.5,.3,.12)*pow(max(dot(normalize(vec3(d.x,-y,d.z)),sun),0.),5.),.55*g); }
        return sky+starLayer(d,90.,.06,.25)*smoothstep(.2,.7,y); }
      void main(){ vec3 v=normalize(vD); float R=6.; float b=dot(ro,v); vec3 nn=ro-b*v; float im=length(nn); vec3 n=nn/max(im,1e-4); vec3 c; float ri=length(ro);
        if(ri<R){ c=dawn(v); }
        else if(b<0.&&im<R){ float x=im/R; float ph=3.05*pow(x,3.6)+x*.55; vec3 d=v*cos(ph)+n*sin(ph); c=dawn(d); float e=smoothstep(.93,1.,x); c+=vec3(.75,.86,1.)*pow(x,34.)*.5; c*=1.-.35*smoothstep(.75,.97,x)*(1.-e); }
        else { float ang=b<0.?2.6*pow(R/im,5.)+.35*R*R/(im*im):0.; vec3 d=v*cos(ang)-n*sin(ang); c=space(d); c+=vec3(.5,.68,1.)*exp(-(im-R)*2.6)*.16*step(b,0.); }
        gl_FragColor=vec4(c,1.); }`));
    const sh = ship(); s.scene.add(sh); sh.scale.setScalar(0.2);
    const l = new T.PointLight('#ff8a5a', 120, 80, 1.7), d = new T.DirectionalLight('#dbe8ff', 1.8); d.position.set(10, 12, 16); s.scene.add(l, d);
    s.tick = (dt, t, q) => { const a = -0.95 + q * 2.4 + Math.sin(t * 0.09) * 0.2, r = lerp(9.4, 5, sm(0, 0.6, q)); sh.position.set(Math.sin(a) * r, 1.7 + Math.sin(t * 0.3) * 0.2, Math.cos(a) * r + 1); sh.rotation.set(0.15, -a + Math.PI * 0.12, 0.1, 'YXZ'); };
  }

  /* ---------- 3. the lattice: AI years ---------- */
  const ripple = { o: { value: V(0, 0, -20) }, r: { value: 999 } };
  {
    const s = mk([[-0.6, 0, 26, 40, 0, -6, -30, 0.7], [0, 0, 1.6, 27, 0.6, 0.6, -20, 0.1], [0.6, 6, -4, -34, 14, 8, -100, -0.6]], 42);
    s.scene.background = C('#020202');
    const cell = 9, n = 5, list = []; for (let a = -n; a <= n; a++) for (let b = -n; b <= n; b++) for (let ax = 0; ax < 3; ax++) for (let k = 0; k < (phone ? 2 : 5); k++) list.push([ax, a, b, k]);
    const g = new T.BoxGeometry(1, 1, 1, 1, 1, 1), im = new T.InstancedMesh(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { uT: U.t, uO: ripple.o, uRr: ripple.r }, vertexShader: 'varying vec3 vP; varying float vA,vS; attribute vec2 aK; void main(){ vec4 p=instanceMatrix*vec4(position,1.); vP=p.xyz; vA=aK.x; vS=aK.y; gl_Position=projectionMatrix*viewMatrix*p; }',
      fragmentShader: 'uniform float uT,uRr; uniform vec3 uO; varying vec3 vP; varying float vA,vS;' + NOISE + `void main(){ float s=vA<.5?vP.x:vA<1.5?vP.y:vP.z; float D=length(vP-cameraPosition); float f=fract(s*.021*(1.+vS)-uT*(.10+.2*vS)*(vS>.5?1.:-1.)+vS*17.); float pulse=pow(f,26.)*9.+pow(f,5.)*.55; float page=.35+.9*step(.42,n3(vec3(s*1.6,vS*40.,1.)))*n3(vec3(s*.12,vS*9.,uT*.05));
        float w=exp(-pow((length(vP-uO)-uRr)*.35,2.))*5.; vec3 c=mix(vec3(1.,.55,.2),vec3(.95,.86,.72),fract(vS*5.3)); c=mix(c,vec3(.5,.72,1.),step(.86,fract(vS*3.1))); c*=(.085*page+pulse*.24+w*.35); c*=exp(-D*.021)*smoothstep(1.5,7.,D)*(1.-smoothstep(60.,95.,D)); gl_FragColor=vec4(c*1.45,1.); }` }), list.length);
    const aK = new Float32Array(list.length * 2); list.forEach(([ax, a, b, k], i) => { const j = k ? 0.34 : 0, u = a * cell + (k ? rr(-j, j) * 2.2 : 0), v = b * cell + (k ? rr(-j, j) * 2.2 : 0), w = k ? 0.022 : 0.05, L = 200; if (ax === 0) _m.makeScale(L, w, w).setPosition(0, u, v - 20); else if (ax === 1) _m.makeScale(w, L, w).setPosition(u, 0, v - 20); else _m.makeScale(w, w, L).setPosition(u, v, -20); im.setMatrixAt(i, _m); aK[i * 2] = ax; aK[i * 2 + 1] = rnd(); });
    g.setAttribute('aK', new T.InstancedBufferAttribute(aK, 2)); im.frustumCulled = false; s.scene.add(im);
    // nodes on the crossings
    const nd = []; for (let a = -n; a <= n; a++) for (let b = -n; b <= n; b++) for (let c = -n; c <= n; c++) nd.push(a * cell, b * cell, c * cell - 20);
    s.scene.add(motes(nd.length / 3, `uniform vec3 uO; uniform float uRr; attribute vec3 aP; void main(){ vec4 m=viewMatrix*vec4(aP,1.); float D=-m.z; gl_Position=projectionMatrix*m; float a=pow(.5+.5*sin(uT*(.5+aS.x)+aS.y*40.),6.)+3.*exp(-pow((length(aP-uO)-uRr)*.3,2.)); gl_PointSize=uPx*(3.+a*7.)*58./max(D,1.)*.36; vC=mix(vec3(1.,.6,.25),vec3(1.,.93,.8),aS.z)*(.2+a*1.2)*exp(-max(D,0.)*.02)*smoothstep(1.,8.,D); }`, { uO: ripple.o, uRr: ripple.r }, { aP: new T.Float32BufferAttribute(nd, 3) }));
    // panes of weights hanging in the lattice
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 512; const x = cv.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, 512, 512); x.font = '600 15px monospace'; for (let r = 0; r < 26; r++) for (let c = 0; c < 9; c++) { const v = rnd(); x.fillStyle = `rgba(255,${200 + v * 50 | 0},${140 + v * 90 | 0},${0.15 + v * v * 0.85})`; x.fillText((rr(-1, 1)).toFixed(3), 8 + c * 56, 18 + r * 19.4); }
    const tx = new T.CanvasTexture(cv); tx.colorSpace = T.SRGBColorSpace; tx.anisotropy = 4; const pm = new T.MeshBasicMaterial({ map: tx, transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, opacity: 0.26 }), pg = new T.PlaneGeometry(7.6, 7.6), pn = 70, pi = new T.InstancedMesh(pg, pm, pn);
    for (let i = 0; i < pn; i++) { const a = Math.floor(rr(-4, 4)) + 0.5, b = Math.floor(rr(-4, 4)) + 0.5, c = Math.floor(rr(-5, 2)); _e.set(0, 0, 0); let p; const k = i % 3; if (k === 0) p = [a * cell, b * cell, c * cell - 20]; else if (k === 1) { _e.y = Math.PI / 2; p = [Math.round(a) * cell || cell, b * cell, (c + 0.5) * cell - 20]; } else { _e.x = Math.PI / 2; p = [a * cell, Math.round(b) * cell || -cell, (c + 0.5) * cell - 20]; } if (Math.hypot(p[0], p[1]) < 7) p[0] += cell; pi.setMatrixAt(i, _m.compose(_v.set(...p), _q.setFromEuler(_e), _s.set(1, 1, 1))); } pi.frustumCulled = false; s.scene.add(pi);
    const as = astronaut(); s.scene.add(as); const l = new T.PointLight('#ffb36a', 160, 40, 1.6), l2 = new T.PointLight('#9fc4ff', 90, 40, 1.6); l.position.set(-5, 4, 3); l2.position.set(7, -2, 6); s.scene.add(l, l2, new T.HemisphereLight('#ffc890', '#301808', 0.8)); s.scene.environmentIntensity = 0.7;
    s.click = (ray) => { ripple.o.value.copy(ray.ray.origin).addScaledVector(ray.ray.direction, 34); ripple.r.value = 0; };
    s.tick = (dt, t) => { ripple.r.value += Math.abs(dt) * 24; as.position.set(3, -1.4 + Math.sin(t * 0.4) * 0.35, 9); as.rotation.set(0.35 + Math.sin(t * 0.2) * 0.2, Math.PI + t * 0.09, 0.35 + Math.sin(t * 0.17) * 0.25); };
  }

  /* ---------- 4. the folding city ---------- */
  {
    const s = mk([[-0.6, 170, 120, 190, 0, 30, -40, -0.2], [0, 92, 46, 141, -8, 60, -34, 0], [0.6, 10, 74, 16, 0, 80, -80, -2.6]], 50), fold = { value: 0 }, R0 = 76;
    const BEND = `uniform float uFold; const float RR=${R0}.; const float Z0=20.;
      vec3 bend(vec3 p){ float d=max(0.,-p.z-Z0); float k=max(uFold,.002)/RR; float a=d*k; float r=1./k; if(d<=0.)return p; if(a>3.14159)return vec3(p.x,2.*r-p.y,-Z0+d-3.14159*r); return vec3(p.x,r-cos(a)*(r-p.y),-Z0-sin(a)*(r-p.y)); }
      vec3 bendN(vec3 n,float z){ float a=min(3.14159,max(0.,-z-Z0)*max(uFold,.002)/RR); return vec3(n.x,n.y*cos(a)-n.z*sin(a),n.y*sin(a)+n.z*cos(a)); }`;
    const FOGC = `vec3 dusk(vec3 d){ float y=d.y; vec3 c=mix(vec3(.085,.075,.085),vec3(.014,.022,.042),smoothstep(-.05,.6,y)); c+=vec3(.5,.2,.07)*exp(-abs(y-.06)*7.)*smoothstep(-.2,-1.,d.z)*.3; return c; }`;
    s.scene.add(backdrop({}, NOISE + FOGC + 'void main(){ vec3 d=normalize(vD); gl_FragColor=vec4(dusk(d)*(.75+.5*fbm(vec3(d.xy*4.,uT*.01))),1.); }'));
    const mats = []; const col = [], cell = 11.5; const COC = [21, 6];
    for (let i = -8; i <= 8; i++) for (let j = 5; j >= -33; j--) {
      const x = i * cell, z = j * cell; if (Math.abs(i) < 1 || i % 5 === 0 || j % 6 === 0) continue; if (Math.hypot(x - COC[0], z - COC[1]) < 12) continue; if (z > 60) continue;
      const c = Math.exp(-Math.pow(x / 95, 2)), n = rnd() < 0.3 ? 4 : 1; for (let k = 0; k < n; k++) { const h = (6 + Math.pow(rnd(), 2.2) * 44 * c + rr(0, 9)) * (z > 20 ? 0.42 : z > -20 ? 0.75 : 1), w = n > 1 ? rr(3.6, 5) : rr(7.4, 10); mats.push([x + (n > 1 ? ((k % 2) - 0.5) * 5.6 : 0), z + (n > 1 ? ((k >> 1) - 0.5) * 5.6 : 0), w, h, n > 1 ? rr(3.6, 5) : rr(7.4, 10)]); if (h > 24 && n === 1) { mats.push([x + rr(-1, 1), z + rr(-1, 1), w * 0.6, h + rr(2, 9), w * 0.55]); if (rnd() > 0.5) mats.push([x, z, 0.35, h + rr(14, 24), 0.35]); } }
    }
    const g = new T.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), city = new T.InstancedMesh(g, new T.ShaderMaterial({ uniforms: { uT: U.t, uFold: fold }, vertexShader: 'varying vec3 vL,vN,vW; varying float vS,vH; flat varying vec3 vO;' + BEND + `void main(){ vec3 sc=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz)); vec3 p=(instanceMatrix*vec4(position,1.)).xyz; vL=(position+vec3(.5,0.,.5))*sc; vO=normal; vS=fract(sin(dot(instanceMatrix[3].xz,vec2(12.98,78.23)))*43758.5); vH=sc.y; vN=bendN(normal,p.z); vW=bend(p); gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.); }`,
      fragmentShader: 'uniform float uT; varying vec3 vL,vN,vW; varying float vS,vH; flat varying vec3 vO;' + NOISE + FOGC + `float h2(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
        void main(){ vec3 V=vW-cameraPosition; float D=length(V); V/=D; vec3 n=normalize(vN); float sd=floor(vS*97.); vec3 base=mix(vec3(.07,.08,.095),vec3(.17,.155,.145),vS); vec3 L=normalize(vec3(-.5,.35,-.8));
          vec3 c=base*(.35+.5*max(dot(n,L),0.)*vec3(1.6,1.1,.8)+.3*max(n.z,0.)+.07*max(n.y,0.)); float refl=pow(1.-max(dot(n,-V),0.),4.); c+=dusk(reflect(V,n))*(.1+refl*.7);
          if(abs(vO.y)<.5){ float u=abs(vO.x)>.5?vL.z:vL.x; float ww=mix(.7,1.25,fract(vS*7.)),wh=mix(.95,1.3,fract(vS*3.)); vec2 g=vec2(u/ww,vL.y/wh),id=floor(g),f=fract(g),w=fwidth(g)+.001; vec2 a=smoothstep(vec2(.1,.2)-w,vec2(.1,.2)+w,f)*(1.-smoothstep(vec2(.9,.82)-w,vec2(.9,.82)+w,f)); float m=a.x*a.y;
            float r=h2(id+sd+(abs(vO.x)>.5?31.:0.)),fl=h2(vec2(id.y,sd)); float on=step(.66-.3*step(.84,fl),r); float tw=step(.985,h2(id+floor(uT*.4)+sd)); on=mix(on,1.-on,tw); vec3 lc=mix(vec3(1.,.66,.34),vec3(.75,.88,1.),step(.74,fract(vS*13.+fl*.4)));
            float far=smoothstep(.45,1.1,max(w.x,w.y)); c=mix(c*(1.-.45*m*(1.-far)),c,0.); c+=lc*mix(m*on*(.2+1.7*pow(fract(r*17.),4.)),.1,far); c+=vec3(1.,.55,.25)*exp(-vL.y*.24)*.16; }
          else { c*=.8; vec2 q=abs(fract(vL.xz*.28)-.5); c*=.75+.5*step(.3,max(q.x,q.y)); }
          float fog=1.-exp(-pow(D*.0023,1.8)); gl_FragColor=vec4(mix(c,dusk(V),fog),1.); }` }), mats.length);
    mats.forEach(([x, z, w, h, d], i) => city.setMatrixAt(i, _m.makeScale(w, h, d).setPosition(x, 0, z))); city.frustumCulled = false; s.scene.add(city);
    const gg = new T.PlaneGeometry(196, 480, 1, 160); gg.rotateX(-Math.PI / 2); gg.translate(0, 0, -160); const gm = new T.Mesh(gg, new T.ShaderMaterial({ side: T.DoubleSide, uniforms: { uT: U.t, uFold: fold }, vertexShader: 'varying vec3 vP,vW;' + BEND + 'void main(){ vP=position; vW=bend(position); gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.); }', fragmentShader: 'uniform float uT; varying vec3 vP,vW;' + NOISE + FOGC + `void main(){ vec3 V=vW-cameraPosition; float D=length(V); V/=D; vec2 q=vP.xz/11.5; float ax=abs(mod(q.x+.5,5.)-.5-0.),az=abs(mod(q.y+.5,6.)-.5); float rd=max(step(ax,.5),step(az,.5)); rd=max(rd,step(abs(q.x),.5)); vec3 c=mix(vec3(.03,.032,.036),vec3(.055,.05,.05),rd); c+=vec3(1.,.5,.2)*(.012+.05*n3(vec3(vP.xz*.35,2.)))*rd; c+=dusk(vec3(V.x,abs(V.y),V.z))*pow(1.-abs(V.y),3.)*.1*n3(vec3(vP.xz*.9,1.)); float fog=1.-exp(-pow(D*.0023,1.8)); gl_FragColor=vec4(mix(c,dusk(V),fog),1.); }` })); gm.frustumCulled = false; s.scene.add(gm);
    // traffic
    s.scene.add(motes(phone ? 700 : 2200, `${BEND} void main(){ float lane=floor(aS.x*14.); float d=aS.w>.5?1.:-1.; float sp=(6.+8.*aS.y)*d; vec3 p; if(lane<9.){ float c=lane<3.?0.:(floor(lane)-5.5<0.?-1.:1.)*57.5; if(lane<3.)c=0.; p=vec3(c+d*1.7+(aS.y-.5)*1.6,.7,58.-mod(aS.z*440.+uT*sp,440.)); } else { float c=(lane-9.)*69.; p=vec3(mod(aS.z*190.+uT*sp,190.)-95.,.7,-c+d*1.7); } vec3 w=bend(p); vec4 m=viewMatrix*vec4(w,1.); gl_Position=projectionMatrix*m; gl_PointSize=uPx*clamp(170./-m.z,1.2,9.); vC=(d>0.?vec3(1.,.12,.05):vec3(1.,.9,.72))*2.4*exp(m.z*.003); }`, { uFold: fold }));
    // the campus tower
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 1024; const c = cv.getContext('2d'); c.fillStyle = '#0e1a33'; c.fillRect(0, 0, 512, 1024); for (let y = 0; y < 1024; y += 9) for (let x = 0; x < 512; x += 9) { const r = rnd(); c.fillStyle = r > 0.66 ? '#ffd898' : r > 0.45 ? '#3f5e96' : '#14233f'; c.fillRect(x + 1, y + 2, 7, 5); } c.strokeStyle = '#e8edf5'; c.lineCap = 'round'; for (let i = -10; i < 14; i++) { c.lineWidth = 7; c.beginPath(); c.moveTo(i * 64, 0); c.bezierCurveTo(i * 64 + 120, 300, i * 64 + 180, 680, i * 64 + 420, 1024); c.stroke(); c.lineWidth = 4; c.beginPath(); c.moveTo(i * 64 + 256, 0); c.bezierCurveTo(i * 64 + 140, 340, i * 64 + 100, 660, i * 64 - 140, 1024); c.stroke(); }
    const tx = new T.CanvasTexture(cv); tx.colorSpace = T.SRGBColorSpace; tx.wrapS = T.RepeatWrapping; tx.repeat.set(3, 1); tx.anisotropy = 8; const pts = []; for (let i = 0; i <= 40; i++) { const u = i / 40; pts.push(new T.Vector2(Math.max(0.05, 8 * Math.pow(Math.sin(Math.PI * (0.2 + u * 0.8)), 0.62)), u * 50)); } const co = new T.Mesh(new T.LatheGeometry(pts, 64), pbr('#8fa3c8', 0.4, 0.25, { map: tx, emissiveMap: tx, emissive: '#ffffff', emissiveIntensity: 0.55 })); co.position.set(COC[0], 0, COC[1]); s.scene.add(co);
    // rooftop with the traveller
    const k = new Kit(), con = pbr('#3c3f45', 0.1, 0.85); k.box(con, 34, 1, 26, 94, 40.5, 141).box(con, 34, 0.7, 0.5, 94, 41.3, 128.3).box(MAT.grey, 3, 1.6, 2, 90, 41.8, 132).box(MAT.dark, 0.1, 6, 0.1, 79, 44, 130).box(MAT.red, 0.2, 0.2, 0.2, 79, 47.1, 130); s.scene.add(k.group());
    const as = astronaut(); as.position.set(83.4, 41, 131); as.rotation.y = -2.63; s.scene.add(as); const d = new T.DirectionalLight('#ffc08a', 2.2); d.position.set(-70, 40, -60); const f = new T.DirectionalLight('#9fb8e0', 0.9); f.position.set(20, 30, 60); s.scene.add(d, f, new T.HemisphereLight('#6d86b0', '#4a2f1c', 0.9));
    let extra = 0; s.click = () => { extra = 1; };
    s.tick = (dt, t, q) => { extra = Math.max(0, extra - Math.abs(dt) * 0.22); fold.value = Math.max(0.0, sm(-0.42, 0.05, q) - Math.sin(extra * Math.PI) * 0.96) * (1 + Math.sin(t * 0.12) * 0.03); };
  }

  /* ---------- 5. the inversion hall: skills ---------- */
  const slabs = [];
  {
    const s = mk([[-0.6, 0, 26, 46, 0, 0, -20, 0.25], [0, 0, 4.4, 33, 0, 6.6, -10, 0], [0.6, 0, 3.4, -16, 0, 5, -60, 0]], 40); s.scene.environmentIntensity = 0.22; s.scene.background = C('#020203'); s.scene.fog = new T.Fog('#040305', 26, 92);
    const conc = (() => { const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d'); x.fillStyle = '#8b8b8b'; x.fillRect(0, 0, 512, 512); for (let i = 0; i < 9000; i++) { const v = 100 + rnd() * 90 | 0; x.fillStyle = `rgba(${v},${v},${v},.16)`; const r = rnd() * rnd() * 26; x.fillRect(rnd() * 512, rnd() * 512, r, r * 0.6); } x.strokeStyle = 'rgba(20,20,20,.8)'; x.lineWidth = 3; x.strokeRect(0, 0, 512, 512); x.fillStyle = 'rgba(20,20,20,.7)'; for (const a of [96, 416]) for (const b of [96, 416]) { x.beginPath(); x.arc(a, b, 7, 0, TAU); x.fill(); } const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8; return t; })();
    const cm = (u, v) => { const t = conc.clone(); t.repeat.set(u, v); t.needsUpdate = true; return pbr('#77777c', 0.05, 0.62, { map: t, bumpMap: t, bumpScale: 1.2, side: T.DoubleSide }); };
    const world = new T.Group(), mirror = new T.Group(); mirror.scale.y = -1; s.scene.add(world, mirror); const both = (f) => { world.add(f()); mirror.add(f()); };
    both(() => { const g = new T.Group(); for (const x of [-20, 20]) { const w = new T.Mesh(new T.PlaneGeometry(120, 26), cm(17, 4)); w.position.set(x, 13, -30); w.rotation.y = x < 0 ? Math.PI / 2 : -Math.PI / 2; g.add(w); } const b = new T.Mesh(new T.PlaneGeometry(40, 26), cm(6, 4)); b.position.set(0, 13, -62); g.add(b); const c = new T.Mesh(new T.PlaneGeometry(40, 120), cm(6, 17)); c.position.set(0, 24, -30); c.rotation.x = Math.PI / 2; g.add(c); return g; });
    const redM = new T.MeshBasicMaterial({ color: hdr('#ff2414', 1.9) }), blueM = new T.MeshBasicMaterial({ color: hdr('#1f6bff', 2.1) });
    both(() => { const k = new Kit(); for (let i = 0; i < 9; i++) for (const sd of [-1, 1]) { const m = sd < 0 ? redM : blueM, z = 12 - i * 9; k.box(m, 0.12, 15, 0.12, sd * 19.7, 9, z).box(m, 9, 0.1, 0.12, sd * 10, 23.6, z); k.box(MAT.dark, 0.5, 24, 0.9, sd * 19.6, 12, z + 1); } k.box(new T.MeshBasicMaterial({ color: hdr('#fff3e2', 1.5) }), 1.1, 18, 0.1, 0, 9, -61.6); return k.group(); });
    // the turning gate at the far end
    const gates = []; both(() => { const k = new Kit(); for (const a of [0, 1, 2, 3]) k.box(MAT.steel, 7.6, 10, 0.3, 0, 5, 0, { ry: a * Math.PI / 4 }); k.cyl(MAT.dark, 4.4, 4.4, 0.6, 48, 0, 10.2, 0).cyl(MAT.dark, 0.5, 0.5, 10, 20, 0, 5, 0); const g = k.group(); g.position.z = -34; gates.push(g); return g; });
    const X = [-10.6, -4.3, 4.3, 10.6], Z = [-1, -9, -9, -1], faces = [], sm2 = pbr('#1a1b1f', 0.75, 0.36);
    for (let i = 0; i < 4; i++) { const cv = document.createElement('canvas'); cv.width = 256; cv.height = 900; const tex = new T.CanvasTexture(cv); tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 8; const em = new T.MeshBasicMaterial({ map: tex, transparent: true, blending: T.AdditiveBlending, depthWrite: false }); em.color.setScalar(0.92); const S0 = { cv, tex, key: 'skill_' + (i + 1), m: [], hit: 0 };
      both(() => { const g = new T.Group(), b = new T.Mesh(new T.RoundedBoxGeometry(4.3, 14, 1.1, 2, 0.06), sm2), f = new T.Mesh(new T.PlaneGeometry(3.7, 13), em), k = new Kit(), e = i < 2 ? redM : blueM; f.position.z = 0.58; k.box(e, 0.07, 14, 0.07, -2.17, 0, 0.56).box(e, 0.07, 14, 0.07, 2.17, 0, 0.56); g.add(b, f, k.group()); g.position.set(X[i], 7.5, Z[i]); S0.m.push(g); return g; }); slabs.push(S0); picks.push({ s: 5, obj: S0.m[0], fn: () => { S0.hit = 1; } }); }
    const floor = new T.Mesh(new T.PlaneGeometry(60, 140), pbr('#0b0b0e', 0.6, 0.3, { transparent: true, opacity: 0.8 })); floor.rotation.x = -Math.PI / 2; floor.position.z = -30; floor.renderOrder = 5; s.scene.add(floor);
    both(() => { const a = astronaut(); a.position.set(0, 0, 4); a.rotation.y = Math.PI; return a; });
    for (const [x, c, k] of [[-13, '#ff2a18', 300], [13, '#2a70ff', 360]]) { const l = new T.PointLight(c, k, 70, 1.7); l.position.set(x, 13, 7); const l2 = new T.PointLight(c, k * 0.8, 60, 1.7); l2.position.set(x, 9, -26); s.scene.add(l, l2); } const w = new T.PointLight('#fff0dc', 260, 60, 1.6); w.position.set(0, 9, -50); s.scene.add(w);
    // sparks: red ones fall, blue ones rise (inverted)
    for (const m of [1, -1]) s.scene.add(motes(phone ? 240 : 700, `void main(){ float side=aS.w>.5?1.:-1.; float y=fract(aS.y+uT*(.03+.05*aS.z)*side); vec3 p=vec3(side*(1.6+aS.x*17.),y*20.*${m}.,18.-aS.z*62.); p.x+=sin(uT*.6+aS.y*30.)*.4; vec4 v=viewMatrix*vec4(p,1.); gl_Position=projectionMatrix*v; gl_PointSize=uPx*(1.5+2.5*aS.x)*13./max(-v.z,1.); vC=(side<0.?vec3(1.,.2,.08):vec3(.2,.5,1.))*${m > 0 ? '1.5' : '.4'}*smoothstep(0.,.1,y)*smoothstep(1.,.8,y); }`, {}));
    s.tick = (dt, t, q) => { gates.forEach((g) => { g.rotation.y = t * 0.35 + q * 5; }); slabs.forEach((b, i) => { b.hit = Math.max(0, b.hit - Math.abs(dt) * 0.5); const r = (i < 2 ? 1 : -1) * (0.22 + sm(0.05, 0.6, Math.abs(q)) * 1.3) + (1 - Math.pow(1 - sm(0, 1, 1 - b.hit), 1)) * (b.hit > 0 ? TAU : 0); b.m.forEach((g) => { g.rotation.y = r; }); }); };
  }

  /* ---------- 6. the turning corridor: projects ---------- */
  {
    const s = mk([[-0.6, 0, 0, 40, 0, 0, -40, 1.9], [0, 0, 0.3, 27, 0, -0.3, -10, 0], [0.6, 0, 0, -44, 0, 0, -120, -1.9]], 38); s.scene.background = C('#020203'); s.scene.fog = new T.Fog('#030304', 24, 150); s.scene.environmentIntensity = 0.35;
    const N = phone ? 44 : 64, W = 14.5, H = 9, gap = 3.4, bar = new Kit(), lit = new Kit(), m1 = pbr('#23262d', 0.85, 0.36), strip = new T.MeshBasicMaterial({ color: '#ffffff' });
    for (const y of [-1, 1]) { bar.box(m1, W * 2 + 1.4, 0.7, 1.5, 0, y * (H + 0.35), 0).box(m1, W * 2, 0.16, 2.6, 0, y * (H + 0.86), 0); lit.box(strip, W * 1.5, 0.05, 0.09, 0, y * (H - 0.03), 0.5); }
    for (const x of [-1, 1]) { bar.box(m1, 0.7, H * 2, 1.5, x * (W + 0.35), 0, 0).box(m1, 0.16, H * 2, 2.6, x * (W + 0.86), 0, 0); lit.box(strip, 0.05, H * 1.4, 0.09, x * (W - 0.03), 0, 0.5); for (const y of [-1, 1]) bar.box(MAT.steel, 0.34, 0.34, 1.7, x * (W - 0.1), y * (H - 0.1), 0); }
    const inst = (k, m) => { const q = new T.InstancedMesh(T.mergeGeometries([...k.b.values()].flat()), m, N); q.frustumCulled = false; s.scene.add(q); return q; }, a = inst(bar, m1), b = inst(lit, strip), warm = C('#ffb36b'), cold = C('#8fb6ff');
    for (let i = 0; i < N; i++) b.setColorAt(i, warm);
    const screens = opts.projects.map((p, i) => {
      const w = i ? 7.4 : 11.4, h = w / 1.6, g = new T.Group(), k = new Kit(); k.rbox(MAT.dark, w + 0.5, h + 0.5, 0.4, 0.1, 0, 0, -0.24).box(MAT.steel, w + 0.12, 0.05, 0.06, 0, h / 2 + 0.05, 0.02).box(MAT.steel, w + 0.12, 0.05, 0.06, 0, -h / 2 - 0.05, 0.02); g.add(k.group());
      const tex = new T.Texture(), im = new Image(); tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 8; im.onload = () => { tex.image = im; tex.needsUpdate = true; }; im.src = A.screens[p.img];
      const f = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map: tex, color: hdr('#ffffff', i ? 1.15 : 0.62), fog: false })); g.add(f); s.scene.add(g);
      const o = { g, x: [0, -4.3, 4.3][i], y: [2.9, -3.95, -3.95][i], z: [-3, 0.5, 0.5][i], ry: [0, 0.2, -0.2][i], h: 0, over: false }; picks.push({ s: 6, obj: g, project: i, fn: () => window.open(p.url, '_blank', 'noopener') }); return o;
    });
    s.screens = screens;
    const l = new T.PointLight('#ffd9b0', 170, 70, 1.6), l2 = new T.PointLight('#86aaff', 170, 70, 1.6); l.position.set(3, 7, 13); l2.position.set(9, -4, 4); s.scene.add(l, l2);
    s.scene.add(motes(phone ? 150 : 420, `void main(){ vec3 p=vec3((aS.x-.5)*26.,(aS.y-.5)*16.,24.-mod(aS.z*140.+uT*1.6,140.)); vec4 m=viewMatrix*vec4(p,1.); gl_Position=projectionMatrix*m; gl_PointSize=uPx*(1.+2.*aS.w)*22./max(-m.z,1.); vC=vec3(1.,.82,.6)*.3*smoothstep(1.,6.,-m.z); }`, {}));
    const as = astronaut(); s.scene.add(as);
    s.tick = (dt, t, q) => {
      for (let i = 0; i < N; i++) { const z = 1 - i * gap, tw = (i - 2) * 0.052 * (1 + Math.sin(t * 0.13) * 0.5) + t * 0.05 + q * 2.2; _m.makeRotationZ(tw).setPosition(0, 0, z); a.setMatrixAt(i, _m); b.setMatrixAt(i, _m); const f = i * 0.055 - t * 0.22, u = f - Math.floor(f), pulse = 0.55 + 3.4 * Math.pow(u, 14); b.setColorAt(i, _c.copy(i % 7 === 3 ? cold : warm).multiplyScalar(pulse * Math.exp(-i * 0.012))); }
      a.instanceMatrix.needsUpdate = b.instanceMatrix.needsUpdate = b.instanceColor.needsUpdate = true; const part = sm(0.04, 0.4, q) * 15 + sm(-0.05, -0.5, q) * 9;
      screens.forEach((o, i) => { o.h += ((o.over ? 1 : 0) - o.h) * Math.min(1, Math.abs(dt) * 8); o.g.position.set(o.x + (i === 1 ? -part : i === 2 ? part : 0), o.y + (i ? 0 : part) + Math.sin(t * 0.5 + i * 2) * 0.12, o.z + o.h * 1.3); o.g.rotation.set(Math.sin(t * 0.4 + i) * 0.02, o.ry * (1 - o.h) + Math.sin(t * 0.33 + i * 1.7) * 0.03, 0); });
      as.position.set(-8.3, 3.4 + Math.sin(t * 0.4) * 0.4, 1); as.rotation.set(0.3, 2.3 + Math.sin(t * 0.15) * 0.4, -0.5 + Math.sin(t * 0.2) * 0.3);
    };
  }

  /* ---------- 7. the hall: talks and community ---------- */
  {
    const s = mk([[-0.6, 0, 46, 34, 0, 4, -30, 0.5], [0, 0, 3.5, 13, 0, 5.6, -18, 0], [0.6, 0, 26, -26, 0, 46, -80, 0.7]], 42); s.scene.background = C('#020202'); s.scene.fog = new T.Fog('#050403', 26, 120); s.scene.environmentIntensity = 0.16;
    const RO = phone ? 20 : 28, seats = [], wave = { value: 999 }, tier = new Kit(), glow = new Kit(), stone = pbr('#2b2825', 0.1, 0.8), edge = new T.MeshBasicMaterial({ color: hdr('#ff9a45', 0.55) });
    const R = (r) => 17 + r * 2.15, Y = (r) => -1.2 + r * 0.92 + r * r * 0.012, A0 = 1.42;
    for (let r = 0; r < RO; r++) {
      const h = r ? Y(r) - Y(r - 1) : 1, seg = 72; tier.add(stone, new T.RingGeometry(R(r) - 1.1, R(r) + 1.06, seg, 1, Math.PI / 2 - A0, A0 * 2), 0, Y(r), 2, { rx: -Math.PI / 2 });
      tier.add(stone, new T.CylinderGeometry(R(r) - 1.1, R(r) - 1.1, h, seg, 1, true, Math.PI - A0, A0 * 2).scale(-1, 1, 1), 0, Y(r) - h / 2, 2);
      if (r % 4 === 0) glow.add(edge, new T.TorusGeometry(R(r) - 1.12, 0.025, 4, 90, A0 * 2).rotateZ(Math.PI / 2 - A0), 0, Y(r) - 0.06, 2, { rx: -Math.PI / 2 });
      const n = Math.floor(R(r) * A0 * 2 / (phone ? 2 : 1.42)); for (let i = 0; i < n; i++) { const a = -A0 + (i + 0.5) / n * A0 * 2; if (Math.abs(a) < 0.035 || Math.abs(Math.abs(a) - 0.72) < 0.03 || rnd() < 0.06) continue; seats.push([Math.sin(a) * R(r) + rr(-0.12, 0.12), Y(r), 2 - Math.cos(a) * R(r), a, rnd()]); }
    }
    stone.side = T.DoubleSide; s.scene.add(tier.group(), glow.group());
    const pk = new Kit(); pk.ball(MAT.dark, 0.21, 0, 1.36, 0).add(MAT.dark, new T.SphereGeometry(0.42, 12, 8), 0, 0.72, 0, { sy: 1.05, sz: 0.62 }).box(MAT.dark, 0.95, 0.9, 0.12, 0, 0.55, -0.36); const pg = T.mergeGeometries([...pk.b.values()].flat()), crowd = new T.InstancedMesh(pg, pbr('#8a7a6c', 0, 0.75), seats.length);
    const tones = ['#2c2724', '#3a322c', '#262932', '#4a4038', '#302a27', '#20232b']; seats.forEach(([x, y, z, a, k], i) => { crowd.setMatrixAt(i, _m.compose(_v.set(x, y, z), _q.setFromEuler(_e.set(0, -a, 0)), _s.setScalar(0.92 + k * 0.16))); crowd.setColorAt(i, _c.set(tones[i % 6])); }); crowd.frustumCulled = false; s.scene.add(crowd);
    // a light for every listener: click the hall and applause runs through it
    s.scene.add(motes(seats.length, `uniform float uW; attribute vec3 aP; void main(){ vec3 p=aP; float d=length(p.xz-vec2(0.,2.)); float w=exp(-pow((d-uW)*.32,2.)); p.y+=1.75+w*.8; vec4 m=viewMatrix*vec4(p,1.); gl_Position=projectionMatrix*m; float tw=pow(.5+.5*sin(uT*(.35+aS.x*.8)+aS.y*50.),10.); float on=step(.42,aS.z); gl_PointSize=uPx*(3.4+aS.w*3.4+w*8.)*34./max(-m.z,1.)+uPx*1.6; vC=mix(vec3(1.,.62,.3),vec3(.78,.88,1.),step(.8,aS.w))*(on*(.5+2.2*tw)+w*3.4); }`, { uW: wave }, { aP: new T.Float32BufferAttribute(seats.flatMap(([x, y, z]) => [x, y, z]), 3) }));
    // stage, lectern, speaker
    const k = new Kit(); k.cyl(pbr('#141210', 0.5, 0.32), 13.2, 13.6, 1.2, 96, 0, -0.6, 2).add(new T.MeshBasicMaterial({ color: hdr('#ffb067', 1.5) }), new T.TorusGeometry(13.1, 0.035, 5, 140), 0, 0.02, 2, { rx: Math.PI / 2 });
    k.rbox(MAT.dark, 1.7, 1.28, 0.75, 0.05, 0, 0.64, -1.15).rbox(MAT.steel, 1.95, 0.07, 1.05, 0.03, 0, 1.33, -1.08, { rx: 0.2 }).box(MAT.lamp, 1.3, 0.02, 0.03, 0, 0.12, -0.76); for (const x of [-0.28, 0.28]) k.beam(MAT.steel, V(x, 1.35, -1.3), V(x * 0.55, 1.95, -0.95), 0.014).ball(MAT.dark, 0.05, x * 0.55, 1.97, -0.93); s.scene.add(k.group());
    const as = astronaut(); as.rotation.y = Math.PI; as.scale.setScalar(0.92); s.scene.add(as);
    // tall slits of light behind the last row
    const sl = new Kit(), sm3 = new T.MeshBasicMaterial({ color: hdr('#ffc78c', 1.1), fog: false }), Rb = R(RO) + 5; for (let i = -9; i <= 9; i++) { const a = i * 0.148; sl.box(sm3, 0.22, 34 - Math.abs(i) * 1.6, 0.1, Math.sin(a) * Rb, Y(RO) + 13 - Math.abs(i) * 0.4, 2 - Math.cos(a) * Rb, { ry: -a }); } s.scene.add(sl.group());
    // spotlight beams
    const bm = (x, y, z, tx, tz, w, c, o) => { const a = V(x, y, z), b = V(tx, 0, tz), d = a.clone().sub(b), g = new T.CylinderGeometry(0.25, w, d.length(), 40, 1, true), m = new T.Mesh(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, uniforms: { uT: U.t, c: { value: hdr(c, o) } }, vertexShader: 'varying vec2 vU; varying vec3 vN,vV,vW; void main(){ vU=uv; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vN=normalize(mat3(modelMatrix)*normal); vV=normalize(cameraPosition-w.xyz); gl_Position=projectionMatrix*viewMatrix*w; }', fragmentShader: 'uniform vec3 c; uniform float uT; varying vec2 vU; varying vec3 vN,vV,vW;' + NOISE + 'void main(){ float e=pow(max(abs(dot(normalize(vN),normalize(vV))),.001),2.2); float n=.55+.9*fbm(vW*.35+vec3(0.,-uT*.08,uT*.05)); gl_FragColor=vec4(c*e*n*pow(clamp(vU.y,.001,1.),1.7)*smoothstep(0.,.25,vU.y),1.); }' })); m.position.copy(a).add(b).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(UP, d.normalize()); m.frustumCulled = false; s.scene.add(m); };
    bm(0, 30, -9, 0, 0, 2.6, '#ffd9ac', 0.34); bm(-20, 27, -20, -1, 1, 2.4, '#ffb877', 0.2); bm(20, 27, -20, 1, 1, 2.4, '#9fc0ff', 0.2);
    const top = new T.PointLight('#ffe0bb', 90, 40, 1.7); top.position.set(0, 9, -5); const front = new T.PointLight('#ff9d5c', 330, 80, 1.6); front.position.set(0, 7, -9); const rim = new T.DirectionalLight('#ffcf9c', 0.75); rim.position.set(0, 16, -30); s.scene.add(top, front, rim, new T.HemisphereLight('#5c6a85', '#1a100a', 0.35));
    s.scene.add(motes(phone ? 120 : 380, `void main(){ vec3 p=vec3((aS.x-.5)*26.,mod(aS.y*18.+uT*.12*(aS.w+.3),18.),9.-aS.z*30.); p.x+=sin(uT*.2+aS.w*20.)*.6; vec4 m=viewMatrix*vec4(p,1.); gl_Position=projectionMatrix*m; gl_PointSize=uPx*(1.+2.4*aS.w)*11./max(-m.z,1.); vC=vec3(1.,.8,.58)*.34*exp(-pow(p.x*.16,2.))*smoothstep(1.,5.,-m.z); }`, {}));
    s.click = () => { wave.value = 8; }; let next = 5;
    s.tick = (dt, t) => { wave.value += Math.abs(dt) * 17; next -= Math.abs(dt); if (next < 0) { next = 13; if (wave.value > 120) wave.value = 8; } as.position.set(Math.sin(t * 0.3) * 0.05, 0.02, 0.15); as.rotation.y = Math.PI + Math.sin(t * 0.23) * 0.16; };
  }

  /* ---------- 8. the ring station: certificates ---------- */
  const CERTS = opts.certs, plates = [], station = new T.Group(), ringG = new T.Group(), WR = 13.6;
  let spin = 0, spinV = 0.05, spinGoal = null, selected = -1; const tilt = { x: 0, y: 0, vx: 0, vy: 0 };
  {
    const s = mk([[-0.6, 36, 16, 74, 0, 0, 0, 0.3], [0, 0, 3, 64, 0, 0, 0, 0], [0.6, -8, 1, 7, -6, 0, -40, -0.5]]); s.scene.environmentIntensity = 0.42;
    s.scene.add(backdrop({}, SKY + 'void main(){ gl_FragColor=vec4(space(normalize(vD).zxy),1.); }'));
    const SUN = V(0.72, 0.42, 0.55).normalize(), pc = V(-86, -44, -230), pr = 78;
    const pl = new T.Mesh(new T.SphereGeometry(pr, 96, 64), new T.ShaderMaterial({ uniforms: { uT: U.t, L: { value: SUN }, A0: { value: V(0.36, 0.9, 0.24).normalize() }, pc: { value: pc }, pr: { value: pr } }, vertexShader: 'varying vec3 vN,vW; void main(){ vN=normal; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }', fragmentShader: 'uniform float uT,pr; uniform vec3 L,A0,pc; varying vec3 vN,vW;' + NOISE + `void main(){ vec3 n=normalize(vN); float la=dot(n,A0); float w=fbm(n*4.+vec3(uT*.01,0.,0.)); float b=fbm(vec3(la*13.+w*.7,1.,2.)),b2=n3(vec3(la*46.+w*2.,4.,1.)); vec3 c=mix(vec3(.55,.40,.27),vec3(.86,.74,.56),b); c=mix(c,vec3(.42,.27,.18),smoothstep(.55,.8,b2)*.5); float d=dot(n,L); float t=-dot(vW-pc,A0)/dot(L,A0); vec3 h=vW+L*t-pc; float r=length(h)/pr; float sh=t>0.?smoothstep(1.2,1.25,r)*smoothstep(2.25,2.2,r)*(.35+.6*n3(vec3(r*42.,1.,1.))):0.; vec3 V=normalize(cameraPosition-vW); float rim=pow(1.-max(dot(n,V),0.),3.); c*=smoothstep(-.12,.5,d)*(1.-sh*.85)*.4; c+=vec3(.9,.6,.35)*rim*smoothstep(-.1,.6,d)*.2; gl_FragColor=vec4(c,1.); }` })); pl.position.copy(pc); s.scene.add(pl);
    const rg = new T.Mesh(new T.RingGeometry(pr * 1.24, pr * 2.25, 200, 1), new T.ShaderMaterial({ transparent: true, side: T.DoubleSide, depthWrite: false, uniforms: { L: { value: SUN }, pc: { value: pc }, pr: { value: pr } }, vertexShader: 'varying vec3 vW; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }', fragmentShader: 'uniform vec3 L,pc; uniform float pr; varying vec3 vW;' + NOISE + `void main(){ vec3 q=vW-pc; float r=length(q)/pr; float b=n3(vec3(r*42.,1.,1.))*.6+n3(vec3(r*190.,3.,1.))*.4; float a=smoothstep(.2,.7,b)*smoothstep(1.24,1.3,r)*smoothstep(2.25,2.15,r)*(1.-.85*smoothstep(.03,.015,abs(r-1.86))); float tc=dot(q,L); float sh=tc<0.&&length(q-L*tc)<pr?0.05:1.; vec3 V=normalize(vW-cameraPosition); gl_FragColor=vec4(mix(vec3(.62,.5,.37),vec3(.95,.88,.76),b)*sh*.34*(.8+.7*pow(max(dot(V,L),0.),6.)),a*.92); }` })); rg.quaternion.setFromUnitVectors(V(0, 0, 1), V(0.36, 0.9, 0.24).normalize()); rg.position.copy(pc); s.scene.add(rg);

    s.scene.add(station); station.rotation.set(-0.2, 0.42, 0.06); station.add(ringG); const k = new Kit(), W = MAT.white, G = MAT.grey, D = MAT.dark;
    for (const z of [-0.75, 0.75]) for (const r of [WR - 0.55, WR + 0.55]) k.add(G, new T.TorusGeometry(r, 0.09, 8, 160), 0, 0, z);
    for (let i = 0; i < 110; i++) { const a = i / 110 * TAU, b = (i + 1) / 110 * TAU, p = (t, r, z) => V(Math.cos(t) * r, Math.sin(t) * r, z); k.beam(G, p(a, WR - 0.55, -0.75), p(b, WR - 0.55, 0.75), 0.035).beam(G, p(a, WR + 0.55, 0.75), p(b, WR + 0.55, -0.75), 0.035).beam(G, p(a, WR - 0.55, -0.75), p(a, WR + 0.55, -0.75), 0.035); }
    const seg = (a, f) => { const kk = new Kit(); f(kk); kk.b.forEach((l, m) => l.forEach((g) => { g.rotateZ(a - Math.PI / 2); g.translate(Math.cos(a) * WR, Math.sin(a) * WR, 0); if (!k.b.has(m)) k.b.set(m, []); k.b.get(m).push(g); })); };
    for (let i = 0; i < 22; i++) { const a = (i + 0.5) / 22 * TAU, o = i % 2; seg(a, (q) => { q.rbox(o ? W : G, 2.5, 1.5, 2.1, 0.14, 0, 0, 0).box(D, 2.52, 0.1, 2.14, 0, 0.35, 0).box(D, 0.08, 1.54, 2.14, -0.7, 0, 0).box(D, 0.08, 1.54, 2.14, 0.7, 0, 0); for (let j = 0; j < 5; j++) if (rnd() > 0.25) q.box(rnd() > 0.3 ? MAT.lamp : MAT.cold, 0.24, 0.13, 0.03, -1 + j * 0.5, -0.12, 1.07); q.cyl(MAT.steel, 0.16, 0.16, 0.6, 12, 0.6, 0.95, 0).box(G, 0.7, 0.24, 0.9, -0.5, 0.85, 0.2); if (i % 5 === 0) q.beam(G, V(0, 0.8, 0), V(0, 2.4, 0), 0.03).box(MAT.red, 0.09, 0.09, 0.09, 0, 2.45, 0); }); }
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.4, p = (r, z) => V(Math.cos(a) * r, Math.sin(a) * r, z); k.beam(W, p(2, 0), p(WR - 0.9, 0), 0.34).beam(G, p(2, 0.7), p(WR - 0.9, 0.7), 0.07).beam(G, p(2, -0.7), p(WR - 0.9, -0.7), 0.07); for (let r = 3; r < WR - 1; r += 1.2) k.beam(G, p(r, 0.7), p(r + 0.6, -0.7), 0.035).box(D, 0.8, 0.8, 0.2, Math.cos(a) * r, Math.sin(a) * r, 0, { rz: a }); }
    const ring = k.group(true); ringG.add(ring);
    const h = new Kit(); h.cyl(W, 2, 2, 3.4, 40, 0, 0, 0, { rx: Math.PI / 2 }).cyl(D, 2.05, 2.05, 0.3, 40, 0, 0, 0.8, { rx: Math.PI / 2 }).cyl(G, 1.2, 1.9, 1.4, 32, 0, 0, 2.4, { rx: Math.PI / 2 }).cyl(MAT.steel, 0.8, 0.8, 1, 24, 0, 0, 3.5, { rx: Math.PI / 2 }).cyl(MAT.lamp, 0.5, 0.5, 0.05, 24, 0, 0, 4.02, { rx: Math.PI / 2 }).cyl(W, 1.3, 1.3, 7, 32, 0, 0, -5, { rx: Math.PI / 2 }).cyl(G, 1.6, 2.4, 2, 32, 0, 0, -9.4, { rx: Math.PI / 2 }); for (let i = 0; i < 10; i++) { const a = i / 10 * TAU; h.box(MAT.lamp, 0.3, 0.14, 0.1, Math.cos(a) * 1.65, Math.sin(a) * 1.65, 1.75); }
    const pvt = document.createElement('canvas'); pvt.width = 256; pvt.height = 128; { const x = pvt.getContext('2d'); x.fillStyle = '#101b3a'; x.fillRect(0, 0, 256, 128); x.strokeStyle = '#8b8f9c'; for (let i = 0; i <= 16; i++) { x.beginPath(); x.moveTo(i * 16, 0); x.lineTo(i * 16, 128); x.stroke(); } for (let i = 0; i <= 8; i++) { x.beginPath(); x.moveTo(0, i * 16); x.lineTo(256, i * 16); x.stroke(); } } const pvx = new T.CanvasTexture(pvt); pvx.colorSpace = T.SRGBColorSpace; const pv = pbr('#ffffff', 0.6, 0.25, { map: pvx, side: T.DoubleSide }); for (const sd of [-1, 1]) for (let i = 0; i < 3; i++) h.box(pv, 7, 3, 0.08, sd * (5.6 + i * 0), (i - 1) * 3.4, -7.4); h.beam(G, V(-9, 0, -7.4), V(9, 0, -7.4), 0.14); station.add(h.group(true));
    const sun = new T.DirectionalLight('#fff0dc', 3); sun.position.copy(SUN).multiplyScalar(60); sun.castShadow = true; sun.shadow.mapSize.set(phone ? 1024 : 2048, phone ? 1024 : 2048); Object.assign(sun.shadow.camera, { left: -20, right: 20, top: 20, bottom: -20, near: 10, far: 110 }); sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.03; const fill = new T.DirectionalLight('#d9a878', 0.7); fill.position.set(-30, -16, -30); const fr = new T.DirectionalLight('#9db7e8', 0.5); fr.position.set(-6, 4, 40); s.scene.add(sun, fill, fr);

    const Wd = 5.1, Hd = 4, faceG = new T.PlaneGeometry(Wd - 0.2, Hd - 0.2), bodyG = new T.RoundedBoxGeometry(Wd, Hd, 0.34, 3, 0.15), frame = pbr('#c3c8d0', 1, 0.3);
    CERTS.forEach((c, i) => {
      const g = new T.Group(); g.add(new T.Mesh(bodyG, frame)); const mkc = () => { const cv = document.createElement('canvas'); cv.width = 540; cv.height = 440; const x = cv.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 540, 440); const t = new T.CanvasTexture(cv); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return { x, t }; };
      const F = mkc(), B = mkc(), fm = new T.Mesh(faceG, new T.MeshBasicMaterial({ map: F.t, color: '#bdbdbd' })), bm = new T.Mesh(faceG, new T.MeshBasicMaterial({ map: B.t })); fm.position.z = 0.18; bm.position.z = -0.18; bm.rotation.y = Math.PI; g.add(fm, bm);
      const im = new Image(); im.onload = () => { const q = Math.min(480 / im.width, 380 / im.height), w = im.width * q, hh = im.height * q; F.x.imageSmoothingQuality = 'high'; F.x.drawImage(im, 270 - w / 2, 220 - hh / 2, w, hh); F.t.needsUpdate = true; }; im.src = A.certs[c.img];
      s.scene.add(g); plates.push({ g, B, k: 0, hover: 0, key: c.key }); picks.push({ s: 8, obj: g, cert: i, fn: () => opts.onCert && opts.onCert(selected === i ? -1 : i) });
    });
    const flash = motes(phone ? 200 : 480, `uniform float uF; uniform vec3 uO; void main(){ float a=aS.x*6.2832,z=aS.y*2.-1.,r=sqrt(1.-z*z); vec3 d=vec3(cos(a)*r,sin(a)*r,z); float e=1.-pow(1.-uF,3.); vec4 m=viewMatrix*vec4(uO+d*e*(6.+14.*aS.z),1.); gl_Position=projectionMatrix*m; gl_PointSize=uPx*(1.+3.*aS.w)*40./-m.z*1.4; vC=mix(vec3(1.,.6,.25),vec3(.6,.8,1.),step(.6,aS.w))*2.*(1.-uF); }`, { uF: { value: 1 }, uO: { value: V(0, 0, 0) } }); s.scene.add(flash); s.flash = flash;
    const pa = V(0, 0, 0), pb = V(0, 0, 0), qa = new T.Quaternion(), qb = new T.Quaternion();
    s.tick = (dt, t) => {
      const ad = Math.abs(dt), f = flash.material.uniforms.uF; f.value = Math.min(1, f.value + ad * 0.6);
      if (spinGoal !== null) { let d = (spinGoal - spin) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; spin += d * Math.min(1, ad * 3); if (Math.abs(d) < 0.01) spinGoal = null; } else { spinV += ((reduced || selected >= 0 ? 0 : 0.055) - spinV) * Math.min(1, ad * 0.9); spin += spinV * dt; }
      ringG.rotation.z = spin; tilt.vx *= 1 - Math.min(1, ad * 2.4); tilt.vy *= 1 - Math.min(1, ad * 2.4); tilt.y += tilt.vy * ad; tilt.x = (tilt.x + tilt.vx * ad) * (1 - Math.min(1, ad * 1.2)); station.updateMatrixWorld();
      plates.forEach((P, i) => {
        P.k += ((i === selected ? 1 : 0) - P.k) * (dt ? Math.min(1, ad * 4.5) : 1); P.hover += ((P.over ? 1 : 0) - P.hover) * Math.min(1, ad * 9);
        const a = spin + i / plates.length * TAU + Math.PI / 2; pa.set(Math.cos(a) * WR, Math.sin(a) * WR, 1.9).applyMatrix4(station.matrixWorld); qa.setFromEuler(_e.set(-0.08, 0.2, 0)); let sc = 1 + P.hover * 0.14;
        if (P.k > 0.002) { const e = sm(0, 1, P.k), sel = selected === i, d = (camera.aspect < 0.8 ? 17 : 19) * view.zoom; pb.set(0, 0, -d); camera.localToWorld(pb); qb.setFromEuler(_e.set(sel ? tilt.x : 0, (sel ? tilt.y : 0) + (1 - e) * TAU, 0)).premultiply(camera.quaternion); pa.lerp(pb, e); qa.slerp(qb, e); sc = lerp(sc, 1.25, e); }
        P.g.position.copy(pa); P.g.quaternion.copy(qa); P.g.scale.setScalar(sc);
      });
    };
  }
  function selectCert(i) { if (i === selected) return; selected = i; tilt.x = tilt.y = tilt.vx = tilt.vy = 0; if (i >= 0 && !reduced) { const u = S[8].flash.material.uniforms; u.uF.value = 0; plates[i].g.getWorldPosition(u.uO.value); } }

  /* ---------- 9. Earth at sunrise: contact ---------- */
  let mail = 0, mailDone = null, earthSpin = 0, earthV = 0; const tags = [];
  {
    const s = mk([[-0.6, -40, 30, 96, 0, 0, 0, -0.3], [0, 0, 5, 66, 0, 0.6, 0, 0], [0.6, 0, 5, 66, 0, 0.6, 0, 0]]), RE = 15.5, SUN = V(0.93, 0.2, -0.3).normalize();
    s.scene.add(backdrop({ L: { value: SUN } }, 'uniform vec3 L;' + SKY + 'void main(){ vec3 d=normalize(vD); float a=max(dot(d,L),0.); gl_FragColor=vec4(space(d.yzx)+vec3(1.,.8,.6)*pow(a,40.)*.3,1.); }'));
    const cv = document.createElement('canvas'), CW = phone ? 2048 : 4096; cv.width = CW; cv.height = CW / 2; const x = cv.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, CW, CW / 2); const px = (lo) => (lo / 10 + 180) / 360 * CW, py = (la) => (90 - la / 10) / 180 * CW / 2;
    x.fillStyle = '#f00'; A.land.forEach((r) => { x.beginPath(); for (let i = 0; i < r.length; i += 2) x[i ? 'lineTo' : 'moveTo'](px(r[i]), py(r[i + 1])); x.closePath(); x.fill(); });
    // city lights go into the green channel
    x.globalCompositeOperation = 'lighter'; const CT = [139.7, 35.7, 9, 135.5, 34.7, 7, 136.9, 35.1, 5, 130.4, 33.6, 4, 130.9, 33.9, 3, 141.3, 43, 3, 140.9, 38.3, 3, 132.4, 34.4, 3, 127, 37.5, 8, 129, 35.2, 5, 126.9, 35.2, 3, 106.9, 47.9, 3, 116.4, 39.9, 8, 117.2, 39.1, 6, 121.5, 31.2, 9, 120.2, 30.3, 6, 118.8, 32, 6, 114.3, 30.6, 6, 113.3, 23.1, 8, 114.1, 22.5, 7, 104.1, 30.7, 6, 106.5, 29.5, 6, 108.9, 34.3, 5, 123.4, 41.8, 5, 126.6, 45.8, 4, 121.6, 38.9, 4, 120.4, 36.1, 5, 121.5, 25, 6, 120.3, 22.6, 4, 121, 14.6, 7, 106.7, 10.8, 6, 105.8, 21, 5, 100.5, 13.7, 7, 103.8, 1.3, 6, 101.7, 3.1, 5, 106.8, -6.2, 8, 112.7, -7.3, 5, 77.2, 28.6, 8, 72.9, 19.1, 7, 88.4, 22.6, 7, 90.4, 23.8, 7, 80.3, 13.1, 6, 77.6, 13, 6, 131.9, 43.1, 3, 135.1, 48.5, 2, 104.3, 52.3, 2, 82.9, 55, 3, 37.6, 55.8, 7, 76.9, 43.2, 3, 69.2, 41.3, 4, 87.6, 43.8, 3, 111.7, 40.8, 3, 151.2, -33.9, 5, 145, -37.8, 5, 115.9, -32, 3, 153, -27.5, 4];
    const lamp = (lo, la, r, k) => { const X = px(lo * 10), Y = py(la * 10), q = r * CW / 4096, g = x.createRadialGradient(X, Y, 0, X, Y, q); g.addColorStop(0, `rgba(0,255,0,${k})`); g.addColorStop(1, 'rgba(0,255,0,0)'); x.fillStyle = g; x.fillRect(X - q, Y - q, q * 2, q * 2); };
    for (let i = 0; i < CT.length; i += 3) { lamp(CT[i], CT[i + 1], CT[i + 2] * 1.5, 0.75); for (let k = 0; k < CT[i + 2] * 34; k++) { const a = rnd() * TAU, d = Math.pow(rnd(), 1.5) * CT[i + 2] * 0.62; lamp(CT[i] + Math.cos(a) * d * 1.2, CT[i + 1] + Math.sin(a) * d, rr(1.4, 3.2), rr(0.15, 0.6)); } }
    const tex = new T.CanvasTexture(cv); tex.anisotropy = 8; tex.wrapS = T.RepeatWrapping;
    const earth = new T.Group(), lo0 = 126, base = -lo0 * Math.PI / 180; s.scene.add(earth);
    const at = (la, lo, r = RE) => { const a = la * Math.PI / 180, b = lo * Math.PI / 180; return V(Math.cos(a) * Math.sin(b) * r, Math.sin(a) * r, Math.cos(a) * Math.cos(b) * r); };
    const LO = { value: V(0, 0, 0) }, eg = new T.SphereGeometry(RE, 128, 96), ball = new T.Mesh(eg, new T.ShaderMaterial({ uniforms: { uT: U.t, L: { value: SUN }, tL: { value: tex } }, vertexShader: 'varying vec3 vO,vN,vW; void main(){ vO=normalize(position); vN=normalize(mat3(modelMatrix)*position); vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
      fragmentShader: 'uniform float uT; uniform vec3 L; uniform sampler2D tL; varying vec3 vO,vN,vW;' + NOISE + `void main(){ vec3 o=normalize(vO),n=normalize(vN),V=normalize(cameraPosition-vW); vec2 uv=vec2(atan(o.x,o.z)/6.2831853+.5,asin(o.y)/3.14159265+.5); vec2 dx=dFdx(uv),dy=dFdy(uv); if(abs(dx.x)>.5)dx.x-=sign(dx.x); if(abs(dy.x)>.5)dy.x-=sign(dy.x); vec4 m=textureGrad(tL,uv,dx,dy); float land=smoothstep(.35,.65,m.r); float d=dot(n,L),la=abs(o.y);
        float f=fbm(o*9.),f2=fbm(o*26.+f); vec3 g=mix(vec3(.10,.15,.05),vec3(.36,.29,.17),smoothstep(.36,.62,f+.16*smoothstep(.75,.45,la))); g=mix(g,vec3(.17,.16,.11),f2*.6); g=mix(g,vec3(.85,.88,.92),smoothstep(.86,.95,la+f2*.12)); g*=.65+.7*f2; vec3 sea=vec3(.012,.04,.095); vec3 c=mix(sea,g,land); float day=smoothstep(-.06,.34,d); vec3 h=normalize(L+V); vec3 lit=c*max(d,0.)*2.1; lit+=vec3(1.,.8,.55)*pow(max(dot(n,h),0.),90.)*1.6*(1.-land)*day;
        float cl=smoothstep(.5,.78,fbm(o*5.+vec3(uT*.006,0.,2.)+fbm(o*3.)*1.3)+.12*f2); lit=mix(lit,vec3(1.)*max(d+.05,0.)*1.5*mix(vec3(1.),vec3(1.,.62,.38),smoothstep(.35,0.,d)),cl*.85); float night=1.-smoothstep(-.12,.12,d); float grain=.5+.9*n3(o*340.); lit+=vec3(1.,.62,.26)*pow(m.g,1.3)*land*night*grain*1.5*(1.-cl*.6); lit+=vec3(.02,.034,.062)*night*(.5+land*(.7+f2*1.6))+cl*night*vec3(.018,.024,.04);
        float rim=pow(1.-max(dot(n,V),0.),3.2); lit+=mix(vec3(1.,.42,.16),vec3(.28,.56,1.),smoothstep(-.05,.35,d))*rim*smoothstep(-.28,.25,d)*1.3+vec3(.05,.12,.28)*rim*.35; gl_FragColor=vec4(lit,1.); }` })); earth.add(ball);
    s.scene.add(new T.Mesh(new T.SphereGeometry(RE * 1.055, 96, 64), new T.ShaderMaterial({ side: T.BackSide, transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { L: { value: SUN } }, vertexShader: 'varying vec3 vN,vW; void main(){ vN=normalize(position); vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }', fragmentShader: 'uniform vec3 L; varying vec3 vN,vW; void main(){ vec3 V=normalize(cameraPosition-vW); float a=pow(clamp(-dot(vN,V)*3.05,0.,1.),2.6); float d=dot(vN,L); vec3 c=mix(vec3(1.,.4,.14),vec3(.3,.6,1.),smoothstep(.0,.45,d)); gl_FragColor=vec4(c*a*(.05+smoothstep(-.3,.3,d)*1.5),1.); }' })));
    // sun on the limb
    const sp = new T.Mesh(new T.PlaneGeometry(26, 26), new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, vertexShader: 'varying vec2 vU; void main(){ vU=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec2 vU; void main(){ float r=length(vU); gl_FragColor=vec4(vec3(1.,.86,.66)*(exp(-r*r*900.)*60.+exp(-r*9.)*1.3)*smoothstep(1.,.6,r),1.); }' })); sp.position.set(17.2, 7.8, -12); s.scene.add(sp);
    // his route: Mongolia, Kitakyushu, Tokyo
    const PL = [['place_mn', 47.9, 106.9], ['place_kq', 33.9, 130.9], ['place_tk', 35.7, 139.7]], flow = (a, b, h) => { const p = at(...a), q = at(...b), m = p.clone().add(q).normalize().multiplyScalar(RE * h); return new T.QuadraticBezierCurve3(p, m, q); };
    const am = new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { uT: U.t }, vertexShader: 'varying vec2 vU; void main(){ vU=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'uniform float uT; varying vec2 vU; void main(){ float f=fract(vU.x-uT*.28); gl_FragColor=vec4(vec3(1.,.62,.28)*(.5+5.*pow(f,9.)),1.); }' });
    earth.add(new T.Mesh(new T.TubeGeometry(flow([47.9, 106.9], [33.9, 130.9], 1.2), 60, 0.045, 6), am), new T.Mesh(new T.TubeGeometry(flow([33.9, 130.9], [35.7, 139.7], 1.07), 40, 0.045, 6), am));
    const pin = new T.MeshBasicMaterial({ color: hdr('#ffb25c', 4) }), rings = []; PL.forEach(([key, la, lo], i) => { const p = at(la, lo, RE * 1.004), d = new T.Mesh(new T.SphereGeometry(0.13, 16, 12), pin); d.position.copy(p); const r = new T.Mesh(new T.RingGeometry(0.86, 1, 48), new T.MeshBasicMaterial({ color: hdr('#ffb25c', 1.6), transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending })); r.position.copy(p).multiplyScalar(1.002); r.quaternion.setFromUnitVectors(V(0, 0, 1), p.clone().normalize()); rings.push(r); earth.add(d, r);
      const cc = document.createElement('canvas'); cc.width = 512; cc.height = 96; const tt = new T.CanvasTexture(cc); tt.colorSpace = T.SRGBColorSpace; const sq = new T.Sprite(new T.SpriteMaterial({ map: tt, transparent: true, depthTest: false, depthWrite: false })); sq.center.set(i === 2 ? 0 : i === 1 ? 0.5 : 1, i === 1 ? 1.35 : -0.25); sq.scale.set(5.9, 1.1, 1); sq.position.copy(p).multiplyScalar(1.01); earth.add(sq); tags.push({ key, x: cc.getContext('2d'), tt, al: i === 2 ? 'left' : i === 1 ? 'center' : 'right' }); });
    // relay satellite
    const k = new Kit(); k.rbox(MAT.gold, 1.5, 1.5, 2, 0.12, 0, 0, 0).box(MAT.dark, 1.54, 0.12, 2.04, 0, 0.3, 0).beam(MAT.grey, V(-5.6, 0, 0), V(5.6, 0, 0), 0.05); const dish = []; for (let i = 0; i <= 14; i++) { const r = i / 14 * 1.7; dish.push(new T.Vector2(r, r * r * 0.26)); } k.add(pbr('#e4e6ea', 0.3, 0.4, { side: T.DoubleSide }), new T.LatheGeometry(dish, 40), 0, 1.1, 0).beam(MAT.steel, V(0, 0.7, 0), V(0, 2.3, 0), 0.04).ball(MAT.lamp, 0.1, 0, 2.35, 0); const spv = pbr('#1b2c5e', 0.7, 0.25); for (const q of [-1, 1]) for (let i = 0; i < 2; i++) { k.box(spv, 2, 1.9, 0.05, q * (2.2 + i * 2.15), 0, 0); for (let j = 0; j < 4; j++) k.box(MAT.steel, 0.025, 1.9, 0.07, q * (1.5 + i * 2.15 + j * 0.47), 0, 0); }
    const sat = k.group(); sat.scale.setScalar(0.62); s.scene.add(sat); const sl = new T.DirectionalLight('#ffe2c0', 4); sl.position.copy(SUN).multiplyScalar(50); const ft = new T.DirectionalLight('#7fa6e8', 0.9); ft.position.set(-10, 6, 40); s.scene.add(sl, ft);
    const beam = new T.Mesh(new T.SphereGeometry(0.28, 16, 12), new T.MeshBasicMaterial({ color: hdr('#fff0d8', 9) })); beam.visible = false; s.scene.add(beam); const tail = motes(90, `uniform vec3 uA,uB,uM; uniform float uK; void main(){ float u=clamp(uK-aS.x*.22,0.,1.); vec3 p=mix(mix(uA,uM,u),mix(uM,uB,u),u)+(aS.yzw-.5)*.35*aS.x; vec4 m=viewMatrix*vec4(p,1.); gl_Position=projectionMatrix*m; gl_PointSize=uPx*(1.-aS.x)*300./-m.z*step(.001,uK)*step(uK,.999); vC=vec3(1.,.7,.4)*2.*(1.-aS.x); }`, { uA: { value: V(0, 0, 0) }, uB: { value: V(0, 0, 0) }, uM: { value: V(0, 0, 0) }, uK: { value: 0 } }); s.scene.add(tail);
    const tk = V(0, 0, 0); let ping = 0;
    s.tick = (dt, t) => {
      const ad = Math.abs(dt); earthV *= 1 - Math.min(1, ad * 1.6); earthSpin += earthV * ad; if (!earthDrag) earthSpin *= 1 - Math.min(1, ad * 0.25); earth.rotation.set(0.42, base + earthSpin + Math.sin(t * 0.07) * 0.07, 0, 'XYZ'); earth.updateMatrixWorld();
      sat.position.set(-3.4 + Math.sin(t * 0.13) * 0.8, 10.6 + Math.sin(t * 0.2) * 0.3, 17); sat.rotation.set(2.3, 0.5 + Math.sin(t * 0.1) * 0.2, 0.5); ping = Math.max(0, ping - ad * 0.6);
      rings.forEach((r, i) => { const f = (t * 0.35 + i / 3) % 1, g = f < 0 ? f + 1 : f; r.scale.setScalar(0.2 + g * (i === 2 ? 0.9 + ping * 5 : 0.8)); r.material.opacity = (1 - g) * (i === 2 && ping ? 1 : 0.8); });
      const u = tail.material.uniforms; if (mail > 0) { mail = Math.max(0, mail - ad / 1.35); const e = sm(0, 1, 1 - mail); tk.copy(at(35.7, 139.7)).applyMatrix4(earth.matrixWorld); u.uA.value.copy(sat.position); u.uB.value.copy(tk); u.uM.value.copy(sat.position).add(tk).multiplyScalar(0.62); u.uK.value = e; const a = u.uA.value, m = u.uM.value; beam.visible = true; beam.position.set(lerp(lerp(a.x, m.x, e), lerp(m.x, tk.x, e), e), lerp(lerp(a.y, m.y, e), lerp(m.y, tk.y, e), e), lerp(lerp(a.z, m.z, e), lerp(m.z, tk.z, e), e)); if (!mail) { beam.visible = false; ping = 1; u.uK.value = 0; if (mailDone) { mailDone(); mailDone = null; } } }
    };
  }

  /* =====================================================
     TEXT THAT CHANGES WITH THE LANGUAGE
     ===================================================== */
  function drawSlab(s, text) {
    const c = s.cv, g = c.getContext('2d'), W = c.width, H = c.height; g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#000'; g.fillRect(0, 0, W, H); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    if (/[\u3040-\u30ff\u3400-\u9fff]/.test(text)) { const runs = text.match(/[A-Za-z]+|./g), n = runs.length, st = Math.min((H * 0.84) / n, W * 0.72); runs.forEach((r, i) => { const y = H / 2 + (i - (n - 1) / 2) * st, fs = Math.min(st * 0.84, W * 0.56); g.font = `600 ${fs}px ${FONT}`; const w = g.measureText(r).width; if (w > W * 0.72) g.font = `600 ${fs * W * 0.72 / w}px ${FONT}`; if (r === 'ー') { g.save(); g.translate(W / 2, y); g.rotate(Math.PI / 2); g.fillText(r, 0, 0); g.restore(); } else g.fillText(r, W / 2, y); }); }
    else { g.translate(W / 2, H / 2); g.rotate(Math.PI / 2); const max = H * 0.86, ws = text.split(' '); let ln = [text], fs = W * 0.4; g.font = `600 ${fs}px ${FONT}`; if (g.measureText(text).width > max && ws.length > 1) { let b = 1, bd = 1e9; for (let i = 1; i < ws.length; i++) { const d = Math.abs(ws.slice(0, i).join(' ').length - ws.slice(i).join(' ').length); if (d < bd) { bd = d; b = i; } } ln = [ws.slice(0, b).join(' '), ws.slice(b).join(' ')]; } const mw = Math.max(...ln.map((l) => g.measureText(l).width)); if (mw > max) { fs *= max / mw; g.font = `600 ${fs}px ${FONT}`; } ln.forEach((l, i) => g.fillText(l, 0, (i - (ln.length - 1) / 2) * fs * 1.16)); }
    s.tex.needsUpdate = true;
  }
  function setText(t) {
    slabs.forEach((s) => drawSlab(s, t(s.key)));
    plates.forEach((P) => { const x = P.B.x, words = t(P.key); x.fillStyle = '#0b0d12'; x.fillRect(0, 0, 540, 440); x.fillStyle = '#f4efe6'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `600 44px ${FONT}`; const tok = /\s/.test(words) ? words.split(' ') : [words], lines = []; let l = ''; tok.forEach((w) => { const n = l ? l + ' ' + w : w; if (x.measureText(n).width > 450 && l) { lines.push(l); l = w; } else l = n; }); lines.push(l); lines.forEach((q, i) => x.fillText(q, 270, 220 + (i - (lines.length - 1) / 2) * 60, 480)); P.B.t.needsUpdate = true; });
    tags.forEach((g) => { const x = g.x; x.clearRect(0, 0, 512, 96); x.font = `600 40px ${FONT}`; x.textAlign = g.al; x.textBaseline = 'middle'; x.shadowColor = '#000'; x.shadowBlur = 14; x.fillStyle = '#fff'; const X = g.al === 'left' ? 34 : g.al === 'center' ? 256 : 478; x.fillText(t(g.key), X, 48); x.fillText(t(g.key), X, 48); g.tt.needsUpdate = true; });
  }

  /* =====================================================
     FILM PASS: bloom, lens streaks, grain, lens-bubble cut
     ===================================================== */
  const rts = { w: 1, h: 1 }, HF = { type: T.HalfFloatType, minFilter: T.LinearFilter, magFilter: T.LinearFilter, depthBuffer: false };
  const quadS = new T.Scene(), quadC = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), quad = new T.Mesh(tri, null); quad.frustumCulled = false; quadS.add(quad);
  const fx = (uniforms, frag, add) => new T.ShaderMaterial({ uniforms, depthTest: false, depthWrite: false, blending: add ? T.AdditiveBlending : T.NoBlending, transparent: !!add, vertexShader: 'varying vec2 vU; void main(){ vU=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: 'varying vec2 vU;' + frag });
  const tx = () => ({ value: null }), v2 = () => ({ value: new T.Vector2() });
  const mDown = fx({ t: tx(), px: v2(), first: { value: 0 } }, `uniform sampler2D t; uniform vec2 px; uniform float first; vec3 s(float x,float y){ return min(texture2D(t,vU+vec2(x,y)*px).rgb,vec3(40.)); }
    void main(){ vec3 c=(s(-1.,-1.)+s(1.,-1.)+s(-1.,1.)+s(1.,1.))*.125+s(0.,0.)*.125+(s(-2.,-2.)+s(2.,-2.)+s(-2.,2.)+s(2.,2.))*.03125+(s(0.,-2.)+s(0.,2.)+s(-2.,0.)+s(2.,0.))*.0625; if(first>.5){ float l=max(c.r,max(c.g,c.b)); c*=smoothstep(.55,1.7,l); } gl_FragColor=vec4(c,1.); }`);
  const mUp = fx({ t: tx(), px: v2(), k: { value: 1 } }, `uniform sampler2D t; uniform vec2 px; uniform float k; vec3 s(float x,float y){ return texture2D(t,vU+vec2(x,y)*px).rgb; }
    void main(){ gl_FragColor=vec4((s(0.,0.)*4.+(s(-1.,0.)+s(1.,0.)+s(0.,-1.)+s(0.,1.))*2.+s(-1.,-1.)+s(1.,-1.)+s(-1.,1.)+s(1.,1.))/16.*k,1.); }`, true);
  const mStreak = fx({ t: tx(), dx: { value: 0.01 } }, `uniform sampler2D t; uniform float dx; void main(){ vec3 c=vec3(0.); float w=0.; for(int i=-7;i<=7;i++){ float g=exp(-float(i*i)*.045); c+=texture2D(t,vU+vec2(float(i)*dx,0.)).rgb*g; w+=g; } gl_FragColor=vec4(c/w,1.); }`);
  const mMix = fx({ a: tx(), b: tx(), w: { value: 0 }, asp: { value: 1 }, c: v2() }, `uniform sampler2D a,b; uniform float w,asp; uniform vec2 c; void main(){ vec2 d=(vU-c)*vec2(asp,1.); float r=length(d),R=w*w*1.9*max(asp,1.)+.0001; vec2 n=d/max(r,1e-4)/vec2(asp,1.); float x=r/R; vec3 o;
    if(x<1.){ float z=pow(x,7.); vec2 u=c+(vU-c)*(1.-.55*(1.-w)*(1.-z))-n*z*.32*(1.-w); o=texture2D(b,clamp(u,.002,.998)).rgb; o+=vec3(1.,.72,.45)*pow(x,40.)*1.1*(1.-w); }
    else { float k=(1.-smoothstep(0.,1.,(r-R)/.55)); vec2 u=vU-n*k*k*.2*(1.-w*.5); o=texture2D(a,clamp(u,.002,.998)).rgb; o+=vec3(1.,.66,.36)*exp(-(r-R)*38.)*.8*smoothstep(0.,.12,w); } gl_FragColor=vec4(o,1.); }`);
  const mFin = fx({ t: tx(), bl: tx(), st: tx(), uT: { value: 0 }, asp: { value: 1 }, spd: { value: 0 }, inv: U.inv, ex: { value: 1 } }, `uniform sampler2D t,bl,st; uniform float uT,asp,spd,inv,ex; float h(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
    vec3 aces(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
    void main(){ vec2 d=vU-.5; float r2=dot(d,d); vec2 o=d*r2*(.005+.05*spd); vec3 c=vec3(texture2D(t,vU+o).r,texture2D(t,vU).g,texture2D(t,vU-o).b);
      if(spd>.02){ vec3 m=vec3(0.); for(int i=1;i<=6;i++) m+=texture2D(t,vU-d*float(i)*.014*spd).rgb; c=mix(c,m/6.,clamp(spd*1.4*smoothstep(.0,.35,r2),0.,.8)); }
      c+=texture2D(bl,vU).rgb*.5+texture2D(st,vU).rgb*vec3(.5,.7,1.15)*.32; c*=ex; float l=dot(c,vec3(.3,.59,.11)); vec3 cool=mix(vec3(l),c,.45)*vec3(.62,.86,1.32); c=mix(c,cool,clamp(-inv,0.,1.)*.75); c*=mix(vec3(1.),vec3(1.09,.98,.9),clamp(inv,0.,1.)*.6);
      c*=1.-.62*smoothstep(.12,.62,r2); c=aces(c*.92); c=mix(vec3(dot(c,vec3(.3,.59,.11))),c,1.04); c=pow(c,vec3(1./2.2)); c+=(h(gl_FragCoord.xy+fract(uT*7.13)*431.)-.5)*.03; gl_FragColor=vec4(c,1.); }`);
  let rtA, rtB, rtM, chain = [], stA, stB;
  function run(mat, target) { quad.material = mat; renderer.setRenderTarget(target); renderer.render(quadS, quadC); }
  function buildTargets() {
    [rtA, rtB, rtM, stA, stB, bhRT, ...chain].forEach((r) => r && r.dispose()); const w = rts.w, h = rts.h, sa = quality > 0 && !phone ? 4 : phone && quality > 0 ? 2 : 0;
    rtA = new T.WebGLRenderTarget(w, h, { ...HF, depthBuffer: true, samples: sa }); rtB = new T.WebGLRenderTarget(w, h, { ...HF, depthBuffer: true, samples: sa }); rtM = new T.WebGLRenderTarget(w, h, HF); const bs = [0.45, 0.6, 0.72][quality]; bhRT = new T.WebGLRenderTarget(Math.ceil(w * bs), Math.ceil(h * bs), HF);
    chain = []; let a = w, b = h; for (let i = 0; i < 6; i++) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); chain.push(new T.WebGLRenderTarget(a, b, HF)); } const s = chain[2]; stA = new T.WebGLRenderTarget(s.width, s.height, HF); stB = new T.WebGLRenderTarget(s.width, s.height, HF);
  }

  /* =====================================================
     POINTER
     ===================================================== */
  const ray = new T.Raycaster(), ptr = new T.Vector2(), look = { x: 0, y: 0, tx: 0, ty: 0 }, view = { zoom: 1 };
  let P = 0, down = null, hoverCert = -1, earthDrag = false, orbit = 0, orbitV = 0;
  const near = (i) => Math.abs(P - i) < 0.4;
  function hitAt(ev) { ptr.set(ev.clientX / innerWidth * 2 - 1, -(ev.clientY / innerHeight) * 2 + 1); ray.setFromCamera(ptr, camera); let best = null; for (const k of picks) { if (!near(k.s)) continue; const h = ray.intersectObject(k.obj, true)[0]; if (h && (!best || h.distance < best.h.distance)) best = { h, k }; } return best; }
  canvas.addEventListener('pointerdown', (e) => { down = { lx: e.clientX, ly: e.clientY, moved: 0, t: performance.now() }; earthDrag = near(9); });
  let lastHover = 0;
  addEventListener('pointermove', (e) => {
    look.tx = e.clientX / innerWidth * 2 - 1; look.ty = e.clientY / innerHeight * 2 - 1;
    if (down) { const dx = e.clientX - down.lx, dy = e.clientY - down.ly; down.lx = e.clientX; down.ly = e.clientY; down.moved += Math.abs(dx) + Math.abs(dy);
      if (near(8)) { if (selected >= 0) { tilt.y += dx * 0.011; tilt.x = clamp(tilt.x + dy * 0.008, -0.9, 0.9); tilt.vy = dx * 0.35; tilt.vx = dy * 0.2; } else { const sd = e.clientY / innerHeight > 0.5 ? 1 : -1; spin += dx * 0.004 * sd; spinV = dx * 0.11 * sd; spinGoal = null; } }
      else if (near(9)) { earthSpin = clamp(earthSpin + dx * 0.004, -1.4, 1.4); earthV = dx * 0.08; } else orbitV += dx * 0.0011; return; }
    if (e.pointerType === 'touch') return; const n = performance.now(); if (n - lastHover < 70) return; lastHover = n; if (e.target !== canvas) { canvas.style.cursor = ''; return; }
    const h = hitAt(e), c = h && h.k.cert !== undefined ? h.k.cert : -1; canvas.style.cursor = h ? 'pointer' : 'grab'; S[6].screens.forEach((o, i) => { o.over = !!h && h.k.project === i; }); if (c !== hoverCert) { hoverCert = c; plates.forEach((q, i) => { q.over = i === c; }); }
  }, { passive: true });
  addEventListener('pointerup', (e) => { if (down && down.moved < 9 && performance.now() - down.t < 600 && e.target === canvas) { const h = hitAt(e); if (h) h.k.fn(h.h); else { if (selected >= 0 && opts.onCert) opts.onCert(-1); const s = S[clamp(Math.round(P), 0, 9)]; if (s.click) s.click(ray); } } down = null; earthDrag = false; });
  addEventListener('pointercancel', () => { down = null; earthDrag = false; });

  /* =====================================================
     FRAME
     ===================================================== */
  const cp = V(0, 0, 0), ct = V(0, 0, 0), off = V(0, 0, 0); let W = 1, H = 1, time = 0, lastP = null, spd = 0, bank = 0;
  function resize() {
    W = innerWidth; H = canvas.clientHeight || innerHeight; renderer.setPixelRatio(1); const d = Math.min(dpr, 2200 / W * (phone ? 0.8 : 1)); rts.w = Math.max(2, Math.round(W * d)); rts.h = Math.max(2, Math.round(H * d)); renderer.setSize(rts.w, rts.h, false); PX.value = rts.h / 900; buildTargets();
  }
  function keyAt(K, q) { // smooth curve through three key frames
    const i = q < K[1][0] ? 0 : 1, a = K[i], b = K[i + 1], d = b[0] - a[0], t = clamp((q - a[0]) / d, 0, 1), t2 = t * t, t3 = t2 * t, out = [];
    for (let c = 1; c < 8; c++) { const m = (K[2][c] - K[0][c]) / (K[2][0] - K[0][0]) * d * 0.55, m0 = i ? m : (b[c] - a[c]) * 1.2, m1 = i ? (b[c] - a[c]) * 1.7 : m; out.push((2 * t3 - 3 * t2 + 1) * a[c] + (t3 - 2 * t2 + t) * m0 + (-2 * t3 + 3 * t2) * b[c] + (t3 - t2) * m1); } return out;
  }
  function shoot(i, q, target, dt, side, lift, zoom, main) {
    const s = S[i], k = keyAt(s.keys, q); cp.set(k[0], k[1], k[2]); ct.set(k[3], k[4], k[5]); const narrow = camera.aspect < 0.8, calm = 1 - sm(0.1, 0.5, Math.abs(q));
    off.copy(cp).sub(ct).multiplyScalar(1 + (zoom * (narrow ? 1.12 : 1) - 1) * calm); if (!reduced) { const a = orbit * (i === 9 || i === 8 ? 0 : 1) * calm + look.x * 0.05; off.applyAxisAngle(UP, i === 7 || i === 5 || i === 4 || i === 1 ? a * 0.35 : a); off.y -= look.y * off.length() * 0.018 * (i === 5 ? 0.4 : 1); } cp.copy(ct).add(off); if (i === 1) cp.y = Math.max(cp.y, 2);
    camera.fov = (narrow ? s.fov * 1.32 : camera.aspect < 1.2 ? s.fov * 1.15 : s.fov) + spd * 7; camera.position.copy(cp); camera.up.set(0, 1, 0); camera.lookAt(ct); camera.rotateZ(k[6] * (1 - calm * 0.0) + bank); camera.setViewOffset(W, H, -side * W * calm, -lift * H * calm, W, H); camera.updateMatrixWorld(); view.zoom = zoom;
    s.tick(dt, time, q); if (i === 0) { const dist = Math.abs(cp.z - nameG.position.z), vis = 2 * dist * Math.tan(camera.fov * Math.PI / 360) * camera.aspect; if (Math.abs(q) < 0.02) nameG.scale.setScalar(Math.min(1.25, vis * (narrow ? 0.86 : 0.56) / nameG.userData.w)); }
    if (s.pre) s.pre(); renderer.setRenderTarget(target); renderer.render(s.scene, camera);
  }
  function frame(dt, p, side, lift, zoom = 1) {
    P = p; const v = lastP === null || !dt ? 0 : (p - lastP) / dt; lastP = p; const want = reduced ? 0 : clamp(Math.abs(v) * 0.9, 0, 1); spd += (want - spd) * Math.min(1, dt * 4); U.inv.value += (clamp(v * 3.2, -1, 1) - U.inv.value) * Math.min(1, dt * 3.5); bank += (clamp(v * 0.05, -0.05, 0.05) - bank) * Math.min(1, dt * 2);
    const flow = reduced ? 0 : dt * (1 + clamp(v * 7, -9, 5)); time += flow; U.t.value = time; // scrolling back rewinds the clock
    look.x += (look.tx - look.x) * Math.min(1, dt * 2.4); look.y += (look.ty - look.y) * Math.min(1, dt * 2.4); orbitV *= 1 - Math.min(1, dt * 3); orbit += orbitV * dt * 9; orbit = clamp(orbit, -1.1, 1.1); if (!down) orbit *= 1 - Math.min(1, dt * 0.35); camera.aspect = W / H;
    const i = clamp(Math.floor(p), 0, 9), f = p - i, w = i < 9 ? sm(0.36, 0.64, f) : 0; let src; const sdt = reduced ? 0 : dt;
    if (w <= 0) { shoot(i, f, rtA, flowDt(flow, sdt), side, lift, zoom, true); src = rtA; } else if (w >= 1) { shoot(i + 1, f - 1, rtA, flowDt(flow, sdt), side, lift, zoom, true); src = rtA; }
    else { shoot(i, f, rtA, flow, side, lift, zoom); shoot(i + 1, f - 1, rtB, flow, side, lift, zoom); mMix.uniforms.a.value = rtA.texture; mMix.uniforms.b.value = rtB.texture; mMix.uniforms.w.value = w; mMix.uniforms.asp.value = W / H; mMix.uniforms.c.value.set(0.5, 0.52); run(mMix, rtM); src = rtM; }
    let prev = src; chain.forEach((c, j) => { mDown.uniforms.t.value = prev.texture; mDown.uniforms.px.value.set(1 / prev.width, 1 / prev.height); mDown.uniforms.first.value = j ? 0 : 1; run(mDown, c); prev = c; });
    mStreak.uniforms.t.value = chain[2].texture; mStreak.uniforms.dx.value = 1.6 / chain[2].width * 2; run(mStreak, stA); mStreak.uniforms.t.value = stA.texture; mStreak.uniforms.dx.value = 0.019; run(mStreak, stB);
    renderer.autoClear = false; for (let j = chain.length - 1; j > 0; j--) { mUp.uniforms.t.value = chain[j].texture; mUp.uniforms.px.value.set(1 / chain[j].width, 1 / chain[j].height); mUp.uniforms.k.value = 0.8; run(mUp, chain[j - 1]); } renderer.autoClear = true;
    const u = mFin.uniforms; u.t.value = src.texture; u.bl.value = chain[0].texture; u.st.value = stB.texture; u.uT.value = performance.now() / 1000 % 10; u.asp.value = W / H; u.spd.value = spd; run(mFin, null);
  }
  const flowDt = (flow, sdt) => (Math.abs(flow) > 0 ? flow : sdt);
  resize(); setText(opts.t);
  return {
    frame, resize, setText, selectCert, renderer, plates,
    turnTo(i) { spinGoal = -(i / plates.length) * TAU; spinV = 0; }, hover(i) { plates.forEach((q, j) => { q.over = i === j; }); }, hoverProject(i) { S[6].screens.forEach((o, j) => { o.over = i === j; }); },
    sendLetter() { return new Promise((r) => { if (reduced) { r(); return; } mail = 1; mailDone = r; }); },
    lower() { if (dpr > 1.05) { dpr = Math.max(1, dpr - 0.3); resize(); return true; } if (quality > 0) { quality--; bhMat.defines.STEPS = 84; bhMat.needsUpdate = true; resize(); return true; } if (dpr > 0.6) { dpr -= 0.2; resize(); return true; } return false; }
  };
};
