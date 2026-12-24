// A bevelled gold star in the manner of the one on the approved title.
float star(vec2 p,float r,float rf){
  const vec2 k1=vec2(.809016994,-.587785252),k2=vec2(-.809016994,-.587785252);
  p.x=abs(p.x);p-=2.*max(dot(k1,p),0.)*k1;p-=2.*max(dot(k2,p),0.)*k2;p.x=abs(p.x);p.y-=r;
  vec2 ba=rf*vec2(-k1.y,k1.x)-vec2(0,1);float h=clamp(dot(p,ba)/dot(ba,ba),0.,r);
  return length(p-ba*h)*sign(p.y*ba.x-p.x*ba.y);
}
float body(vec2 p){return star(p,.72,.56)-.075;}
float height(vec2 p){float d=-body(p);return .82*d-.05*exp(-d*26.);}
vec4 over(vec4 a,vec4 b){float o=a.a+b.a*(1.-a.a);return vec4((a.rgb*a.a+b.rgb*b.a*(1.-a.a))/max(o,1e-5),o);}
vec4 image(vec2 uv){
  vec2 p=(uv-.5)*2.06;p.y+=.06;p=turn(.10)*p;
  vec4 c=vec4(0);
  // Outline and thickness, offset towards the lower right.
  float side=1e3;for(int i=0;i<=8;i++)side=min(side,body(p-vec2(.055,-.075)*float(i)/8.));
  c=over(vec4(.50,.20,.03,smoothstep(.012,-.004,side-.040)),c);
  float down=clamp((-p.y+.9)*.6,0.,1.);
  c=over(vec4(mix(vec3(.98,.55,.08),vec3(.78,.34,.03),down),smoothstep(.006,-.006,side)),c);
  float d=body(p);
  if(d<.012){
    vec2 e=vec2(.004,0);
    vec3 n=normalize(vec3(height(p-e.xy)-height(p+e.xy),height(p-e.yx)-height(p+e.yx),2.*e.x));
    vec3 l=normalize(vec3(-.55,.72,.62));
    float lit=dot(n,l);
    vec3 g=mix(vec3(.93,.47,.03),vec3(1.,.70,.10),smoothstep(-.15,.45,lit));
    g=mix(g,vec3(1.,.86,.30),smoothstep(.40,.86,lit));
    g=mix(g,vec3(1.,.97,.68),smoothstep(.84,.99,lit));
    // Ridges catch the light, the heart of the star glows.
    float ridge=smoothstep(.022,.0,abs(d+.0)*.6);
    g=mix(g,vec3(1.,.93,.60),ridge*.65);
    g+=vec3(1.,.88,.52)*exp(-dot(p,p)*15.)*.42;
    vec2 q=p-vec2(-.20,.30);g+=vec3(1.)*exp(-dot(q,q)*70.)*.30;
    g*=.965+.07*noise(p*16.);
    c=over(vec4(min(g,1.),smoothstep(.006,-.006,d)),c);
  }
  return c;
}
