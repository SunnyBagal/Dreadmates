// The skull, its tricorn and the crossed cutlasses, sculpted as distance fields and lit like a real thing.
// render(page, width, swords) draws the swords alone, or the skull without them. It gives a transparent PNG, 5.2 units across and 5 high, with the skull's nose near the middle.
const SHADER = `#version 300 es
precision highp float;
uniform vec2 uSize; uniform vec2 uShift; uniform float uSwords; out vec4 col;
#define PI 3.14159265
float hash(vec3 p){ p=fract(p*.3183099+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float noise(vec3 x){ vec3 i=floor(x),f=fract(x); f=f*f*(3.-2.*f);
  return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z); }
float fbm(vec3 p){ float s=0.,a=.5; for(int i=0;i<5;i++){ s+=a*noise(p); p=p*2.03+7.1; a*=.5; } return s; }
float smin(float a,float b,float k){ float h=max(k-abs(a-b),0.)/k; return min(a,b)-h*h*k*.25; }
float smax(float a,float b,float k){ return -smin(-a,-b,k); }
float ell(vec3 p,vec3 r){ float k=length(p/r),q=length(p/(r*r)); return k*(k-1.)/max(q,1e-4); }
float cap(vec3 p,vec3 a,vec3 b,float r){ vec3 q=p-a,d=b-a; return length(q-d*clamp(dot(q,d)/dot(d,d),0.,1.))-r; }
float box(vec3 p,vec3 b,float r){ vec3 q=abs(p)-b+r; return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.)-r; }
mat2 rot(float a){ float c=cos(a),s=sin(a); return mat2(c,-s,s,c); }
float seg2(vec2 p,vec2 a,vec2 b){ vec2 q=p-a,d=b-a; return length(q-d*clamp(dot(q,d)/dot(d,d),0.,1.)); }

float bone(vec3 w){
  vec3 p=vec3(abs(w.x),w.yz);
  float d=ell(p-vec3(0,.5,-.3),vec3(.98,.95,1.12));
  d=smin(d,ell(p-vec3(0,.42,.35),vec3(.72,.5,.55)),.3);
  d=smax(d,-ell(p-vec3(1.2,.05,.5),vec3(.42,.5,.55)),.22);
  d=smin(d,cap(p,vec3(.10,.15,.90),vec3(.64,.36,.60),.135),.16);               // brow
  d=smin(d,ell(p-vec3(0,-.3,.35),vec3(.56,.62,.5)),.18);
  d=smin(d,cap(p,vec3(.42,-.3,.72),vec3(.78,-.14,.42),.13),.14);             // cheekbone
  d=smin(d,cap(p,vec3(.78,-.14,.42),vec3(.93,-.02,-.15),.085),.1);
  d=smin(d,cap(p,vec3(.70,.24,.56),vec3(.80,-.12,.44),.075),.1);
  d=smin(d,ell(p-vec3(0,-.6,.5),vec3(.43,.33,.42)),.12);                     // upper jaw
  d=smax(d,-ell(p-vec3(.62,-.62,.55),vec3(.17,.26,.4)),.14);                 // hollow cheek
  vec3 e=p-vec3(.385,.0,.88); e.xy=rot(-.30)*e.xy;
  d=smax(d,-ell(e,vec3(.275,.225,.56)),.07);
  d=smin(d,cap(p,vec3(0,.12,.86),vec3(0,-.12,.99),.06),.1);                   // bridge
  float n=min(cap(p,vec3(.085,-.36,1.),vec3(.03,-.16,1.),.075),cap(p,vec3(.1,-.36,.8),vec3(.03,-.16,.8),.08));
  d=smax(d,-n,.035);
  d+=.012*sin(p.x*48.)*smoothstep(-.56,-.68,p.y)*smoothstep(-.9,-.75,p.y);    // roots of the teeth
  // A crack from under the hat into the left socket.
  float c=1e3; vec2 q=w.xy;
  c=min(c,seg2(q,vec2(-.30,.75),vec2(-.42,.56))); c=min(c,seg2(q,vec2(-.42,.56),vec2(-.30,.44))); c=min(c,seg2(q,vec2(-.30,.44),vec2(-.40,.22))); c=min(c,seg2(q,vec2(-.42,.56),vec2(-.56,.47)));
  if(w.z>0.) d=smax(d,-(c-.013),.02);
  return d-.012*(fbm(w*7.)-.5);
}
float jaw(vec3 w){
  vec3 p=vec3(abs(w.x),w.yz);
  float d=cap(p,vec3(.80,-.32,-.05),vec3(.70,-.98,.16),.12);
  d=smin(d,cap(p,vec3(.70,-.98,.16),vec3(.30,-1.36,.66),.14),.14);
  d=smin(d,ell(p-vec3(0,-1.38,.68),vec3(.42,.19,.24)),.16);
  d=smin(d,ell(p-vec3(0,-1.24,.62),vec3(.40,.15,.26)),.1);
  return d-.012*(fbm(w*7.+3.)-.5);
}
// Teeth sit on an arc. Returns distance, and which tooth in y.
vec2 teeth(vec3 p){
  vec2 r=vec2(1e3,0.); 
  for(int i=0;i<8;i++){ float k=float(i)-3.5,a=k*.265; vec3 c=vec3(.415*sin(a)*1.06,-.90+.012*k*k*.5,.47+.43*cos(a)); vec3 q=p-c; q.xz=rot(-a)*q.xz; q.x/=(1.-.12*q.y);
    float d=box(q,vec3(.052-.0025*abs(k),.115-.009*abs(k),.05),.03); if(d<r.x) r=vec2(d,i==5?2.:1.); }
  for(int i=0;i<8;i++){ if(i==2) continue; float k=float(i)-3.5,a=k*.25; vec3 c=vec3(.385*sin(a)*1.04,-1.135+.010*k*k*.5,.46+.40*cos(a)); vec3 q=p-c; q.xz=rot(-a)*q.xz;
    float d=box(q,vec3(.045,.09,.045),.028); if(d<r.x) r=vec2(d,1.); }
  return r;
}
// The tricorn's brim: radius and lift change round the head. A corner in front, two swept out behind.
vec4 hatv(vec3 p){
  p.y-=.62; p.z+=.12; p.yz=rot(-.10)*p.yz;
  float crown=smax(ell(p-vec3(0,.12,-.1),vec3(.90,.82,1.0)),-(p.y-.0),.05); crown=max(crown,-(ell(p-vec3(0,.12,-.1),vec3(.84,.76,.94))));
  float a=atan(p.x,p.z),r=length(p.xz*vec2(1.,.93)),t=.5+.5*cos(3.*a),corner=t*t;
  float back=smoothstep(.6,2.,abs(a)),R=mix(1.36,mix(1.42,2.02,back),corner),lift=mix(.86,mix(.34,.50,back),corner),u=clamp((r-.84)/(R-.84),0.,1.35);
  float h=lift*u*u*(1.35-.35*u)+.03*sin(a*7.+1.)*u, slope=lift*2.1/(R-.84);
  float sheet=(abs(p.y-h)-.035)/sqrt(1.+slope*slope*u*u);
  float brim=max(max(sheet,(r-R)*.8),.80-r)-.012;
  float braid=length(vec2(max(abs(p.y-h)-.01,0.)/sqrt(1.+slope*slope*.8),r-R+.012))-.030; braid-=.004*sin(a*90.+r*30.);
  float band=length(vec2((length(p.xz*vec2(1.,.93))-.90),p.y-.10))-.05;
  return vec4(min(crown,brim),braid,band,u);
}
vec3 sword(vec3 p,float s){ // blade, brass, grip
  p.x*=s; p.xy=rot(.87)*(p.xy-vec2(0,-.34)); p.z+=.62;
  float y=p.y,b=p.x-.035*y*y+.04; // curve
  float w=.175+.045*smoothstep(1.,2.1,y)-.30*smoothstep(2.15,3.12,y);
  float blade=max(max(abs(p.z)+.33*max(b,-.04)-.055,abs(b)-w),max(-y-1.15,y-3.08))*.72;
  blade=max(blade,-(length(vec2(b+.07,p.z-.075))-.036)); // fuller
  vec3 g=p-vec3(-.02,-1.2,0);
  float brass=box(g,vec3(.34,.045,.13),.04);
  vec3 k=g-vec3(.14,-.38,0); float ring=abs(length(k.xy*vec2(1.,.82))-.36); ring=length(vec2(ring,k.z*.55))-.06; ring=max(ring,-(k.x+.1)); brass=smin(brass,ring,.06);
  brass=min(brass,length(g-vec3(0,-.86,0))-.115); brass=min(brass,box(g-vec3(0,-.73,0),vec3(.09,.03,.09),.025));
  float grip=cap(g,vec3(0,-.05,0),vec3(0,-.72,0),.078+.012*sin(g.y*48.+g.x*8.));
  return vec3(blade,brass,grip);
}
vec3 coinAt=vec3(-.92,.98,.76);
vec2 map(vec3 p){ // distance, material
  vec2 r=vec2(99.,0.);
  if(uSwords>.5){ vec3 a=sword(p,1.),b=sword(p-vec3(0,0,-.2),-1.); a=min(a,b); r=vec2(a.x,5.); if(a.y<r.x) r=vec2(a.y,4.); if(a.z<r.x) r=vec2(a.z,6.); return r; }
  r=vec2(min(bone(p),jaw(p)),0.);
  float gullet=ell(p-vec3(0,-.72,-.02),vec3(.70,.62,.52)); if(gullet<r.x) r=vec2(gullet,7.);
  vec2 t=teeth(p); if(t.x<r.x) r=vec2(t.x,t.y);
  vec4 h=hatv(p); if(h.x<r.x) r=vec2(h.x,3.); if(h.y<r.x) r=vec2(h.y,4.); if(h.z<r.x) r=vec2(h.z,4.);
  return r;
}
vec3 normal(vec3 p){ vec2 e=vec2(.0016,-.0016); return normalize(e.xyy*map(p+e.xyy).x+e.yyx*map(p+e.yyx).x+e.yxy*map(p+e.yxy).x+e.xxx*map(p+e.xxx).x); }
float shadow(vec3 p,vec3 l){ float s=1.,t=.03; for(int i=0;i<48;i++){ float d=map(p+l*t).x; s=min(s,9.*d/t); t+=clamp(d*.7,.012,.12); if(s<.01||t>3.) break; } s=clamp(s,0.,1.); return s*s*(3.-2.*s); }
float occ(vec3 p,vec3 n){ float o=0.,k=1.; for(int i=1;i<=6;i++){ float h=.045*float(i)*float(i)*.45+.01; o+=(h-map(p+n*h).x)*k; k*=.72; } return clamp(1.-1.5*o,0.,1.); }
vec3 sky(vec3 d){ float h=d.y*.5+.5; vec3 c=mix(vec3(.16,.08,.04),vec3(.42,.50,.56),smoothstep(.3,.75,h)); c+=vec3(1.7,1.35,.85)*smoothstep(.72,.98,dot(d,normalize(vec3(-.6,.65,.5)))); c+=vec3(.9,.5,.2)*smoothstep(.6,.95,dot(d,normalize(vec3(.9,.0,.3)))); return c; }
vec4 shade(vec2 uv){
  vec3 ro=vec3(uv,9.),rd=normalize(vec3(uv*.035,-1.)); float t=6.; vec2 m; bool hit=false;
  for(int i=0;i<220;i++){ m=map(ro+rd*t); if(m.x<.0012){ hit=true; break; } t+=m.x*.55; if(t>12.5) break; }
  if(!hit) return vec4(0);
  vec3 p=ro+rd*t,n=normal(p),l=normalize(vec3(-.52,.62,.78)),l2=normalize(vec3(.95,.12,.25)),v=-rd,hv=normalize(l+v);
  float sh=shadow(p+n*.01,l),ao=occ(p,n),df=max(dot(n,l),0.),grime=fbm(p*3.1+4.),fine=fbm(p*16.);
  vec3 base; float spec=.12,pw=18.,metal=0.;
  if(m.y<.5){ base=mix(vec3(.70,.55,.33),vec3(.27,.145,.06),smoothstep(.38,.70,grime)); base*=.8+.4*fine; base=mix(vec3(.17,.075,.03),base,smoothstep(.12,.92,ao)); base*=mix(.10,1.,smoothstep(.16,.62,p.z+.9*smoothstep(.27,.36,length((vec2(abs(p.x),p.y)-vec2(.385,0.))*vec2(1.,1.15))))); }
  else if(m.y<1.5){ base=mix(vec3(.80,.68,.43),vec3(.42,.24,.09),smoothstep(.45,.8,fbm(p*9.)+.25*smoothstep(-.95,-.8,p.y))); spec=.45; pw=40.; }
  else if(m.y<2.5||(m.y>3.5&&m.y<4.5)){ base=mix(vec3(1.0,.66,.20),vec3(.50,.27,.07),smoothstep(.45,.75,grime)); metal=.75; spec=1.; pw=30.; }
  else if(m.y<3.5){ vec4 h=hatv(p); base=mix(vec3(.030,.095,.110),vec3(.014,.036,.044),smoothstep(.35,.7,grime)); base*=.75+.6*fine; base=mix(base,vec3(.22,.17,.11),.55*smoothstep(.55,.72,fbm(p*5.+9.))); base+=.05*smoothstep(.7,1.,h.w); spec=.06; }
  else if(m.y<5.5){ base=mix(vec3(.62,.66,.68),vec3(.30,.19,.12),smoothstep(.52,.74,fbm(p*6.))); metal=.72; spec=1.1; pw=50.; n=normalize(n+.06*(vec3(fbm(p*22.),fbm(p*22.+5.),0.)-.45)); }
  else if(m.y>6.5){ base=vec3(.035,.015,.008); spec=0.; }
  else { base=vec3(.20,.075,.035)*(.7+.6*fine); spec=.25; }
  vec3 c=base*(df*sh*vec3(2.05,1.72,1.26)+ao*mix(vec3(.12,.07,.05),vec3(.20,.24,.29),n.y*.5+.5)+ao*max(dot(n,l2),0.)*vec3(.75,.38,.14));
  c=mix(c,base*sky(reflect(rd,n))*1.55*mix(.35,1.,ao)*mix(.5,1.,sh),metal);
  c+=spec*pow(max(dot(n,hv),0.),pw)*sh*vec3(1.,.88,.66);
  float rim=pow(1.-max(dot(n,v),0.),3.); c+=rim*ao*vec3(.42,.30,.16)*(m.y==3.?.35:.5);
  // Embers deep in the sockets.
  if(m.y<.5) for(float s=-1.;s<2.;s+=2.){ float e=length((p.xy-vec2(s*.37,.0))*vec2(1.,1.1)); if(p.z<.72) c+=vec3(1.9,.46,.06)*exp(-e*e*700.)+vec3(.42,.06,.005)*exp(-e*e*70.); }
  c=c*(2.51*c+.03)/(c*(2.43*c+.59)+.14);
  return vec4(pow(clamp(c,0.,1.),vec3(.4545)),1.);
}
void main(){ vec4 s=vec4(0); for(int i=0;i<3;i++) for(int j=0;j<3;j++){ vec2 q=(gl_FragCoord.xy+uShift+(vec2(i,j)+.5)/3.-.5)/uSize; s+=shade((q-.5)*vec2(5.2,5.)); } col=vec4(s.rgb/max(s.a,1e-4)*(s.a/9.),s.a/9.); }`;

export async function render(page, width, swords) {
  const w = width, h = Math.round((width * 5) / 5.2);
  const url = await page.evaluate(async ([src, w, h, swords]) => {
    const T = 160, small = Object.assign(document.createElement('canvas'), { width: T, height: T }), gl = small.getContext('webgl2', { premultipliedAlpha: true, preserveDrawingBuffer: true });
    const big = Object.assign(document.createElement('canvas'), { width: w, height: h }), to = big.getContext('2d'), pr = gl.createProgram();
    for (const [k, s] of [[gl.VERTEX_SHADER, '#version 300 es\nvoid main(){ vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2); gl_Position=vec4(p*2.-1.,0,1); }'], [gl.FRAGMENT_SHADER, src]]) { const o = gl.createShader(k); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); gl.attachShader(pr, o); }
    gl.linkProgram(pr); gl.useProgram(pr); gl.viewport(0, 0, T, T);
    gl.uniform2f(gl.getUniformLocation(pr, 'uSize'), w, h); gl.uniform1f(gl.getUniformLocation(pr, 'uSwords'), swords ? 1 : 0);
    // In small tiles, so the graphics card is never held for long.
    for (let y = 0; y < h; y += T) for (let x = 0; x < w; x += T) { gl.uniform2f(gl.getUniformLocation(pr, 'uShift'), x, y); gl.clear(gl.COLOR_BUFFER_BIT); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.finish(); to.drawImage(small, x, h - y - T); await new Promise((r) => setTimeout(r)); }
    return big.toDataURL('image/png');
  }, [SHADER, w, h, swords]);
  return Buffer.from(url.split(',')[1], 'base64');
}
