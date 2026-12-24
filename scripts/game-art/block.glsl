// The block of clear ice that a stage lets you place: the wall's size and view,
// but without snow, so that nobody tries to push it.
const float TILT=.68;            // radians away from straight down
const vec3 HALF=vec3(.375,.30,.365);
float ice(vec3 p){
  vec3 q=abs(p)-HALF+.085;
  float d=length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.)-.085;
  return d-.004*noise(p.xz*9.+p.y*7.);
}
vec3 normalAt(vec3 p){vec2 e=vec2(.0016,0);return normalize(vec3(
  ice(p+e.xyy)-ice(p-e.xyy),ice(p+e.yxy)-ice(p-e.yxy),ice(p+e.yyx)-ice(p-e.yyx)));}
vec4 image(vec2 uv){
  vec2 s=(uv-vec2(.5,.455))*vec2(1.,1.125);
  float ct=cos(TILT),st=sin(TILT);
  vec3 dir=vec3(0,-ct,-st),up=vec3(0,st,-ct);
  vec3 o=vec3(s.x,0,0)+up*s.y-dir*2.;
  float t=0.,near=1e3,h=1.;
  for(int i=0;i<130;i++){h=ice(o+dir*t);near=min(near,h);if(h<.0006||t>4.)break;t+=h*.8;}
  if(h>=.0025)return vec4(.055,.20,.45,smoothstep(.017,.009,near));   // outline
  vec3 p=o+dir*t,n=normalAt(p),l=normalize(vec3(-.52,.80,.46)),v=-dir;
  float dif=clamp(dot(n,l),0.,1.),fres=pow(1.-clamp(dot(n,v),0.,1.),2.2);
  float top=smoothstep(.55,.85,n.y),y=(p.y+HALF.y)/(2.*HALF.y);
  // Clear ice: deep turquoise below, almost white where light enters.
  vec3 c=mix(vec3(.16,.66,.86),vec3(.60,.94,.98),smoothstep(-.1,1.,y));
  c=mix(c,vec3(.80,.985,1.),top*.62);
  // The far edges show through the lid and the front.
  vec3 r=refract(-v,n,.78);vec3 q=p+r*(HALF.y*1.1);
  vec3 a=abs(q)/HALF;float seam=max(min(a.x,a.y),max(min(a.y,a.z),min(a.x,a.z)));
  c=mix(c,vec3(.93,1.,1.),smoothstep(.80,.96,seam)*(1.-smoothstep(.98,1.10,seam))*.55);
  // Cracks and bubbles inside.
  vec2 f=mix(vec2(abs(n.x)>.7?p.z:p.x,p.y),p.xz,top);
  vec3 k=shards(f*vec2(4.2,3.6)+1.7);
  c+=smoothstep(.050,.0,k.y-k.x)*vec3(.16,.20,.18)*(.35+.65*noise(f*6.));
  float bubble=0.;for(int i=0;i<7;i++){float g=float(i);
    vec2 b=vec2(hash(vec2(g,5.))-.5,hash(vec2(g,9.))-.5)*vec2(.56,.46);float w=.014+.018*hash(vec2(g,3.));
    float e=length(f-b)-w;bubble+=smoothstep(.007,.0,abs(e))*.8+smoothstep(.0,-w,e)*.25;}
  c=mix(c,vec3(1.),clamp(bubble,0.,1.)*.60);
  float band=f.x*.86+f.y*.62;
  c+=(smoothstep(.075,.064,abs(band+.15))*.34+smoothstep(.022,.014,abs(band+.02))*.28)*vec3(.62,.86,.90)*(.55+.45*top);
  c*=.70+.36*dif;
  vec3 m=reflect(-v,n);
  c+=vec3(.95,1.,1.)*pow(clamp(dot(m,l),0.,1.),30.)*.75;
  c+=vec3(.62,.92,1.)*fres*.42;
  // A bright bevel between lid and sides.
  float bevel=smoothstep(.30,.62,n.y)*(1.-smoothstep(.74,.96,n.y));
  c=mix(c,vec3(.96,1.,1.),bevel*.62);
  c=mix(c,vec3(.05,.36,.62),smoothstep(.16,.0,y)*.42);
  return vec4(clamp(c,0.,1.),1.);
}
