/**
 * Ink and wash. The posed hand is drawn into a picture of its own (which way each spot faces, how near it is, how
 * much paint it takes); from that picture come the pen line, the washes, the soft shadow on the keys and the grain
 * of the paper. It needs WebGL 2 on a real graphics chip; without one nobody waits for it, the pictures are drawn
 * with keys, finger numbers and paths alone (see ready.ts).
 */
import { DEG, HAND, V, type Frame, type Vec } from './skeleton';
import type { Mesh } from './skin';

/** A view without perspective. az: 0 looks from the player's chair, -90 from the thumb's side of a right hand; el: height in degrees. */
export interface Camera {
  r: Vec;
  u: Vec;
  to: Vec;
  /** pixels per millimetre */
  scale: number;
  centre: Vec;
  /** where the centre lies on the page */
  at: [number, number];
  az: number;
  el: number;
  xy(p: Vec): [number, number];
  depth(p: Vec): number;
}
export function camera(az: number, el: number, scale: number, centre: Vec, at: [number, number]): Camera {
  const a = az * DEG, e = el * DEG;
  const to: Vec = [Math.sin(a) * Math.cos(e), -Math.cos(a) * Math.cos(e), Math.sin(e)], r: Vec = [Math.cos(a), Math.sin(a), 0], u = V.cross(to, r);
  return {
    r, u, to, scale, centre, at, az, el,
    xy: (p) => {
      const d = V.sub(p, centre);
      return [at[0] + V.dot(d, r) * scale, at[1] - V.dot(d, u) * scale];
    },
    depth: (p) => V.dot(V.sub(p, centre), to),
  };
}

const VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNrm; layout(location=2) in vec4 aBi; layout(location=3) in vec4 aBw; layout(location=4) in vec4 aAux; layout(location=5) in float aMat;
uniform vec4 uB[84]; uniform vec3 uR,uU,uTo,uC,uLit; uniform vec2 uSize,uAt; uniform float uScale,uMir,uShadow; uniform float uRaw,uSink;
out vec3 vN; out vec3 vP; out vec4 vAux; out float vMat; out float vD; flat out float vF; out float vH;
void main(){
  vec3 p=vec3(0.),n=vec3(0.);
  if(uRaw>.5){ p=aPos; n=aNrm; }
  else for(int k=0;k<4;k++){ int b=int(aBi[k]+.5); float w=aBw[k]; if(w<=0.)continue;
    vec4 a=uB[b*3],c=uB[b*3+1],d=uB[b*3+2]; vec4 q=vec4(aPos,1.);
    p+=w*vec3(dot(a,q),dot(c,q),dot(d,q)); n+=w*vec3(dot(a.xyz,aNrm),dot(c.xyz,aNrm),dot(d.xyz,aNrm)); }
  p.x*=uMir; n.x*=uMir;
  vH=p.z;
  if(uShadow>.5){ float h=max(0.,p.z); p.xy-=uLit.xy*(h/uLit.z)*.55; p.z=0.; }
  vec3 d=p-uC; vec2 s=uAt+vec2(dot(d,uR),-dot(d,uU))*uScale;
  vD=dot(d,uTo);
  if(aAux.x<.5&&uRaw<.5) vD-=uSink*smoothstep(6.,30.,aAux.y);   // the ball of a thumb that is under the hand stays under its skin
  gl_Position=vec4(s.x/uSize.x*2.-1.,1.-s.y/uSize.y*2.,-vD/900.,1.);
  vN=vec3(dot(n,uR),dot(n,uU),dot(n,uTo)); vP=aPos; vAux=aAux; vMat=aMat; vF=aAux.x;
}`;

const NOISE = `
float h1(vec3 p){ p=fract(p*.3183099+vec3(.71,.113,.419)); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float vn(vec3 x){ vec3 i=floor(x),f=fract(x); f=f*f*(3.-2.*f);
  return mix(mix(mix(h1(i),h1(i+vec3(1,0,0)),f.x),mix(h1(i+vec3(0,1,0)),h1(i+vec3(1,1,0)),f.x),f.y),mix(mix(h1(i+vec3(0,0,1)),h1(i+vec3(1,0,1)),f.x),mix(h1(i+vec3(0,1,1)),h1(i+vec3(1,1,1)),f.x),f.y),f.z); }
float fbm(vec3 p){ return vn(p)*.55+vn(p*2.03+7.)*.28+vn(p*4.1+19.)*.17; }`;

const FS = `#version 300 es
precision highp float;
in vec3 vN; in vec3 vP; in vec4 vAux; in float vMat; in float vD; flat in float vF; in float vH;
layout(location=0) out vec4 oG; layout(location=1) out vec4 oC;
uniform float uMode,uFront; uniform vec3 uTone[16]; uniform vec3 uLen[5]; uniform vec3 uBend[5]; uniform float uScale,uNails,uCoarse,uMir; uniform vec3 uSun;
${NOISE}
float ln(float d,float w){ float a=fwidth(d)*.75+1e-4; return 1.-smoothstep(w-a,w+a,abs(d)); }
void main(){
  if(uMode>1.5){ oG=vec4(0.,0.,vD,0.); oC=vec4(0.); return; }          // something in front of the hand: only its place counts
  if(uMode>.5){ oG=vec4(vH,1.,0.,1.); oC=vec4(0.); return; }            // the shadow
  vec3 n=normalize(vN); if(uFront>.5&&n.z<.02) discard;
  int m=int(vMat+.5);
  if(vF>8.5){ float dn=vMat; m=0; if(vAux.y<dn){dn=vAux.y;m=1;} if(vAux.z<dn){dn=vAux.z;m=2;} if(vAux.w<dn)m=3; }
  vec3 cHi=uTone[m*4],cMid=uTone[m*4+1],cLow=uTone[m*4+2],cDeep=uTone[m*4+3];
  float lit=dot(n,uSun);
  float b1=fbm(vP*.05*uCoarse), b2=fbm(vP*.12*uCoarse+31.), b3=fbm(vP*.4*uCoarse+5.);
  float w=lit*.5+.5;
  float ink=0.;
  float s=vAux.y,x=vAux.z,z=vAux.w; int f=int(vF+.5);
  vec3 c=cHi;
  float k1=smoothstep(.96,.76,w+(b1-.5)*.17);
  float k2=smoothstep(.69,.55,w+(b2-.5)*.16);
  float k3=smoothstep(.42,.27,w+(b1-.5)*.14);
  c=mix(c,cMid,k1*.92); c=mix(c,cLow,k2*.78); c=mix(c,cDeep,k3*.7);
  // each wash dries with a slightly darker rim
  c*=1.-.07*(smoothstep(.0,.5,k2)*smoothstep(1.,.5,k2))*2.-.05*(smoothstep(.0,.5,k1)*smoothstep(1.,.5,k1));
  c*=.985+.05*(b3-.5);
  if(m==0&&f<5){
    vec3 L=uLen[f]; float j1=L.x,j2=L.x+L.y,te=L.x+L.y+L.z;
    float up=smoothstep(1.,5.,z);
    float flush=(f==0?0.:exp(-pow((s-j1)/8.,2.))*.7)+exp(-pow((s-j2)/6.,2.))*.5*(f==0?1.2:1.)+smoothstep(te-11.,te-1.,s)*.75;
    if(f>0) flush+=exp(-pow((s-1.)/9.,2.))*.35*up;
    c=mix(c,c*vec3(1.02,.84,.80),clamp(flush,0.,1.)*.62);
    float half_=f==0?7.4:(f==4?4.6:5.6);
    // the row of knuckles: a low dome under the skin, light on the side of the lamp, a wash below it, two short folds
    if(f>0){
      float out_=smoothstep(.35,.8,n.z)*up*(f==4?.8:1.)*smoothstep(half_+1.6,half_-.6,abs(x)); float k=mix(.55,1.,smoothstep(0.,45.,uBend[f].x));
      vec2 q=vec2(x*uMir/(half_+.4),(s+1.5)/7.4); float r=length(q)+(b2-.5)*.22; float away=dot(q,vec2(.62,-.78))/max(length(q),.2);
      float ring=smoothstep(.62,1.,r)*smoothstep(1.75,1.05,r)*smoothstep(-.45,.55,away);
      c=mix(c,mix(cMid,cLow,.55),ring*.95*k*out_);
      c=mix(c,mix(cHi,vec3(1.,.975,.94),.55),smoothstep(.95,.15,length(q-vec2(-.22,.18)))*.50*k*out_);
      float bow=s+1.5+7.6*(1.-x*x*.012)-8.2; float w1=(vn(vec3(x*.4,float(f)*5.,9.))-.5)*.7;
      float mark=ln(bow+w1+.4,.17)*smoothstep(half_-1.2,half_-3.4,abs(x)); mark=max(mark,ln(bow-w1*.7-1.7,.14)*.6*smoothstep(half_-2.4,half_-4.2,abs(x)));
      ink=max(ink,mark*.62*k*out_);
    }
    // folds of skin over the joints, weaker the more the joint is bent
    for(int j=0;j<2;j++){
      float at=j==0?j1:j2; float bend=j==0?uBend[f].y:uBend[f].z;
      if(f==0&&j==0) continue;
      float open=1.-smoothstep(28.,75.,bend);
      float d=s-at+x*x*.032*(j==0?1.:-1.);
      float wob=(vn(vec3(x*.34,float(f)*9.+float(j)*3.,2.))-.5)*1.1;
      float reach=smoothstep(half_+1.6,half_-2.6,abs(x))*up;
      float ls=ln(d+wob+.9,.20)*.75; ls=max(ls,ln(d-wob*.8-1.5,.16)*.5); if(j==0) ls=max(ls,ln(d+wob*.6+3.4,.14)*.42);
      ink=max(ink,ls*reach*mix(.30,.85,open));
    }
    // the nail: a rounded plate that is lighter than the skin, with a pen line around it
    if(uNails>.5){
      float hw=f==0?6.7:(f==4?4.3:5.25), hl=f==0?7.4:(f==4?5.0:6.1); float cy=te-hl-(f==0?2.4:1.7);
      vec2 q=vec2(x/hw,(s-cy)/hl); float e=q.y<0.?3.:2.5; float r=pow(pow(abs(q.x),3.)+pow(abs(q.y),e),1./2.8);
      float nz=smoothstep(.6,2.6,z);
      float inside=smoothstep(1.03,.97,r)*nz;
      vec3 nail=mix(cHi,vec3(.98,.86,.80),.55); nail=mix(nail,vec3(1.,.97,.93),smoothstep(-.55,-.72,q.y)*.65); nail=mix(nail,vec3(1.,.985,.95),smoothstep(.70,.80,q.y)*.9);
      nail*=mix(1.,.86,k2); nail=mix(nail,vec3(1.),smoothstep(.22,.0,abs(q.x+.35))*.35*(1.-k2));
      c=mix(c,nail,inside*.88);
      float d=(r-1.)*hw; ink=max(ink,ln(d,.24)*nz*(.62+.38*step(q.y,0.4)));
    }
  }
  ink*=smoothstep(.10,.38,n.z);
  oG=vec4(n.xy,vD,clamp(ink,0.,1.)); oC=vec4(c,1.);
}`;

const QS = `#version 300 es
layout(location=0) in vec2 a; out vec2 uv; void main(){ uv=a*.5+.5; gl_Position=vec4(a,0.,1.); }`;

const FC = `#version 300 es
precision highp float;
in vec2 uv; out vec4 o;
uniform sampler2D uG,uK,uS,uT,uTC; uniform vec2 uTex; uniform vec2 uView,uOrg; uniform float uPx,uFar,uSee,uXray,uSeed,uShade,uKeyEdge; uniform vec3 uInk;
${NOISE}
vec2 RING(int i){ float a=float(i)*2.39996+.3; return vec2(cos(a),sin(a)); }
vec2 in_(vec2 p){ return clamp(p,vec2(.75),uView-.75)*uTex; }
vec4 g(vec2 p){ return texture(uG,in_(p)); }
vec4 col(vec2 p){ return texture(uK,in_(p)); }
void main(){
  float ly=(1.-uv.y)*uView.y;                              // height in this picture
  vec2 px=vec2(uv.x*uView.x,ly)+uOrg;                      // place on the page: the paper stands still while the hand moves
  vec2 P=uv*uView;                                        // place in the pictures
  vec4 G0=g(P), C0=col(P);
  float grain=vn(vec3(px/uPx*1.05,3.))*.6+vn(vec3(px/uPx*.43,8.))*.4;
  float blot=fbm(vec3(px/uPx*.018,uSeed));
  // the shadow the hand throws on the keys: sharp where it touches, wide and pale where it hovers
  float sh=0.,hh=0.,wsum=0.;
  if(uShade>0.){ for(int i=0;i<14;i++){ vec2 q=RING(i)*(1.2+float(i)*.62)*uPx; vec4 s=texture(uS,in_(P+q)); float w=1.; float near=1.-smoothstep(4.,62.,s.x)*.72; sh+=s.y*near; wsum+=w; } sh=sh/wsum; }
  // the washes, softened a little so that the paint runs
  vec4 wash=vec4(0.); float occ=0.,rim=0.; float cover=0.;
  for(int i=0;i<4;i++){ vec2 q=vec2(i==0||i==2?-.25:.25,i<2?-.25:.25)*1.; vec4 c=col(P+q); wash+=c; cover+=c.a; }
  cover/=4.; vec3 paint=wash.a>0.?wash.rgb/wash.a:vec3(1.);
  float dep=G0.z;
  // the pen line: where something nearer ends
  float shadeSide=0.; float dn=-9000.; vec2 nn=vec2(0.);
  float wob=vn(vec3(px/uPx*.05,uSeed+4.)), dry=vn(vec3(px/uPx*.021,uSeed+9.));
  float base=uPx*(1.02+.75*wob);
  for(int i=0;i<8;i++){ vec2 q=RING(i)*base*1.2; vec4 s=g(P+q),c=col(P+q); if(c.a>.5&&s.z>dn){dn=s.z;nn=s.xy;} }
  if(C0.a>.5&&G0.z>dn){dn=G0.z;nn=G0.xy;}
  float side=clamp(dot(nn,vec2(.55,-.75)),-1.,1.);
  float W=base*(1.+.55*side);
  float far=0.;float cnt=0.;
  if(dn>-8000.) for(int i=0;i<18;i++){ float rr=sqrt((float(i)+.5)/18.); vec4 s=g(P+RING(i)*rr*W); far+=smoothstep(3.2*uFar,7.5*uFar,dn-s.z); cnt+=1.; }
  far/=max(cnt,1.);
  float line=smoothstep(.05,.30,far)*(1.-smoothstep(.70,.97,far));
  line*=mix(.62,1.,smoothstep(.12,.5,dry+.25*side))*(.80+.32*grain);
  // paint gathers at the edge of a wash, and the light goes where something lies in front
  if(cover>0.){
    for(int i=0;i<16;i++){ float rr=(2.2+float(i)*.95)*uPx; vec2 q=RING(i)*rr; float d=g(P+q).z-dep; occ+=smoothstep(3.*uFar,14.*uFar,d)*(1.-smoothstep(45.*uFar,90.*uFar,d))*col(P+q).a; rim+=smoothstep(3.*uFar,8.*uFar,-d)*step(float(i),7.5); }
    occ/=16.; rim/=8.;
    paint*=1.-.13*rim; paint=mix(paint,paint*vec3(.70,.62,.68),clamp(occ*1.5,0.,.85));
    paint*=1.-(.085*(grain-.42))*(1.7-dot(paint,vec3(.333))); paint*=1.-.06*(blot-.5);
  }
  float feat=max(max(g(P).w,g(P+vec2(.5,0.)).w),g(P+vec2(0.,.5)).w)*C0.a;
  float ink=max(line,feat*.72*(.75+.4*grain));
  // over the keys the paint lets them through; over the paper it need not
  float dark=1.-dot(paint,vec3(.333));
  float overKeys=smoothstep(-uKeyEdge-uPx*10.,-uKeyEdge+uPx*2.,-ly);
  float a=cover*mix(.97,clamp(uSee+dark*.35,0.,1.),overKeys);
  float shA=uShade*sh*(1.-cover*1.)*(.88+.24*grain);
  vec3 shC=vec3(.27,.23,.33);
  vec3 rgb=paint*a; float A=a;
  rgb+=shC*shA*(1.-A)*1.; A+=shA*(1.-A);
  // a thumb that goes under the hand still shows, as a thin broken line
  if(uXray>0.&&cover>.5){
    float tf=0.; vec4 T0=texture(uT,in_(P)); float td=-9000.;
    for(int i=0;i<12;i++){ float rr=sqrt((float(i)+.5)/12.); vec4 s=texture(uT,in_(P+RING(i)*rr*uPx*1.25)); tf+=step(-8000.,s.z); td=max(td,s.z); }
    tf/=12.; float hid=smoothstep(11.,17.,dep-td)*step(-8000.,td);
    float tl=smoothstep(.06,.3,tf)*(1.-smoothstep(.7,.96,tf));
    float dash=smoothstep(.35,.5,abs(fract((px.x*.8+px.y)/uPx/11.)-.5)*2.+.12);
    vec3 under=vec3(.45,.24,.20);
    float ta=max(tl*dash*.8,.13*smoothstep(.3,.9,tf))*hid*uXray;
    rgb=rgb*(1.-ta)+under*ta; A=A+ta*(1.-A);
  }
  float ia=clamp(ink,0.,1.)*.9;
  rgb=rgb*(1.-ia)+uInk*ia; A=A+ia*(1.-A);
  o=vec4(rgb,A);
}`;


export const rgb = (h: string): Vec => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];
const SKIN = ['#fbe9d6', '#edc7a4', '#cf9673', '#8f6157'];
const CLOTH = { right: ['#f3ddc8', '#dba37c', '#b9683f', '#7c4030'], left: ['#d3e0ea', '#8fb1cb', '#4d7da5', '#2c4d6e'], figure: ['#f6f1e8', '#d5dadd', '#9fb0bd', '#657888'] };
/** four washes each, light to dark: skin, sleeve, trousers, shoe */
const tones = (cloth: keyof typeof CLOTH): Float32Array => new Float32Array([...SKIN, ...CLOTH[cloth], '#cfcfd2', '#8f95a0', '#5d6472', '#3b4050', '#b8a48f', '#80634b', '#523c30', '#32262a'].flatMap(rgb));

/** Something with a skin, as it stands now. */
export interface Actor {
  mesh: Mesh;
  bones: Frame[];
  /** a left hand: the same net in a mirror */
  mirror: boolean;
  cloth: keyof typeof CLOTH;
  /** bend of each finger's joints, in degrees, thumb first: folds of skin smooth out as a joint bends */
  bend?: number[];
}
export interface PaintOptions {
  dpr: number;
  /** what stands in front: the eight corners of each key that may hide a part of the hand */
  boxes?: Vec[][];
  /** how solid the paint is over the keys, 0..1 */
  see?: number;
  shade?: number;
  /** let a thumb under the hand show through as a broken line */
  xray?: boolean;
  /** the height on the page of the front edge of the keys: below it there is only paper behind the hand */
  keyEdge?: number;
  seed?: number;
  /** where the light stands, in the world, when it is not above a keyboard: for the paint, and for the shadow on the plane z = 0 */
  sun?: Vec;
  lit?: Vec;
  /** how much deeper, in millimetres, something has to lie before a pen line divides it from what is in front (3.2): more where fingertips point away from the eye */
  step?: number;
}
interface Program {
  p: WebGLProgram;
  u: Record<string, WebGLUniformLocation | null>;
}
/** how many device pixels one picture may have: enough for a sharp hand, not a phone's whole memory */
const MOST = 1.3e6;
const SS = 2;
const FACES = [[4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7], [3, 2, 1, 0]];

export class Painter {
  private body!: Program;
  private comp!: Program;
  private quad!: WebGLVertexArrayObject;
  private box!: WebGLVertexArrayObject;
  private boxes!: WebGLBuffer;
  private meshes = new Map<Mesh, { vao: WebGLVertexArrayObject; n: number }>();
  private size = [0, 0];
  private tex: WebGLTexture[] = [];
  private fbo: { f: WebGLFramebuffer; d: WebGLRenderbuffer }[] = [];
  private constructor(readonly gl: WebGL2RenderingContext, readonly canvas: HTMLCanvasElement) {}

  /**
   * A painter that is ready to paint, or null where the browser has no WebGL 2 on a graphics chip (one made up in
   * software would take longer for a picture than the picture stands). Translating the shaders takes a second on some
   * computers: it happens beside the page, and is asked for only when it is done.
   */
  static async make(): Promise<Painter | null> {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, preserveDrawingBuffer: true, failIfMajorPerformanceCaveat: true });
    // half as fine is enough, and some phones have only that
    if (!gl || !(gl.getExtension('EXT_color_buffer_float') ?? gl.getExtension('EXT_color_buffer_half_float'))) return null;
    const par = gl.getExtension('KHR_parallel_shader_compile');
    const link = (vs: string, fs: string): WebGLProgram => {
      const p = gl.createProgram();
      for (const [type, text] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) {
        const s = gl.createShader(type)!;
        gl.shaderSource(s, text);
        gl.compileShader(s);
        gl.attachShader(p, s);
      }
      gl.linkProgram(p);
      return p;
    };
    const ps = [link(VS, FS), link(QS, FC)];
    while (par && !gl.isContextLost() && !ps.every((p) => gl.getProgramParameter(p, par.COMPLETION_STATUS_KHR))) await new Promise((r) => setTimeout(r, 16));
    if (gl.isContextLost()) return null;
    const P = new Painter(gl, canvas);
    [P.body, P.comp] = ps.map((p): Program => {
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? 'shader');
      const u: Program['u'] = {};
      for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
        const a = gl.getActiveUniform(p, i)!;
        u[a.name.replace(/\[0\]$/, '')] = gl.getUniformLocation(p, a.name);
      }
      return { p, u };
    });
    const vao = (): WebGLVertexArrayObject => {
      const v = gl.createVertexArray();
      gl.bindVertexArray(v);
      return v;
    };
    P.quad = vao();
    P.attribute(0, new Float32Array([-1, -1, 3, -1, -1, 3]), 2, gl.FLOAT);
    P.box = vao();
    P.boxes = P.attribute(0, new Float32Array(3), 3, gl.FLOAT);
    gl.bindVertexArray(null);
    return P;
  }

  private attribute(at: number, data: Float32Array | Uint8Array, n: number, type: number): WebGLBuffer {
    const gl = this.gl, b = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(at);
    gl.vertexAttribPointer(at, n, type, false, 0, 0);
    return b;
  }

  /** hands a net to the graphics chip, once */
  upload(m: Mesh): { vao: WebGLVertexArrayObject; n: number } {
    const known = this.meshes.get(m);
    if (known) return known;
    const gl = this.gl, vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    this.attribute(0, m.pos, 3, gl.FLOAT);
    this.attribute(1, m.nrm, 3, gl.FLOAT);
    this.attribute(2, m.bi, 4, gl.UNSIGNED_BYTE);
    this.attribute(3, m.bw, 4, gl.FLOAT);
    this.attribute(4, m.aux, 4, gl.FLOAT);
    this.attribute(5, m.mat, 1, gl.FLOAT);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, m.tri, gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    const v = { vao, n: m.tri.length };
    this.meshes.set(m, v);
    return v;
  }

  private fit(w: number, h: number): void {
    const gl = this.gl;
    if (w <= this.size[0] && h <= this.size[1]) return;
    // in steps, so that a hand on its way does not ask for a new picture at every millimetre
    w = Math.max(this.size[0], Math.ceil(w / 64) * 64);
    h = Math.max(this.size[1], Math.ceil(h / 64) * 64);
    this.size = [w, h];
    this.canvas.width = w;
    this.canvas.height = h;
    this.tex.forEach((t) => gl.deleteTexture(t));
    this.fbo.forEach(({ f, d }) => { gl.deleteFramebuffer(f); gl.deleteRenderbuffer(d); });
    const tex = (format: number): WebGLTexture => {
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texStorage2D(gl.TEXTURE_2D, 1, format, w * SS, h * SS);
      for (const q of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, q, gl.NEAREST);
      for (const q of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, q, gl.CLAMP_TO_EDGE);
      return t;
    };
    const [G, C, S, C2, T] = [gl.RGBA16F, gl.RGBA8, gl.RGBA16F, gl.RGBA8, gl.RGBA16F].map(tex);
    this.tex = [G, C, S, T, C2];
    this.fbo = [[G, C], [S, C2], [T, C2]].map(([a, b]) => {
      const f = gl.createFramebuffer(), d = gl.createRenderbuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, f);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, a, 0);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, b, 0);
      gl.bindRenderbuffer(gl.RENDERBUFFER, d);
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w * SS, h * SS);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, d);
      gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
      return { f, d };
    });
  }

  /** The part of a picture that the bones can reach, with room for skin and shadow; null if they are outside. */
  private around(r: { x: number; y: number; w: number; h: number }, cam: Camera, actors: Actor[], room: number): { x: number; y: number; w: number; h: number } | null {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const a of actors) for (const b of a.bones) for (const along of [0, 40]) {
      const p = V.add(b.o, V.mul(b.y, along)), [x, y] = cam.xy(a.mirror ? [-p[0], p[1], p[2]] : p);
      x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
    }
    // the first bone is the forearm, or the trunk: it goes on to the edge of the picture
    const a = actors[0], arm = a.bones[0], far = V.add(arm.o, V.mul(arm.y, -300)), [fx, fy] = cam.xy(a.mirror ? [-far[0], far[1], far[2]] : far), m = room * cam.scale;
    x0 = Math.floor(Math.max(r.x, Math.min(x0, fx) - m)); y0 = Math.floor(Math.max(r.y, Math.min(y0, fy) - m));
    x1 = Math.ceil(Math.min(r.x + r.w, Math.max(x1, fx) + m)); y1 = Math.ceil(Math.min(r.y + r.h, Math.max(y1, fy) + m));
    return x1 - x0 > 1 && y1 - y0 > 1 ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : null;
  }

  /** One tiny picture nobody sees: what a graphics driver does at the first use of a shader is then behind us. */
  warm(mesh: Mesh): void {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const box: Vec[] = [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0], [0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]];
    this.draw(c.getContext('2d')!, { x: 0, y: 0, w: 64, h: 64 }, camera(0, 102, 0.3, [0, 0, 0], [32, 32]), [{ mesh, bones: mesh.rest, mirror: false, cloth: 'right', bend: new Array<number>(15).fill(20) }], { dpr: 1, boxes: [box], xray: true });
  }

  /**
   * Until the graphics chip has done what it was given. The driver translates the shaders once more at their first use,
   * for a third of a second on some computers, and whoever asks for anything meanwhile stands still for as long.
   */
  async settled(): Promise<void> {
    const gl = this.gl, f = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0), until = performance.now() + 5000;
    gl.flush();
    if (!f) return;
    while (!gl.isContextLost() && gl.getSyncParameter(f, gl.SYNC_STATUS) !== gl.SIGNALED && performance.now() < until) await new Promise((r) => setTimeout(r, 16));
    gl.deleteSync(f);
  }

  /** Paints the actors as cam sees them and lays the picture onto the page, inside r. */
  draw(ctx: CanvasRenderingContext2D, r: { x: number; y: number; w: number; h: number }, cam: Camera, actors: Actor[], o: PaintOptions): void {
    const gl = this.gl, at = this.around(r, cam, actors, actors.length > 1 ? 190 : 62);
    if (!at || gl.isContextLost()) return;
    const { x, y, w, h } = at, dpr = Math.min(o.dpr, Math.sqrt(MOST / (w * h)));
    const pw = Math.round(w * dpr), ph = Math.round(h * dpr);
    this.fit(pw, ph);
    const B = this.body, lit: Vec = o.lit ?? [-0.42, 0.52, 0.75], shade = o.shade ?? 0.4;
    gl.enable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.enable(gl.SCISSOR_TEST);
    gl.viewport(0, 0, pw * SS, ph * SS);
    gl.scissor(0, 0, pw * SS, ph * SS);
    gl.useProgram(B.p);
    for (const [n, v] of [['uR', cam.r], ['uU', cam.u], ['uTo', cam.to], ['uC', cam.centre], ['uLit', lit]] as const) gl.uniform3fv(B.u[n], v);
    gl.uniform1f(B.u.uScale, cam.scale);
    gl.uniform2f(B.u.uSize, w, h);
    gl.uniform2f(B.u.uAt, cam.at[0] - x, cam.at[1] - y);
    // the light: from above, a little from the left and from where we look
    const sun = o.sun ? V.norm(o.sun) : V.norm(V.add(V.add([0, 0, 0.8], V.mul(cam.r, -0.46)), V.mul(cam.to, 0.42)));
    gl.uniform3f(B.u.uSun, V.dot(sun, cam.r), V.dot(sun, cam.u), V.dot(sun, cam.to));
    gl.uniform1f(B.u.uCoarse, Math.min(1, Math.max(0.2, cam.scale / 1.6)));
    gl.uniform3fv(B.u.uLen, new Float32Array(HAND.len.flat()));
    const set = (a: Actor): { vao: WebGLVertexArrayObject; n: number } => {
      const d = new Float32Array(a.bones.length * 12);
      a.bones.forEach((b, i) => {
        // turn from the pose it was modelled in to the pose it has now
        const q = a.mesh.rest[i];
        for (let row = 0; row < 3; row++) {
          const m = [0, 1, 2].map((c) => b.x[row] * q.x[c] + b.y[row] * q.y[c] + b.z[row] * q.z[c]);
          d.set([m[0], m[1], m[2], b.o[row] - (m[0] * q.o[0] + m[1] * q.o[1] + m[2] * q.o[2])], i * 12 + row * 4);
        }
      });
      gl.uniform4fv(B.u.uB, d);
      gl.uniform1f(B.u.uMir, a.mirror ? -1 : 1);
      gl.uniform3fv(B.u.uTone, tones(a.cloth));
      gl.uniform3fv(B.u.uBend, new Float32Array(a.bend ?? new Array<number>(15).fill(0)));
      gl.uniform1f(B.u.uNails, a.bend ? 1 : 0);
      gl.uniform1f(B.u.uRaw, 0);
      const across = a.bend ? V.dot(a.bones[3].y, a.bones[1].x) : 0;
      gl.uniform1f(B.u.uSink, 3.4 * Math.min(1, Math.max(0, (across - 0.05) / 0.4)));
      const m = this.upload(a.mesh);
      gl.bindVertexArray(m.vao);
      return m;
    };
    const sheet = (i: number, far: number[], shadow: number, front: number, mode: number): void => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo[i].f);
      gl.clearBufferfv(gl.COLOR, 0, far);
      gl.clearBufferfv(gl.COLOR, 1, [0, 0, 0, 0]);
      gl.clearBufferfv(gl.DEPTH, 0, [1]);
      gl.uniform1f(B.u.uShadow, shadow);
      gl.uniform1f(B.u.uFront, front);
      gl.uniform1f(B.u.uMode, mode);
    };
    sheet(0, [0, 0, -9999, 0], 0, 0, 0);
    for (const a of actors) gl.drawElements(gl.TRIANGLES, set(a).n, gl.UNSIGNED_INT, 0);
    if (o.boxes?.length) {
      const t = new Float32Array(o.boxes.flatMap((c) => FACES.flatMap((f) => [0, 1, 2, 0, 2, 3].flatMap((i) => c[f[i]]))));
      gl.bindVertexArray(this.box);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.boxes);
      gl.bufferData(gl.ARRAY_BUFFER, t, gl.DYNAMIC_DRAW);
      gl.uniform1f(B.u.uRaw, 1);
      gl.uniform1f(B.u.uMir, 1);
      gl.uniform1f(B.u.uMode, 2);
      gl.drawArrays(gl.TRIANGLES, 0, t.length / 3);
    }
    sheet(1, [0, 0, 0, 0], 1, 0, 1);
    if (shade > 0) for (const a of actors) gl.drawElements(gl.TRIANGLES, set(a).n, gl.UNSIGNED_INT, 0);
    sheet(2, [0, 0, -9999, 0], 0, 1, 0);
    if (o.xray) for (const a of actors) {
      set(a);
      gl.drawElements(gl.TRIANGLES, a.mesh.thumbCount, gl.UNSIGNED_INT, a.mesh.thumbFrom * 4);
    }
    // the painting itself
    const Q = this.comp;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, pw, ph);
    gl.scissor(0, 0, pw, ph);
    gl.disable(gl.DEPTH_TEST);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(Q.p);
    ['uG', 'uK', 'uS', 'uT'].forEach((n, i) => {
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(gl.TEXTURE_2D, this.tex[i]);
      gl.uniform1i(Q.u[n], i);
    });
    gl.activeTexture(gl.TEXTURE0);
    // the shader counts device pixels of the picture; the sheets are SS times finer and may be larger than the picture
    gl.uniform2f(Q.u.uTex, 1 / this.size[0], 1 / this.size[1]);
    gl.uniform2f(Q.u.uView, pw, ph);
    gl.uniform2f(Q.u.uOrg, x * dpr, y * dpr);
    gl.uniform1f(Q.u.uPx, dpr);
    gl.uniform1f(Q.u.uFar, Math.max((o.step ?? 3.2) / 3.2, 1.9 / cam.scale));
    gl.uniform1f(Q.u.uSee, o.see ?? 1);
    gl.uniform1f(Q.u.uXray, o.xray ? 1 : 0);
    gl.uniform1f(Q.u.uSeed, o.seed ?? 1);
    gl.uniform1f(Q.u.uShade, shade);
    gl.uniform3f(Q.u.uInk, 0.15, 0.13, 0.17);
    gl.uniform1f(Q.u.uKeyEdge, ((o.keyEdge ?? 1e5) - y) * dpr);
    gl.bindVertexArray(this.quad);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindVertexArray(null);
    ctx.drawImage(this.canvas, 0, this.canvas.height - ph, pw, ph, x, y, w, h);
  }
}
