// A block of ice with a snow cap and a snowflake, seen from above and in front.
const float TILT=.68;            // radians away from straight down
const vec3 HALF=vec3(.415,.325,.405);
float wave(float x){return .5+.34*sin(x*14.5+1.1)+.17*sin(x*25.-.9);}
float ice(vec3 p){vec3 q=abs(p)-HALF+.075;return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.)-.075;}
float snow(vec3 p){
  float top=HALF.y;
  vec3 b=vec3(HALF.x+.012,.10,HALF.z+.012);
  float lump=.018*(noise(p.xz*5.+3.)+noise(p.xz*11.)*.5)-.012;
  vec3 q=abs(p-vec3(0,top-.02,0))-b+.095;
  float d=length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.)-.095-lump;
  // The rim hangs down in soft tongues.
  float along=mix(p.x,p.z,step(HALF.x-.02,abs(p.x)));
  float rim=top-.050-.165*wave(along+step(HALF.x-.02,abs(p.x))*.4);
  return max(d,(rim-p.y)*.72);
}
float engraved(vec3 p){return flake(p.xz*vec2(1,-1)/.268)*.268-.0225;}
vec2 scene(vec3 p){
  float i=ice(p),s=snow(p);
  float cut=smoothstep(.030,-.014,engraved(p))*step(HALF.y-.02,p.y)*.030;
  s+=cut;
  float d=smin(i,s,.018);
  return vec2(d,s<i+.004?1.:0.);
}
vec3 normalAt(vec3 p){vec2 e=vec2(.0016,0);return normalize(vec3(
  scene(p+e.xyy).x-scene(p-e.xyy).x,scene(p+e.yxy).x-scene(p-e.yxy).x,scene(p+e.yyx).x-scene(p-e.yyx).x));}
float occlusion(vec3 p,vec3 n){float o=0.,s=1.;for(int i=1;i<=5;i++){float h=.022*float(i);o+=(h-scene(p+n*h).x)*s;s*=.72;}return clamp(1.-5.5*o,0.,1.);}
float shadow(vec3 p,vec3 l){float t=.02,r=1.;for(int i=0;i<26;i++){float h=scene(p+l*t).x;r=min(r,9.*h/t);t+=clamp(h,.012,.08);if(r<.02||t>1.4)break;}return clamp(r,0.,1.);}
vec4 image(vec2 uv){
  vec2 s=(uv-vec2(.5,.478))*vec2(1.,1.125)*1.0;
  float ct=cos(TILT),st=sin(TILT);
  vec3 dir=vec3(0,-ct,-st),up=vec3(0,st,-ct);
  vec3 o=vec3(s.x,0,0)+up*s.y-dir*2.;
  float t=0.,near=1e3;vec2 h=vec2(1);
  for(int i=0;i<130;i++){h=scene(o+dir*t);near=min(near,h.x);if(h.x<.0006||t>4.)break;t+=h.x*.72;}
  if(h.x>=.0025)return vec4(.055,.20,.45,smoothstep(.017,.009,near));   // outline
  vec3 p=o+dir*t,n=normalAt(p),l=normalize(vec3(-.52,.80,.46)),v=-dir;
  float dif=clamp(dot(n,l),0.,1.)*mix(.35,1.,shadow(p+n*.004,l)),occ=occlusion(p,n);
  float fres=pow(1.-clamp(dot(n,v),0.,1.),3.);
  vec3 c;
  if(h.y>.5){
    float e=engraved(p),top=step(HALF.y-.02,p.y);
    float k=dif*.80+.20*occ+.05*(noise(p.xz*9.)-.5);
    c=mix(vec3(.50,.70,.94),vec3(.90,.955,1.),smoothstep(.05,.72,k));
    c=mix(c,vec3(1.),smoothstep(.74,.95,k));
    c=mix(c,c*vec3(.74,.87,1.),(1.-occ)*.85);
    c=mix(c,vec3(.80,.90,1.),smoothstep(-.10,.62,p.x*.75+p.z*.65)*.34*top);
    float inside=smoothstep(.012,-.012,e)*top;
    vec3 deep=mix(vec3(.13,.47,.88),vec3(.30,.72,.99),smoothstep(-.30,.30,p.x-p.z));
    c=mix(c,deep,inside*.94);
    c=mix(c,c*vec3(.70,.85,1.),smoothstep(.045,.0,e)*(1.-inside)*top*.55);
  }else{
    float y=(p.y+HALF.y)/(2.*HALF.y);
    c=mix(vec3(.07,.30,.72),vec3(.28,.68,.98),smoothstep(-.05,.85,y));
    // Broken planes and slanted light inside the ice.
    vec2 f=vec2(abs(n.x)>.7?p.z:p.x,p.y);
    vec3 k=shards(vec2(f.x*3.1+f.y*1.3,f.y*2.5)+2.6);
    c+=(k.z-.5)*vec3(.09,.17,.17);
    c+=smoothstep(.055,.0,k.y-k.x)*vec3(.14,.22,.20);
    float band=f.x*.86+f.y*.62;
    c+=(smoothstep(.060,.052,abs(band+.215))*.30+smoothstep(.020,.013,abs(band+.105))*.24+smoothstep(.036,.029,abs(band-.235))*.17)*vec3(.55,.86,1.);
    c*=.62+.50*dif+.18*occ;
    vec3 r=reflect(-v,n);
    c+=vec3(.80,.95,1.)*pow(clamp(dot(r,l),0.,1.),26.)*.55;
    c+=vec3(.55,.86,1.)*fres*.40;
    float edge=smoothstep(.065,.0,HALF.x-abs(p.x))*smoothstep(.0,.25,y);
    c+=vec3(.40,.68,.80)*edge*.42;
    c=mix(c,vec3(.05,.22,.56),smoothstep(.13,.0,y)*.45);
    c*=mix(.72,1.,occ);
  }
  return vec4(clamp(c,0.,1.),1.);
}
