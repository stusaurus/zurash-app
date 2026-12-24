// A whirl in the ice that leads to its twin, seen from above.
vec4 over(vec4 a,vec4 b){float o=a.a+b.a*(1.-a.a);return vec4((a.rgb*a.a+b.rgb*b.a*(1.-a.a))/max(o,1e-5),o);}
vec4 image(vec2 uv){
  vec2 p=(uv-.5)*2.;float r=length(p),a=atan(p.y,p.x);vec4 c=vec4(0);
  float rim=r-.80;
  // Snow and ice pushed up around the hole.
  float rag=.045*(noise(vec2(a*3.2+20.,2.))-.5)+.03*(noise(vec2(a*9.+40.,7.))-.5);
  c=over(vec4(.05,.12,.40,smoothstep(.150,.128,rim+rag)),c);
  float lit=clamp(dot(normalize(p+1e-4),normalize(vec2(-.6,.8)))*.5+.5,0.,1.);
  c=over(vec4(mix(vec3(.62,.60,.95),vec3(1.),smoothstep(.25,.85,lit)),smoothstep(.110,.092,rim+rag)),c);
  // The hole itself.
  float hole=smoothstep(.02,-.02,rim+.03);
  float depth=smoothstep(.80,.05,r);
  vec3 g=mix(vec3(.33,.22,.80),vec3(.10,.05,.38),smoothstep(.0,.55,depth));
  float spin=a+5.6*log(r+.16);
  float arm=.5+.5*cos(spin*3.);
  float fine=.5+.5*cos(spin*6.+2.*noise(p*4.));
  g=mix(g,vec3(.62,.42,1.),smoothstep(.45,.95,arm)*.85);
  g=mix(g,vec3(.98,.80,1.),smoothstep(.82,1.,arm)*.80);
  g=mix(g,vec3(.45,.88,1.),smoothstep(.86,1.,fine)*(1.-arm)*.65);
  g=mix(g,vec3(1.,.96,1.),smoothstep(.30,.0,r)*.95);
  g*=1.-.55*smoothstep(.62,.80,r)*smoothstep(.1,.9,lit);
  c=over(vec4(clamp(g,0.,1.),hole),c);
  for(int i=0;i<9;i++){float f=float(i);
    float w=6.283*hash(vec2(f,1.)),q=.22+.46*hash(vec2(f,2.));
    vec2 s=p-q*vec2(cos(w),sin(w));float z=.022+.020*hash(vec2(f,4.));
    float e=min(abs(s.x),abs(s.y))*3.+max(abs(s.x),abs(s.y));
    c=over(vec4(1.,.97,1.,smoothstep(z*1.6,z*.6,e)*hole),c);}
  return c;
}
