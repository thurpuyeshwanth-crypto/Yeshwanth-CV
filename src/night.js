// The night behind the CV: three ring lamps over a wet car park, like the ones in the first photo.
// Every pixel is traced: light in the misty air, then its reflection in the ground.
const F = 2.2, EYE = 1.5; // lens, and how high the viewer stands

const shader = `#version 300 es
precision highp float;
uniform vec2 res; uniform float time, hz, up;
uniform vec4 ring[3]; uniform vec3 axis[3], lamp[3];
out vec4 o;

float hash(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f*=f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y); }

// Light gathered along a ray that passes near the lamps. "rough" widens the ray, as a dull surface does;
// "smear" pulls it into the long upright streaks of a wet road.
vec3 air(vec3 ro, vec3 rd, float far, float rough, float smear, int steps){
  vec3 sum=vec3(0); float t=.02;
  for(int i=0;i<steps;i++){
    vec3 p=ro+rd*t, add=vec3(0); float near=9.;
    for(int k=0;k<3;k++){
      vec3 q=p-ring[k].xyz, n=axis[k]*dot(q,axis[k]), v=q-n; v*=1.-ring[k].w/max(length(v),.001); v+=n; v.y*=smear; float d=dot(v,v);
      near=min(near,sqrt(d)); float a=rough*t; add+=lamp[k]/(d+a*a+.0009);
    }
    float dt=clamp(near*.62,.02,5.);
    if(t+dt>far) dt=far-t;
    sum+=add*dt; t+=dt;
    if(t>=far) break;
  }
  return sum;
}
// Night sky, with the town's lights far off and out of focus
vec3 sky(vec3 rd, float rough){
  float y=max(rd.y,0.);
  vec3 c=mix(vec3(.011,.021,.062),vec3(.0025,.004,.014),smoothstep(0.,.42,y));
  vec2 s=rd.xy/max(-rd.z,.05);
  for(int i=0;i<13;i++){
    float f=float(i), a=hash(vec2(f,3.1)), b=hash(vec2(f,8.7)), size=mix(.004,.013,b*b)+rough*.3;
    float d=length((s-vec2((hash(vec2(f,1.7))-.5)*2.1,.012+a*b*.05))*vec2(1.,1./(1.+rough*9.)));
    vec3 tint=a<.45?vec3(1.,.5,.17):a<.8?vec3(.16,.42,1.):vec3(.7,.82,1.);
    c+=tint*(.05+.22*a)*smoothstep(size,size*.6,d)/(1.+rough*24.);
  }
  return c;
}
// Rain drops: rings spreading on the water
vec2 drops(vec2 p){
  vec2 n=vec2(0);
  for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){
    vec2 c=floor(p)+vec2(i,j); float s=hash(c), k=fract(time*.32+s*7.), id=floor(time*.32+s*7.);
    if(hash(c+id*1.7)>.4) continue;
    vec2 q=p-c-.2-.6*vec2(hash(c+id),hash(c+id+5.)); float d=length(q), w=d-k*.75;
    n+=q/max(d,.01)*sin(w*46.)*exp(-w*w*150.)*(1.-k)*(1.-k);
  }
  return n;
}
void main(){
  vec2 uv=(gl_FragCoord.xy-.5*res)/(.5*res.y);
  vec3 ro=vec3(0,${EYE},0), rd=normalize(vec3(uv.x,uv.y-hz,-${F})), c;
  if(rd.y>=-.002) c=sky(rd,0.)+air(ro,rd,30.,0.,1.,26);
  else {
    float t=${EYE}/-rd.y; vec3 p=ro+rd*t; float detail=exp(-t*.07);
    c=air(ro,rd,min(t,30.),0.,1.,14);
    float wet=smoothstep(.36,.62,noise(p.xz*vec2(.55,.4)+7.)*.7+noise(p.xz*1.9)*.3);
    vec2 grit=vec2(noise(p.xz*34.),noise(p.xz*34.+19.))-.5, wave=vec2(noise(p.xz*3.+time*.12),noise(p.xz*3.+9.-time*.1))-.5;
    vec2 bump=mix(grit*.2,wave*.012+(wet>.2&&t<14.?drops(p.xz*1.3)*.035*detail:vec2(0)),wet)*mix(.35,1.,detail);
    vec3 n=normalize(vec3(bump.x,1.,bump.y)), r=reflect(rd,n); r.y=abs(r.y)+.001;
    float rough=mix(.13,.008,wet), shine=.12+.88*pow(1.-max(dot(-rd,n),0.),3.);
    vec3 back=(air(p,r,30.,rough,mix(.16,.42,wet),15)+sky(r,rough))*shine*mix(.9,1.7,wet);
    vec3 pool=vec3(0);
    for(int k=0;k<3;k++){ vec3 q=ring[k].xyz-p; float d=max(length(q.xz)-ring[k].w,0.); pool+=lamp[k]*q.y/(d*d+q.y*q.y+.4); }
    vec3 stone=vec3(.5,.56,.7)*(.35+.9*noise(p.xz*42.)*noise(p.xz*15.))*mix(1.,.35,wet);
    c+=mix(vec3(.011,.021,.062),back+pool*stone*9.,exp(-t*.032));
  }
  c*=up; c=1.-exp(-c);
  c=pow(c,vec3(.94))+(hash(gl_FragCoord.xy+fract(time)*61.)-.5)*.014;
  o=vec4(c,1);
}`;

const tints = [[.42, .66, 1], [.05, .27, 1], [1, .47, .13]]; // cool white, neon blue, warm amber

export function night(canvas) {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
  if (!gl) return null;
  const prog = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, '#version 300 es\nvoid main(){vec2 p=vec2(gl_VertexID<<1&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0,1);}'], [gl.FRAGMENT_SHADER, shader]]) {
    const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { console.warn(gl.getShaderInfoLog(s)); return null; }
    gl.attachShader(prog, s);
  }
  gl.linkProgram(prog); gl.useProgram(prog);
  const at = Object.fromEntries(['res', 'time', 'hz', 'up', 'ring', 'axis', 'lamp'].map(n => [n, gl.getUniformLocation(prog, n)]));
  let sharp = .54;
  const resize = () => { canvas.width = Math.round(innerWidth * sharp); canvas.height = Math.round(innerHeight * sharp); gl.viewport(0, 0, canvas.width, canvas.height); };
  resize(); addEventListener('resize', resize);

  // look: { hz, up, rings: [x, y, radius, depth, tilt, roll, power] × 3 }, in halves of the screen
  return {
    soften() { if (sharp > .36) { sharp -= .09; resize(); } },
    draw({ hz, up, rings }, time, mx = 0, my = 0) {
      const wide = innerWidth / innerHeight, u = Math.min(1, wide / .86), ring = [], axis = [], lamp = [];
      rings.forEach(([x, y, r, d, tilt, roll, power], i) => {
        const T = tilt + my * .05 + Math.sin(time * .22 + i * 2) * .018, R = roll + mx * .07 + Math.sin(time * .17 + i) * .02;
        ring.push(x * wide * d / F, EYE + (y - hz) * d / F, -d, r * u * d / F);
        axis.push(Math.sin(R) * Math.cos(T), Math.cos(R) * Math.cos(T), Math.sin(T));
        lamp.push(...tints[i].map(v => v * power * .02));
      });
      gl.uniform2f(at.res, canvas.width, canvas.height); gl.uniform1f(at.time, time); gl.uniform1f(at.hz, hz); gl.uniform1f(at.up, up);
      gl.uniform4fv(at.ring, ring); gl.uniform3fv(at.axis, axis); gl.uniform3fv(at.lamp, lamp);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
  };
}
