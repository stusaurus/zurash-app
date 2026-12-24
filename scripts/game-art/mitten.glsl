// Triken's knitted mitten: the glove that shoves a wall two cells.
vec4 over(vec4 a,vec4 b){float o=a.a+b.a*(1.-a.a);return vec4((a.rgb*a.a+b.rgb*b.a*(1.-a.a))/max(o,1e-5),o);}
float palm(vec2 p){
  float hand=box2(p-vec2(.10,.17),vec2(.38,.55),.36);
  vec2 q=turn(-.62)*(p-vec2(-.42,.02));
  float thumb=box2(q,vec2(.155,.30),.15);
  return smin(hand,thumb,.10);
}
float cuff(vec2 p){return box2(p-vec2(.10,-.60),vec2(.45,.20),.13);}
float swell(vec2 p){float d=clamp(-palm(p),0.,.30);return sqrt(max(.09-(.30-d)*(.30-d),0.));}
/** Rows of plaits as in a knitted fabric. */
float knit(vec2 p,float n){
  p*=n;float column=floor(p.x),x=fract(p.x)-.5;
  float y=fract(p.y+abs(x)*1.05)-.5;
  return smoothstep(.50,.10,abs(y))*smoothstep(.52,.30,abs(x));
}
vec4 image(vec2 uv){
  vec2 p=(uv-.5)*2.04;p=turn(-.16)*p+vec2(.03,.05);vec4 c=vec4(0);
  float a=palm(p),b=cuff(p),all=min(a,b);
  c=over(vec4(.07,.17,.40,smoothstep(.072,.054,all)),c);
  vec3 l=normalize(vec3(-.5,.72,.62));
  if(a<.01){
    vec2 e=vec2(.01,0);
    vec3 n=normalize(vec3(swell(p-e.xy)-swell(p+e.xy),swell(p-e.yx)-swell(p+e.yx),2.*e.x*1.4));
    float lit=dot(n,l),k=knit(p,8.5);
    vec3 g=mix(vec3(.74,.22,.03),vec3(.96,.46,.10),smoothstep(-.25,.60,lit));
    g=mix(g,vec3(1.,.66,.27),smoothstep(.55,.98,lit));
    g*=mix(.80,1.08,k);
    // A white snowflake knitted into the back of the hand.
    float f=flake((p-vec2(.12,.22))/.29)*.29-.043;
    g=mix(g,mix(vec3(.82,.88,.98),vec3(1.),k),smoothstep(.016,-.016,f));
    c=over(vec4(g,smoothstep(.010,-.010,a)),c);
  }
  // Fluffy white cuff.
  float fluff=b+.030*(noise(p*17.)-.5)-.022;
  c=over(vec4(.07,.17,.40,smoothstep(.052,.036,fluff)*step(a,.06)*.55),c);
  float round_=clamp((p.y+.60)/.22*.6+.55-abs(p.x-.10)*.35,0.,1.);
  vec3 w=mix(vec3(.62,.75,.94),vec3(1.),smoothstep(.10,.85,round_+.45*(fbm(p*7.)-.5)));
  c=over(vec4(w,smoothstep(.012,-.012,fluff)),c);
  return c;
}
