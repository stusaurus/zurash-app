// The place where a block of ice fits: a shallow hollow with four corner marks.
float plate(vec2 p){return box2(p,vec2(.76),.24);}
vec4 over(vec4 a,vec4 b){float o=a.a+b.a*(1.-a.a);return vec4((a.rgb*a.a+b.rgb*b.a*(1.-a.a))/max(o,1e-5),o);}
vec4 image(vec2 uv){
  vec2 p=(uv-.5)*2.;float d=plate(p);vec4 c=vec4(0);
  // The hollow: darker, with a shadow at the upper left and light at the lower right.
  float lee=clamp(dot(p,normalize(vec2(-.7,.7)))*.62+.5,0.,1.);
  c=over(vec4(mix(vec3(.30,.72,.95),vec3(.07,.30,.66),lee),smoothstep(.02,-.02,d)*.50),c);
  c=over(vec4(.03,.16,.42,smoothstep(.30,.0,-d)*smoothstep(.02,-.02,d)*lee*.55),c);
  c=over(vec4(.88,.98,1.,smoothstep(.030,.010,abs(d))*(1.-lee)*.9),c);
  // A faint block waits in the middle.
  float b=box2(p,vec2(.40),.12);
  c=over(vec4(.86,.98,1.,smoothstep(.02,-.02,b)*.24),c);
  c=over(vec4(.92,1.,1.,smoothstep(.040,.018,abs(b))*.62),c);
  float f=flake(p/.27)*.27-.030;
  c=over(vec4(1.,1.,1.,smoothstep(.014,-.014,f)*.85),c);
  // Corner marks with a dark line.
  vec2 q=abs(p);float frame=abs(box2(p,vec2(.745),.22));
  float corner=smoothstep(.40,.46,min(q.x,q.y));
  c=over(vec4(.03,.18,.45,smoothstep(.105,.085,frame)*corner),c);
  c=over(vec4(.88,1.,1.,smoothstep(.064,.044,frame)*corner),c);
  return c;
}
