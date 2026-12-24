// A rink from straight above: snow bank, deep-blue rim, glossy ice. One unit is
// one cell; the picture reaches .42 cells beyond the ice on every side. Without
// SHAPED it is the 7x7 rink, with it any set of cells: "field" then holds the
// distance to the edge of the ice (r) and of the bank (g), see shape.cjs.
#ifdef SHAPED
uniform sampler2D field;
uniform vec2 cells;
vec2 edges(vec2 p){
  vec2 at=(p/(cells+.84)+.5)*vec2(textureSize(field,0))-.5,f=fract(at);ivec2 i=ivec2(floor(at)),top=textureSize(field,0)-1;
#define AT(x,y) texelFetch(field,clamp(i+ivec2(x,y),ivec2(0),top),0).rg
  return mix(mix(AT(0,0),AT(1,0),f.x),mix(AT(0,1),AT(1,1),f.x),f.y);
}
float inner(vec2 p){return edges(p).r;}
float bankAt(vec2 p){return edges(p).g;}
#else
const vec2 cells=vec2(7.);
float inner(vec2 p){return box2(p,vec2(3.5),.20);}
float bankAt(vec2 p){return box2(p,vec2(3.872),.46);}
#endif
float bank(vec2 p){
  vec2 w=vec2(noise(p*1.7+3.),noise(p*1.7+19.))-.5;
  return bankAt(p+w*.045);
}
float snowHeight(vec2 p){
  float outside=-bank(p),inside=inner(p)-.055;
  float d=min(outside,inside);
  float h=sqrt(clamp(d,0.,.17)/.17)*.16;
  h+=.035*(noise(p*3.1)+.5*noise(p*7.3)+.25*noise(p*17.))*smoothstep(0.,.10,d);
  return h;
}
vec4 image(vec2 uv){
  vec2 p=(uv-.5)*(cells+.84);
  float out_=bank(p),in_=inner(p);
  vec3 l=normalize(vec3(-.55,.62,.66));
  // Ice.
  vec2 cell=fract(p+cells*.5),id=floor(p+cells*.5);
  float r=length(p/(cells*.5));
  vec3 c=mix(vec3(.590,.850,.985),vec3(.330,.665,.930),smoothstep(.05,1.35,r+.45*(fbm(p*.42+2.)-.5)));
  c=mix(c,vec3(.255,.585,.900),smoothstep(.48,.74,fbm(p*.55+31.))*.36);
  c=mix(c,vec3(.760,.940,1.),smoothstep(.50,.80,fbm(p*.62+11.))*.40);
  float odd=mod(id.x+id.y,2.);
  c=mix(c,mix(vec3(.24,.58,.90),vec3(.86,.97,1.),odd),.055);
  // Broad reflections of the sky.
  float g=p.x*.74+p.y*.67;
  float sheen=smoothstep(.34,.0,abs(g-1.25))+.75*smoothstep(.13,.0,abs(g-2.02))+.65*smoothstep(.46,.0,abs(g+2.7));
  c=mix(c,vec3(.95,.99,1.),sheen*.20);
  // Fine frost and a few skate marks.
  c=mix(c,vec3(.93,.985,1.),smoothstep(.46,.86,fbm(p*7.))*.30);
  float marks=0.;
  for(int i=0;i<13;i++){
    float f=float(i);vec2 o=vec2(hash(vec2(f,1.))-.5,hash(vec2(f,2.))-.5)*7.4;
    float rad=1.4+3.2*hash(vec2(f,3.)),a0=6.283*hash(vec2(f,4.));
    vec2 q=turn(a0)*(p-o);float a=atan(q.y,q.x);
    float w=abs(length(q)-rad);
    marks+=(smoothstep(.013,.0,w)+.7*smoothstep(.010,.0,abs(w-.045)))*smoothstep(.95,.35,abs(a))*(.35+.65*noise(q*3.));
  }
  c=mix(c,vec3(.95,.99,1.),clamp(marks,0.,1.)*.21);
  // Cell grooves: a cut with a lit lower edge.
  vec2 e=min(cell,1.-cell);float line=min(e.x,e.y);
  c=mix(c,vec3(.165,.455,.745),smoothstep(.024,.006,line)*.40);
  vec2 lo=vec2(min(cell.x,1.),min(1.-cell.y,1.));
  c=mix(c,vec3(1.),smoothstep(.022,.0,abs(min(lo.x,lo.y)-.036))*.30);
  // The bank throws a soft shadow; the rim shows the thickness of the ice.
  float lee=smoothstep(.62,.0,-inner(p-vec2(.16,-.20)))*.5+smoothstep(.26,.0,-in_)*.35;
  c=mix(c,vec3(.110,.340,.660),clamp(lee,0.,1.)*.52);
  float rim=smoothstep(-.012,.012,in_);
  vec3 cut=mix(vec3(.035,.145,.385),vec3(.120,.400,.760),smoothstep(.0,.055,in_));
  c=mix(c,cut,rim);
  // Snow.
  float sn=smoothstep(.040,.062,in_+.018*(noise(p*8.)-.5));
  vec2 h=vec2(.012,0);
  vec3 n=normalize(vec3(snowHeight(p-h.xy)-snowHeight(p+h.xy),snowHeight(p-h.yx)-snowHeight(p+h.yx),2.*h.x));
  float lit=clamp(dot(n,l),0.,1.);
  vec3 s=mix(vec3(.52,.71,.93),vec3(.915,.965,1.),smoothstep(.05,.62,lit));
  s=mix(s,vec3(1.),smoothstep(.62,.92,lit));
  s+=smoothstep(.985,1.,noise(p*60.))*.25;
  c=mix(c,s,sn);
  // A deep-blue line around everything separates the board from any backdrop.
  float edge=smoothstep(-.006,.014,out_);
  c=mix(c,vec3(.055,.200,.450),edge);
  float a=1.-smoothstep(.034,.050,out_);
  return vec4(clamp(c,0.,1.),a);
}
